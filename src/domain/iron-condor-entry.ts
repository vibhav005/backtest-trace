import { type DteSessionResolution, type ResolvedDteSession, resolveDteSession } from "./calendar";
import {
  executeOptionBasket,
  type OptionBasketExecution,
  type OptionFillRequest,
  type OrderSide,
} from "./execution";
import type {
  CanonicalDataset,
  OpenCalendarDay,
  OptionContract,
  OptionQuote,
  OptionRight,
  OptionSeries,
  OptionSnapshot,
} from "./market-data";
import { parseInrPaise } from "./money";

export interface IronCondorEntryRequest {
  readonly entrySession: ResolvedDteSession;
  readonly series: OptionSeries;
  readonly profitTargetPercent?: string;
  readonly stopLossPercent?: string;
  readonly heldPosition?: OptionBasketExecution;
}

export type IronCondorSettingIssueCode =
  | "INVALID_PROFIT_TARGET_PERCENT"
  | "INVALID_STOP_LOSS_PERCENT";

export interface IronCondorSettingIssue {
  readonly code: IronCondorSettingIssueCode;
  readonly field: "profitTargetPercent" | "stopLossPercent";
  readonly message: string;
}

export type IronCondorCandidateSkipReason =
  | "MISSING_UNDERLYING_SPOT"
  | "NO_LISTED_ATM_STRIKE"
  | "MISSING_REQUIRED_CONTRACT"
  | "MIXED_LOT_SIZE"
  | "MISSING_REQUIRED_QUOTE"
  | "UNUSABLE_QUOTE"
  | "NON_POSITIVE_MODELED_CREDIT";

export interface IronCondorCandidateSkip {
  readonly snapshotId: string;
  readonly observedAt: string;
  readonly reason: IronCondorCandidateSkipReason;
  readonly role?: IronCondorLegRole;
  readonly contractId?: string;
  readonly right?: OptionRight;
  readonly strikePaise?: bigint;
}

export type IronCondorEntrySkipReason =
  | "OPEN_POSITION"
  | "ENTRY_SESSION_UNAVAILABLE"
  | "NO_ELIGIBLE_SNAPSHOT"
  | "NO_VALID_ENTRY";

export type IronCondorLegRole = "long-put" | "short-put" | "short-call" | "long-call";

export interface SelectedIronCondorLeg {
  readonly contractId: string;
  readonly role: IronCondorLegRole;
  readonly side: OrderSide;
  readonly strikePaise: bigint;
}

export type IronCondorEntryResult =
  | {
      readonly status: "blocked";
      readonly issues: readonly IronCondorSettingIssue[];
      readonly candidateSkips: readonly [];
    }
  | {
      readonly status: "skipped";
      readonly reason: IronCondorEntrySkipReason;
      readonly candidateSkips: readonly IronCondorCandidateSkip[];
    }
  | {
      readonly status: "opened";
      readonly entrySnapshotId: string;
      readonly entryObservedAt: string;
      readonly entrySession: ResolvedDteSession;
      readonly atmStrikePaise: bigint;
      readonly initialGrossCreditPaise: bigint;
      readonly selectedLegs: readonly SelectedIronCondorLeg[];
      readonly opening: OptionBasketExecution;
      readonly profitTargetPercent: string;
      readonly stopLossPercent: string;
      readonly candidateSkips: readonly IronCondorCandidateSkip[];
    };

interface TimestampValue {
  readonly epoch: number;
  readonly localDate: string;
}

interface LegDefinition {
  readonly role: IronCondorLegRole;
  readonly side: OrderSide;
  readonly right: OptionRight;
  readonly strikePaise: bigint;
}

interface SelectedLeg extends SelectedIronCondorLeg {
  readonly contract: OptionContract;
}

interface CandidateOpening {
  readonly status: "opened";
  readonly atmStrikePaise: bigint;
  readonly initialGrossCreditPaise: bigint;
  readonly selectedLegs: readonly SelectedLeg[];
  readonly opening: OptionBasketExecution;
}

interface CandidateRejected {
  readonly status: "rejected";
  readonly reason: IronCondorCandidateSkipReason;
  readonly role?: IronCondorLegRole;
  readonly contractId?: string;
  readonly right?: OptionRight;
  readonly strikePaise?: bigint;
}

interface LegSelection {
  readonly status: "selected";
  readonly legs: readonly SelectedLeg[];
}

type QuoteIndex = ReadonlyMap<string, ReadonlyMap<string, OptionQuote>>;

const NIFTY_UNDERLYING = "NIFTY 50";
const IST_OFFSET_MS = 19_800_000;
const TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?\+05:30$/;
const POSITIVE_PERCENT_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;
const quoteIndexes = new WeakMap<CanonicalDataset, QuoteIndex>();

