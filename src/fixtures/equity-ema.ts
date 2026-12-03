import type { CanonicalDataset, EquityBar, ExchangeCalendarDay } from "../domain/market-data";

const SESSION_OPEN = "09:15:00";
const SESSION_CLOSE = "15:30:00";

function dateAt(offset: number): string {
  const date = new Date(Date.UTC(2026, 0, 5 + offset));
  return date.toISOString().slice(0, 10);
}

function price(value: number): string {
  return value.toFixed(2);
}

export interface SyntheticEmaOracleOptions {
  readonly closes?: readonly number[];
  readonly opens?: readonly number[];
}

export function createSyntheticEmaOracle(
  options: SyntheticEmaOracleOptions = {},
): CanonicalDataset {
  const closes = options.closes ?? [...Array.from({ length: 50 }, () => 100), 110, 110, 80, 80];
  const opens =
    options.opens ??
    closes.map((close, index) => {
      if (index === 51) return 100;
      if (index === 53) return 80;
      return index === 0 ? close : (closes[index - 1] ?? close);
    });
  if (opens.length !== closes.length) {
    throw new RangeError("Synthetic EMA opens and closes must have equal lengths.");
  }

  const exchangeCalendar: ExchangeCalendarDay[] = closes.map((_, index) => {
    const date = dateAt(index);
    return {
      date,
      status: "open",
      sessionOpen: `${date}T${SESSION_OPEN}+05:30`,
      sessionClose: `${date}T${SESSION_CLOSE}+05:30`,
      sourceRef: `synthetic-calendar-${index + 1}`,
    };
  });
  const equityBars: EquityBar[] = closes.map((close, index) => {
    const date = dateAt(index);
    const open = opens[index] ?? close;
    return {
      barId: `EMA-D-${index + 1}`,
      exchange: "NSE",
      symbol: "SYNTH",
      interval: "1d",
      sessionDate: date,
      openTime: `${date}T${SESSION_OPEN}+05:30`,
      closeTime: `${date}T${SESSION_CLOSE}+05:30`,
      priceBasis: "raw",
      open: price(open),
      high: price(Math.max(open, close) + 1),
      low: price(Math.max(0.01, Math.min(open, close) - 1)),
      close: price(close),
      volume: "1000",
      sourceRef: `synthetic-equity-${index + 1}`,
    };
  });

  return {
    schemaVersion: "1",
    datasetId: "synthetic-ema-oracle-v1",
    contentDigest: "synthetic-ema-oracle-digest-v1",
    timestampZone: "Asia/Kolkata",
    coverage: { from: dateAt(0), through: dateAt(closes.length - 1) },
    provenance: {
      kind: "synthetic",
      source: "Backtest Trace EMA golden oracle",
      usageRights: "Project-owned synthetic fixture",
    },
    exchangeCalendar,
    optionContracts: [],
    optionSnapshots: [],
    optionQuotes: [],
    equityBars,
  };
}
