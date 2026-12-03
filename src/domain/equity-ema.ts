import {
  DEFAULT_BROKERAGE_PAISE,
  type ModeledDirectFill,
  modelDirectFill,
  summarizeFillLedger,
} from "./execution";
import type { CanonicalDataset, EquityBar, EquityInterval, OpenCalendarDay } from "./market-data";
import { SUPPORTED_EQUITY_INTERVALS } from "./market-data";
import { parseInrPaise } from "./money";

export interface EquityEmaRequest {
  readonly allocationPaise: bigint;
  readonly interval: EquityInterval;
  readonly symbol: string;
}

export interface EquityEmaIndicatorPoint {
  readonly barId: string;
  readonly closeTime: string;
  readonly closePaise: bigint;
  readonly sourceRef: string;
  readonly ema20?: number;
  readonly ema50?: number;
}

export type EquityEmaSignalKind = "enter-long" | "exit-long";
export type EquityEmaSignalStatus = "filled" | "ignored" | "skipped" | "unfilled";
export type EquityEmaSignalReason =
  | "ALREADY_FLAT"
  | "INSUFFICIENT_ALLOCATION"
  | "MISSING_EXPECTED_OPEN";

export interface EquityEmaSignalReceipt {
  readonly kind: EquityEmaSignalKind;
  readonly status: EquityEmaSignalStatus;
  readonly reason?: EquityEmaSignalReason;
  readonly signalBarId: string;
  readonly signalCloseTime: string;
  readonly signalClosePaise: bigint;
  readonly previousEma20: number;
  readonly previousEma50: number;
  readonly currentEma20: number;
  readonly currentEma50: number;
  readonly expectedFillTime: string | null;
  readonly fillBarId?: string;
  readonly fillSourceRef?: string;
  readonly fill?: ModeledDirectFill;
  readonly observedOpenPaise?: bigint;
  readonly signalSourceRef: string;
}

export interface CompletedEquityTrade {
  readonly entry: ModeledDirectFill;
  readonly exit: ModeledDirectFill;
  readonly quantity: number;
  readonly grossPnlPaise: bigint;
  readonly brokeragePaise: bigint;
  readonly netPnlPaise: bigint;
}

export interface OpenEquityPosition {
  readonly entry: ModeledDirectFill;
  readonly quantity: number;
}

export interface CompletedEquityEmaRun {
  readonly status: "completed";
  readonly strategyVersion: "equity-ema-20-50-v1";
  readonly datasetId: string;
  readonly contentDigest: string;
  readonly symbol: string;
  readonly interval: EquityInterval;
  readonly allocationPaise: bigint;
  readonly brokeragePaise: bigint;
  readonly indicators: readonly EquityEmaIndicatorPoint[];
  readonly signals: readonly EquityEmaSignalReceipt[];
  readonly fills: readonly ModeledDirectFill[];
  readonly completedTrades: readonly CompletedEquityTrade[];
  readonly openPosition: OpenEquityPosition | null;
  readonly realizedGrossPnlPaise: bigint;
  readonly realizedBrokeragePaise: bigint;
  readonly realizedNetPnlPaise: bigint;
}

export interface BlockedEquityEmaRun {
  readonly status: "blocked";
  readonly reason: "INVALID_ALLOCATION" | "INVALID_DATASET" | "INVALID_INTERVAL" | "INVALID_SYMBOL";
}

export type EquityEmaRunResult = CompletedEquityEmaRun | BlockedEquityEmaRun;

interface IndicatorState {
  readonly ema20?: bigint;
  readonly ema50?: bigint;
}

interface SignalBasis {
  readonly kind: EquityEmaSignalKind;
  readonly signalBarId: string;
  readonly signalCloseTime: string;
  readonly signalClosePaise: bigint;
  readonly previousEma20: number;
  readonly previousEma50: number;
  readonly currentEma20: number;
  readonly currentEma50: number;
  readonly expectedFillTime: string | null;
  readonly signalSourceRef: string;
}