function parseTimestamp(value: string): TimestampValue | undefined {
  const match = TIMESTAMP_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }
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
  return {
    epoch: local.getTime() - IST_OFFSET_MS,
    localDate: `${match[1]}-${match[2]}-${match[3]}`,
  };
}

function isPositivePercent(value: string | undefined): value is string {
  return typeof value === "string" && POSITIVE_PERCENT_PATTERN.test(value) && /[1-9]/.test(value);
}

function validateSettings(request: IronCondorEntryRequest): IronCondorSettingIssue[] {
  const issues: IronCondorSettingIssue[] = [];
  if (!isPositivePercent(request.profitTargetPercent)) {
    issues.push({
      code: "INVALID_PROFIT_TARGET_PERCENT",
      field: "profitTargetPercent",
      message: "Profit target percent must be an explicit positive decimal.",
    });
  }
  if (!isPositivePercent(request.stopLossPercent)) {
    issues.push({
      code: "INVALID_STOP_LOSS_PERCENT",
      field: "stopLossPercent",
      message: "Stop loss percent must be an explicit positive decimal.",
    });
  }
  return issues;
}

function findOpenSession(
  dataset: CanonicalDataset,
  entrySessionDate: string,
): OpenCalendarDay | undefined {
  const day = dataset.exchangeCalendar.find((candidate) => candidate.date === entrySessionDate);
  return day?.status === "open" ? day : undefined;
}

function eligibleSnapshots(dataset: CanonicalDataset, session: OpenCalendarDay): OptionSnapshot[] {
  const sessionOpen = parseTimestamp(session.sessionOpen);
  const sessionClose = parseTimestamp(session.sessionClose);
  const entryStart = parseTimestamp(`${session.date}T09:45:00+05:30`);
  if (!sessionOpen || !sessionClose || !entryStart) {
    return [];
  }
  const startEpoch = Math.max(sessionOpen.epoch, entryStart.epoch);
  return dataset.optionSnapshots
    .map((snapshot) => ({ snapshot, timestamp: parseTimestamp(snapshot.observedAt) }))
    .filter(
      (item): item is { snapshot: OptionSnapshot; timestamp: TimestampValue } =>
        item.timestamp !== undefined &&
        item.timestamp.localDate === session.date &&
        item.timestamp.epoch >= startEpoch &&
        item.timestamp.epoch < sessionClose.epoch &&
        item.snapshot.exchange === "NSE" &&
        item.snapshot.underlying === NIFTY_UNDERLYING,
    )
    .sort(
      (left, right) =>
        left.timestamp.epoch - right.timestamp.epoch ||
        (left.snapshot.snapshotId < right.snapshot.snapshotId
          ? -1
          : left.snapshot.snapshotId > right.snapshot.snapshotId
            ? 1
            : 0),
    )
    .map(({ snapshot }) => snapshot);
}

function eligibleContracts(
  dataset: CanonicalDataset,
  request: IronCondorEntryRequest,
): OptionContract[] {
  const { expiryDate, resolvedDate } = request.entrySession;
  return dataset.optionContracts.filter(
    (contract) =>
      contract.exchange === "NSE" &&
      contract.underlying === NIFTY_UNDERLYING &&
      contract.expiryDate === expiryDate &&
      contract.series === request.series &&
      contract.listedFrom <= resolvedDate &&
      contract.listedThrough >= resolvedDate,
  );
}

