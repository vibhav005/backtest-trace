import type { CanonicalDataset, ExchangeCalendarDay } from "../domain";

const open = (date: string): ExchangeCalendarDay => ({
  date,
  status: "open",
  sessionOpen: `${date}T09:15:00+05:30`,
  sessionClose: `${date}T15:30:00+05:30`,
  sourceRef: `synthetic/dte-calendar/${date}`,
});

const closed = (date: string, reason: string): ExchangeCalendarDay => ({
  date,
  status: "closed",
  reason,
  sourceRef: `synthetic/dte-calendar/${date}`,
});

export function createSyntheticDteCalendarOracle(): CanonicalDataset {
  return {
    schemaVersion: "1",
    datasetId: "synthetic-dte-calendar-oracle",
    contentDigest: "synthetic-dte-calendar-oracle-v1",
    timestampZone: "Asia/Kolkata",
    coverage: { from: "2026-01-06", through: "2026-01-22" },
    provenance: {
      kind: "synthetic",
      source: "Backtest Trace DTE calendar oracle",
      usageRights: "Project-owned synthetic data",
    },
    exchangeCalendar: [
      closed("2026-01-06", "Synthetic holiday"),
      open("2026-01-07"),
      open("2026-01-08"),
      open("2026-01-09"),
      closed("2026-01-10", "Synthetic weekend"),
      closed("2026-01-11", "Synthetic weekend"),
      open("2026-01-12"),
      open("2026-01-13"),
      open("2026-01-14"),
      open("2026-01-15"),
      open("2026-01-16"),
      closed("2026-01-17", "Synthetic weekend"),
      closed("2026-01-18", "Synthetic weekend"),
      open("2026-01-19"),
      open("2026-01-20"),
      open("2026-01-21"),
      open("2026-01-22"),
    ],
    optionContracts: [
      {
        contractId: "NIFTY-20260120-24000-C",
        exchange: "NSE",
        underlying: "NIFTY 50",
        expiryDate: "2026-01-20",
        series: "weekly",
        right: "call",
        strike: "24000.00",
        lotSize: 10,
        tickSize: "0.05",
        listedFrom: "2025-12-01",
        listedThrough: "2026-01-20",
        sourceRef: "synthetic/dte-calendar/contract",
      },
      {
        contractId: "NIFTY-20260122-24000-C",
        exchange: "NSE",
        underlying: "NIFTY 50",
        expiryDate: "2026-01-22",
        series: "monthly",
        right: "call",
        strike: "24000.00",
        lotSize: 10,
        tickSize: "0.05",
        listedFrom: "2025-12-01",
        listedThrough: "2026-01-22",
        sourceRef: "synthetic/dte-calendar/weekend-roll-contract",
      },
    ],
    optionSnapshots: [],
    optionQuotes: [],
    equityBars: [],
  };
}