interface PendingSignal {
  readonly basis: SignalBasis;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

const IST_OFFSET_MS = 19_800_000;
const EMA_COMPUTATION_SCALE_PER_PAISE = 10n ** 24n;
const EMA_DECISION_SCALE_DIVISOR = 10n ** 6n;
const IST_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?\+05:30$/;

function timestampEpoch(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const match = IST_TIMESTAMP_PATTERN.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const millisecond = Number((match[7] ?? "").padEnd(3, "0"));
  const local = new Date(0);
  local.setUTCHours(hour, minute, second, millisecond);
  local.setUTCFullYear(year, month - 1, day);
  if (
    local.getUTCFullYear() !== year ||
    local.getUTCMonth() !== month - 1 ||
    local.getUTCDate() !== day ||
    local.getUTCHours() !== hour ||
    local.getUTCMinutes() !== minute ||
    local.getUTCSeconds() !== second
  ) {
    return undefined;
  }
  return local.getTime() - IST_OFFSET_MS;
}

function orderId(
  phase: "entry" | "exit",
  symbol: string,
  signalBarId: string,
  fillBarId: string,
): string {
  return JSON.stringify(["equity", phase, symbol, signalBarId, fillBarId]);
}

function divideRounded(value: bigint, divisor: bigint): bigint {
  return value >= 0n ? (value + divisor / 2n) / divisor : -((-value + divisor / 2n) / divisor);
}

function displayEma(scaledPaise: bigint): number | undefined {
  const denominator = EMA_COMPUTATION_SCALE_PER_PAISE * 100n;
  const whole = Number(scaledPaise / denominator);
  const fraction = Number(scaledPaise % denominator) / Number(denominator);
  const value = whole + fraction;
  return Number.isFinite(value) ? value : undefined;
}

function decisionEma(scaledPaise: bigint): bigint {
  return divideRounded(scaledPaise, EMA_DECISION_SCALE_DIVISOR);
}

function indicatorValue(
  previous: bigint | undefined,
  sumPaise: bigint,
  closePaise: bigint,
  index: number,
  period: number,
): bigint | undefined {
  if (index + 1 < period) return undefined;
  if (index + 1 === period) {
    return divideRounded(sumPaise * EMA_COMPUTATION_SCALE_PER_PAISE, BigInt(period));
  }
  if (previous === undefined) return undefined;
  const closeScaled = closePaise * EMA_COMPUTATION_SCALE_PER_PAISE;
  return previous + divideRounded(2n * (closeScaled - previous), BigInt(period + 1));
}

function expectedOpenAfter(
  bar: EquityBar,
  calendarByDate: ReadonlyMap<string, OpenCalendarDay>,
  openSessions: readonly OpenCalendarDay[],
): string | null {
  const session = calendarByDate.get(bar.sessionDate);
  if (!session) return null;
  const closeEpoch = timestampEpoch(bar.closeTime);
  const sessionCloseEpoch = timestampEpoch(session.sessionClose);
  if (closeEpoch === undefined || sessionCloseEpoch === undefined) return null;
  if (closeEpoch < sessionCloseEpoch) return bar.closeTime;
  return openSessions.find((day) => day.date > bar.sessionDate)?.sessionOpen ?? null;
}

function signalBasis(
  kind: EquityEmaSignalKind,
  bar: EquityBar,
  closePaise: bigint,
  previous: Required<IndicatorState>,
  current: Required<IndicatorState>,
  expectedFillTime: string | null,
): SignalBasis {
  return {
    kind,
    signalBarId: bar.barId,
    signalCloseTime: bar.closeTime,
    signalClosePaise: closePaise,
    previousEma20: displayEma(previous.ema20) as number,
    previousEma50: displayEma(previous.ema50) as number,
    currentEma20: displayEma(current.ema20) as number,
    currentEma50: displayEma(current.ema50) as number,
    expectedFillTime,
    signalSourceRef: bar.sourceRef,
  };
}

function unfilled(basis: SignalBasis): EquityEmaSignalReceipt {
  return {
    ...basis,
    status: "unfilled",
    reason: "MISSING_EXPECTED_OPEN",
  };
}

function isCompleteIndicator(state: IndicatorState): state is Required<IndicatorState> {
  return state.ema20 !== undefined && state.ema50 !== undefined;
}

export function runEquityEmaBacktest(
  dataset: CanonicalDataset,
  request: EquityEmaRequest,
): EquityEmaRunResult {
  if (!request || typeof request !== "object") {
    return { status: "blocked", reason: "INVALID_SYMBOL" };
  }
  if (typeof request.symbol !== "string" || !request.symbol.trim()) {
    return { status: "blocked", reason: "INVALID_SYMBOL" };
  }
  if (!SUPPORTED_EQUITY_INTERVALS.includes(request.interval)) {
    return { status: "blocked", reason: "INVALID_INTERVAL" };
  }
  if (typeof request.allocationPaise !== "bigint" || request.allocationPaise <= 0n) {
    return { status: "blocked", reason: "INVALID_ALLOCATION" };
  }

  const bars = dataset.equityBars
    .filter(
      (bar) =>
        bar.exchange === "NSE" &&
        bar.symbol === request.symbol &&
        bar.interval === request.interval,
    )
    .sort((left, right) => {
      const leftEpoch = timestampEpoch(left.openTime) ?? Number.MAX_SAFE_INTEGER;
      const rightEpoch = timestampEpoch(right.openTime) ?? Number.MAX_SAFE_INTEGER;
      return leftEpoch - rightEpoch || compareText(left.barId, right.barId);
    });
  const openSessions = dataset.exchangeCalendar
    .filter((day): day is OpenCalendarDay => day.status === "open")
    .sort((left, right) => compareText(left.date, right.date));
  const calendarByDate = new Map(openSessions.map((day) => [day.date, day]));

  const indicators: EquityEmaIndicatorPoint[] = [];
  const signals: EquityEmaSignalReceipt[] = [];
  const fills: ModeledDirectFill[] = [];
  const completedTrades: CompletedEquityTrade[] = [];
  let position: OpenEquityPosition | null = null;
  let pending: PendingSignal | undefined;
  let sum20Paise = 0n;
  let sum50Paise = 0n;
  let previousState: IndicatorState = {};

  for (let index = 0; index < bars.length; index += 1) {
    const bar = bars[index];
    const session = bar ? calendarByDate.get(bar.sessionDate) : undefined;
    const openEpoch = bar ? timestampEpoch(bar.openTime) : undefined;
    const sessionOpenEpoch = session ? timestampEpoch(session.sessionOpen) : undefined;
    const sessionCloseEpoch = session ? timestampEpoch(session.sessionClose) : undefined;
    if (
      !bar ||
      !session ||
      openEpoch === undefined ||
      sessionOpenEpoch === undefined ||
      sessionCloseEpoch === undefined ||
      bar.priceBasis !== "raw" ||
      openEpoch < sessionOpenEpoch ||
      openEpoch >= sessionCloseEpoch
    ) {
      return { status: "blocked", reason: "INVALID_DATASET" };
    }
    const openPaise = parseInrPaise(bar.open);
    if (openPaise === undefined || openPaise <= 0n) {
      return { status: "blocked", reason: "INVALID_DATASET" };
    }

    if (pending && pending.basis.expectedFillTime !== null) {
      const expectedFillEpoch = timestampEpoch(pending.basis.expectedFillTime);
      if (expectedFillEpoch === undefined) {
        return { status: "blocked", reason: "INVALID_DATASET" };
      }
      if (openEpoch === expectedFillEpoch) {
        if (pending.basis.kind === "enter-long") {
          const spendable = request.allocationPaise - DEFAULT_BROKERAGE_PAISE;
          const quantityBigInt = spendable > 0n ? spendable / openPaise : 0n;
          if (quantityBigInt > BigInt(Number.MAX_SAFE_INTEGER)) {
            return { status: "blocked", reason: "INVALID_ALLOCATION" };
          }
          if (quantityBigInt <= 0n) {
            signals.push({
              ...pending.basis,
              status: "skipped",
              reason: "INSUFFICIENT_ALLOCATION",
              fillBarId: bar.barId,
              fillSourceRef: bar.sourceRef,
              observedOpenPaise: openPaise,
            });
          } else {
            const fill = modelDirectFill({
              orderId: orderId("entry", request.symbol, pending.basis.signalBarId, bar.barId),
              instrumentId: request.symbol,
              observedAt: bar.openTime,
              quantity: Number(quantityBigInt),
              side: "buy",
              pricePaise: openPaise,
            });
            fills.push(fill);
            position = { entry: fill, quantity: fill.quantity };
            signals.push({
              ...pending.basis,
              status: "filled",
              fillBarId: bar.barId,
              fillSourceRef: bar.sourceRef,
              observedOpenPaise: openPaise,
              fill,
            });
          }
        } else if (position) {
          const fill = modelDirectFill({
            orderId: orderId("exit", request.symbol, pending.basis.signalBarId, bar.barId),
            instrumentId: request.symbol,
            observedAt: bar.openTime,
            quantity: position.quantity,
            side: "sell",
            pricePaise: openPaise,
          });
          const ledger = summarizeFillLedger([position.entry, fill]);
          const trade: CompletedEquityTrade = {
            entry: position.entry,
            exit: fill,
            quantity: position.quantity,
            grossPnlPaise: ledger.grossCashPaise,
            brokeragePaise: ledger.brokeragePaise,
            netPnlPaise: ledger.netCashPaise,
          };
          fills.push(fill);
          completedTrades.push(trade);
          signals.push({
            ...pending.basis,
            status: "filled",
            fillBarId: bar.barId,
            fillSourceRef: bar.sourceRef,
            observedOpenPaise: openPaise,
            fill,
          });
          position = null;
        }
        pending = undefined;
      } else if (openEpoch > expectedFillEpoch) {
        signals.push(unfilled(pending.basis));
        pending = undefined;
      }
    }

    const closePaise = parseInrPaise(bar.close);
    const closeEpoch = timestampEpoch(bar.closeTime);
    if (
      closePaise === undefined ||
      closePaise <= 0n ||
      closeEpoch === undefined ||
      closeEpoch <= openEpoch ||
      closeEpoch > sessionCloseEpoch
    ) {
      return { status: "blocked", reason: "INVALID_DATASET" };
    }

    if (index < 20) sum20Paise += closePaise;
    if (index < 50) sum50Paise += closePaise;
    const ema20 = indicatorValue(previousState.ema20, sum20Paise, closePaise, index, 20);
    const ema50 = indicatorValue(previousState.ema50, sum50Paise, closePaise, index, 50);
    const ema20Display = ema20 === undefined ? undefined : displayEma(ema20);
    const ema50Display = ema50 === undefined ? undefined : displayEma(ema50);
    if (
      (index >= 19 && (ema20 === undefined || ema20Display === undefined)) ||
      (index >= 49 && (ema50 === undefined || ema50Display === undefined))
    ) {
      return { status: "blocked", reason: "INVALID_DATASET" };
    }
    const currentState: IndicatorState = {
      ...(ema20 === undefined ? {} : { ema20 }),
      ...(ema50 === undefined ? {} : { ema50 }),
    };
    indicators.push({
      barId: bar.barId,
      closeTime: bar.closeTime,
      closePaise,
      sourceRef: bar.sourceRef,
      ...(ema20Display === undefined ? {} : { ema20: ema20Display }),
      ...(ema50Display === undefined ? {} : { ema50: ema50Display }),
    });

    if (isCompleteIndicator(previousState) && isCompleteIndicator(currentState)) {
      const previousEma20 = decisionEma(previousState.ema20);
      const previousEma50 = decisionEma(previousState.ema50);
      const currentEma20 = decisionEma(currentState.ema20);
      const currentEma50 = decisionEma(currentState.ema50);
      const bullish = previousEma20 <= previousEma50 && currentEma20 > currentEma50;
      const bearish = previousEma20 >= previousEma50 && currentEma20 < currentEma50;
      if (bullish && position === null && pending === undefined) {
        const expectedFillTime = expectedOpenAfter(bar, calendarByDate, openSessions);
        const basis = signalBasis(
          "enter-long",
          bar,
          closePaise,
          previousState,
          currentState,
          expectedFillTime,
        );
        if (expectedFillTime === null) signals.push(unfilled(basis));
        else pending = { basis };
      } else if (bearish && pending === undefined) {
        const expectedFillTime = position
          ? expectedOpenAfter(bar, calendarByDate, openSessions)
          : null;
        const basis = signalBasis(
          "exit-long",
          bar,
          closePaise,
          previousState,
          currentState,
          expectedFillTime,
        );
        if (!position) {
          signals.push({ ...basis, status: "ignored", reason: "ALREADY_FLAT" });
        } else if (expectedFillTime === null) {
          signals.push(unfilled(basis));
        } else {
          pending = { basis };
        }
      }
    }
    previousState = currentState;
  }

  if (pending) signals.push(unfilled(pending.basis));
  const realizedGrossPnlPaise = completedTrades.reduce(
    (total, trade) => total + trade.grossPnlPaise,
    0n,
  );
  const realizedBrokeragePaise = completedTrades.reduce(
    (total, trade) => total + trade.brokeragePaise,
    0n,
  );
  return {
    status: "completed",
    strategyVersion: "equity-ema-20-50-v1",
    datasetId: dataset.datasetId,
    contentDigest: dataset.contentDigest,
    symbol: request.symbol,
    interval: request.interval,
    allocationPaise: request.allocationPaise,
    brokeragePaise: DEFAULT_BROKERAGE_PAISE,
    indicators,
    signals,
    fills,
    completedTrades,
    openPosition: position,
    realizedGrossPnlPaise,
    realizedBrokeragePaise,
    realizedNetPnlPaise: realizedGrossPnlPaise - realizedBrokeragePaise,
  };
}
