export const CANONICAL_DATASET_SCHEMA_VERSION = "1" as const;
export const CANONICAL_TIMESTAMP_ZONE = "Asia/Kolkata" as const;
export const SUPPORTED_EQUITY_INTERVALS = ["5m", "15m", "1h", "1d"] as const;

export type Exchange = "NSE";
export type EquityInterval = (typeof SUPPORTED_EQUITY_INTERVALS)[number];
export type ProvenanceKind = "synthetic" | "manual" | "imported";
export type OptionRight = "put" | "call";
export type OptionSeries = "weekly" | "monthly";

export interface DatasetCoverage {
  readonly from: string;
  readonly through: string;
}

export interface DatasetProvenance {
  readonly kind: ProvenanceKind;
  readonly source: string;
  readonly usageRights: string;
}

interface CalendarDayBase {
  readonly date: string;
  readonly sourceRef: string;
}

export interface OpenCalendarDay extends CalendarDayBase {
  readonly status: "open";
  readonly sessionOpen: string;
  readonly sessionClose: string;
}

export interface ClosedCalendarDay extends CalendarDayBase {
  readonly status: "closed";
  readonly reason?: string;
}

export type ExchangeCalendarDay = OpenCalendarDay | ClosedCalendarDay;

export interface UnknownCalendarDay {
  readonly date: string;
  readonly status: "unknown";
}

export type CalendarDayLookup = ExchangeCalendarDay | UnknownCalendarDay;

export interface OptionContract {
  readonly contractId: string;
  readonly exchange: Exchange;
  readonly underlying: string;
  readonly expiryDate: string;
  readonly series: OptionSeries;
  readonly right: OptionRight;
  readonly strike: string;
  readonly lotSize: number;
  readonly tickSize: string;
  readonly listedFrom: string;
  readonly listedThrough: string;
  readonly sourceRef: string;
}

export interface OptionSnapshot {
  readonly snapshotId: string;
  readonly exchange: Exchange;
  readonly underlying: string;
  readonly observedAt: string;
  readonly underlyingSpot?: string;
  readonly sourceRef: string;
}

export interface OptionQuote {
  readonly snapshotId: string;
  readonly contractId: string;
  readonly bid: string;
  readonly ask: string;
  readonly sourceRef: string;
}

export interface EquityBar {
  readonly barId: string;
  readonly exchange: Exchange;
  readonly symbol: string;
  readonly interval: EquityInterval;
  readonly sessionDate: string;
  readonly openTime: string;
  readonly closeTime: string;
  readonly priceBasis: "raw";
  readonly open: string;
  readonly high: string;
  readonly low: string;
  readonly close: string;
  readonly volume?: string;
  readonly sourceRef: string;
}

export interface CanonicalDataset {
  readonly schemaVersion: typeof CANONICAL_DATASET_SCHEMA_VERSION;
  readonly datasetId: string;
  readonly contentDigest: string;
  readonly timestampZone: typeof CANONICAL_TIMESTAMP_ZONE;
  readonly coverage: DatasetCoverage;
  readonly provenance: DatasetProvenance;
  readonly exchangeCalendar: readonly ExchangeCalendarDay[];
  readonly optionContracts: readonly OptionContract[];
  readonly optionSnapshots: readonly OptionSnapshot[];
  readonly optionQuotes: readonly OptionQuote[];
  readonly equityBars: readonly EquityBar[];
}

export function lookupCalendarDay(dataset: CanonicalDataset, date: string): CalendarDayLookup {
  return dataset.exchangeCalendar.find((day) => day.date === date) ?? { date, status: "unknown" };
}