function nearestStrike(
  contracts: readonly OptionContract[],
  spotPaise: bigint,
): bigint | undefined {
  const strikes = [
    ...new Set(
      contracts
        .map((contract) => parseInrPaise(contract.strike))
        .filter((strike): strike is bigint => strike !== undefined && strike > 0n)
        .map((strike) => strike.toString()),
    ),
  ].map(BigInt);
  let nearest: bigint | undefined;
  let nearestDistance: bigint | undefined;
  for (const strike of strikes) {
    const distance = strike >= spotPaise ? strike - spotPaise : spotPaise - strike;
    if (
      nearest === undefined ||
      nearestDistance === undefined ||
      distance < nearestDistance ||
      (distance === nearestDistance && strike < nearest)
    ) {
      nearest = strike;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function legDefinitions(atmStrikePaise: bigint): readonly LegDefinition[] {
  const hundredPoints = 10_000n;
  return [
    {
      role: "long-put",
      side: "buy",
      right: "put",
      strikePaise: atmStrikePaise - 5n * hundredPoints,
    },
    {
      role: "short-put",
      side: "sell",
      right: "put",
      strikePaise: atmStrikePaise - 4n * hundredPoints,
    },
    {
      role: "short-call",
      side: "sell",
      right: "call",
      strikePaise: atmStrikePaise + 4n * hundredPoints,
    },
    {
      role: "long-call",
      side: "buy",
      right: "call",
      strikePaise: atmStrikePaise + 5n * hundredPoints,
    },
  ];
}

function selectLegs(
  contracts: readonly OptionContract[],
  atmStrikePaise: bigint,
): LegSelection | CandidateRejected {
  const selected: SelectedLeg[] = [];
  for (const definition of legDefinitions(atmStrikePaise)) {
    if (definition.strikePaise <= 0n) {
      return {
        status: "rejected",
        reason: "MISSING_REQUIRED_CONTRACT",
        role: definition.role,
        right: definition.right,
        strikePaise: definition.strikePaise,
      };
    }
    const contract = contracts.find(
      (candidate) =>
        candidate.right === definition.right &&
        parseInrPaise(candidate.strike) === definition.strikePaise,
    );
    if (!contract) {
      return {
        status: "rejected",
        reason: "MISSING_REQUIRED_CONTRACT",
        role: definition.role,
        right: definition.right,
        strikePaise: definition.strikePaise,
      };
    }
    selected.push({
      contract,
      contractId: contract.contractId,
      role: definition.role,
      side: definition.side,
      strikePaise: definition.strikePaise,
    });
  }
  return { status: "selected", legs: selected };
}

function quoteFor(
  quotes: QuoteIndex,
  snapshotId: string,
  contractId: string,
): OptionQuote | undefined {
  return quotes.get(snapshotId)?.get(contractId);
}

function indexQuotes(quotes: readonly OptionQuote[]): QuoteIndex {
  const bySnapshot = new Map<string, Map<string, OptionQuote>>();
  for (const quote of quotes) {
    const byContract = bySnapshot.get(quote.snapshotId) ?? new Map<string, OptionQuote>();
    byContract.set(quote.contractId, quote);
    bySnapshot.set(quote.snapshotId, byContract);
  }
  return bySnapshot;
}

function quoteIndexFor(dataset: CanonicalDataset): QuoteIndex {
  const existing = quoteIndexes.get(dataset);
  if (existing) {
    return existing;
  }
  const created = indexQuotes(dataset.optionQuotes);
  quoteIndexes.set(dataset, created);
  return created;
}

function usableQuote(
  quote: OptionQuote,
  contract: OptionContract,
):
  | { readonly bidPaise: bigint; readonly askPaise: bigint; readonly tickPaise: bigint }
  | undefined {
  const bidPaise = parseInrPaise(quote.bid);
  const askPaise = parseInrPaise(quote.ask);
  const tickPaise = parseInrPaise(contract.tickSize);
  if (
    bidPaise === undefined ||
    askPaise === undefined ||
    tickPaise === undefined ||
    bidPaise <= 0n ||
    askPaise <= 0n ||
    tickPaise <= 0n ||
    bidPaise > askPaise ||
    bidPaise % tickPaise !== 0n ||
    askPaise % tickPaise !== 0n
  ) {
    return undefined;
  }
  return { bidPaise, askPaise, tickPaise };
}

function evaluateCandidate(
  snapshot: OptionSnapshot,
  contracts: readonly OptionContract[],
  quotes: QuoteIndex,
): CandidateOpening | CandidateRejected {
  const spotPaise = snapshot.underlyingSpot ? parseInrPaise(snapshot.underlyingSpot) : undefined;
  if (spotPaise === undefined || spotPaise <= 0n) {
    return { status: "rejected", reason: "MISSING_UNDERLYING_SPOT" };
  }
  const atmStrikePaise = nearestStrike(contracts, spotPaise);
  if (atmStrikePaise === undefined) {
    return { status: "rejected", reason: "NO_LISTED_ATM_STRIKE" };
  }
  const selection = selectLegs(contracts, atmStrikePaise);
  if (selection.status === "rejected") {
    return selection;
  }
  const selectedLegs = selection.legs;
  const lotSize = selectedLegs[0]?.contract.lotSize;
  const mismatchedLot = selectedLegs.find((leg) => leg.contract.lotSize !== lotSize);
  if (lotSize === undefined || !Number.isSafeInteger(lotSize) || lotSize <= 0 || mismatchedLot) {
    return {
      status: "rejected",
      reason: "MIXED_LOT_SIZE",
      role: mismatchedLot?.role,
      contractId: mismatchedLot?.contractId,
      right: mismatchedLot?.contract.right,
      strikePaise: mismatchedLot?.strikePaise,
    };
  }

  const requests: OptionFillRequest[] = [];
  for (const leg of selectedLegs) {
    const quote = quoteFor(quotes, snapshot.snapshotId, leg.contractId);
    if (!quote) {
      return {
        status: "rejected",
        reason: "MISSING_REQUIRED_QUOTE",
        role: leg.role,
        contractId: leg.contractId,
        right: leg.contract.right,
        strikePaise: leg.strikePaise,
      };
    }
    const parsed = usableQuote(quote, leg.contract);
    if (!parsed) {
      return {
        status: "rejected",
        reason: "UNUSABLE_QUOTE",
        role: leg.role,
        contractId: leg.contractId,
        right: leg.contract.right,
        strikePaise: leg.strikePaise,
      };
    }
    requests.push({
      orderId: `entry:${snapshot.snapshotId}:${leg.role}`,
      instrumentId: leg.contractId,
      observedAt: snapshot.observedAt,
      quantity: lotSize,
      side: leg.side,
      phase: "entry",
      ...parsed,
    });
  }

  let opening: OptionBasketExecution;
  try {
    opening = executeOptionBasket(requests);
  } catch {
    return { status: "rejected", reason: "UNUSABLE_QUOTE" };
  }
  const initialGrossCreditPaise = opening.fills.reduce(
    (total, fill) => total + fill.grossCashPaise,
    0n,
  );
  if (initialGrossCreditPaise <= 0n) {
    return { status: "rejected", reason: "NON_POSITIVE_MODELED_CREDIT" };
  }
  return {
    status: "opened",
    atmStrikePaise,
    initialGrossCreditPaise,
    selectedLegs,
    opening,
  };
}

export function findIronCondorEntry(
  dataset: CanonicalDataset,
  request: IronCondorEntryRequest,
): IronCondorEntryResult {
  const issues = validateSettings(request);
  if (issues.length > 0) {
    return { status: "blocked", issues, candidateSkips: [] };
  }
  if (request.heldPosition) {
    return { status: "skipped", reason: "OPEN_POSITION", candidateSkips: [] };
  }
  let entrySession: DteSessionResolution;
  try {
    entrySession = resolveDteSession(dataset, {
      expiryDate: request.entrySession.expiryDate,
      requestedDte: 14,
      purpose: "entry",
    });
  } catch {
    return { status: "skipped", reason: "ENTRY_SESSION_UNAVAILABLE", candidateSkips: [] };
  }
  if (
    entrySession.status !== "resolved" ||
    request.entrySession.status !== entrySession.status ||
    request.entrySession.expiryDate !== entrySession.expiryDate ||
    request.entrySession.requestedDte !== entrySession.requestedDte ||
    request.entrySession.targetDate !== entrySession.targetDate ||
    request.entrySession.resolvedDate !== entrySession.resolvedDate ||
    request.entrySession.actualDte !== entrySession.actualDte ||
    request.entrySession.rolled !== entrySession.rolled ||
    request.entrySession.outcome !== entrySession.outcome
  ) {
    return { status: "skipped", reason: "ENTRY_SESSION_UNAVAILABLE", candidateSkips: [] };
  }
  const session = findOpenSession(dataset, entrySession.resolvedDate);
  if (!session) {
    return { status: "skipped", reason: "ENTRY_SESSION_UNAVAILABLE", candidateSkips: [] };
  }
  const snapshots = eligibleSnapshots(dataset, session);
  if (snapshots.length === 0) {
    return { status: "skipped", reason: "NO_ELIGIBLE_SNAPSHOT", candidateSkips: [] };
  }
  const contracts = eligibleContracts(dataset, request);
  const quotes = quoteIndexFor(dataset);
  const candidateSkips: IronCondorCandidateSkip[] = [];
  for (const snapshot of snapshots) {
    const candidate = evaluateCandidate(snapshot, contracts, quotes);
    if (candidate.status === "rejected") {
      const { status: _status, ...rejection } = candidate;
      candidateSkips.push({
        snapshotId: snapshot.snapshotId,
        observedAt: snapshot.observedAt,
        ...rejection,
      });
      continue;
    }
    return {
      status: "opened",
      entrySnapshotId: snapshot.snapshotId,
      entryObservedAt: snapshot.observedAt,
      entrySession,
      atmStrikePaise: candidate.atmStrikePaise,
      initialGrossCreditPaise: candidate.initialGrossCreditPaise,
      selectedLegs: candidate.selectedLegs.map(({ contract: _contract, ...leg }) => leg),
      opening: candidate.opening,
      profitTargetPercent: request.profitTargetPercent as string,
      stopLossPercent: request.stopLossPercent as string,
      candidateSkips,
    };
  }
  return { status: "skipped", reason: "NO_VALID_ENTRY", candidateSkips };
}
