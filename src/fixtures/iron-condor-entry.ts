import type {
  CanonicalDataset,
  ExchangeCalendarDay,
  OptionContract,
  OptionQuote,
  OptionRight,
} from "../domain";

const EXPIRY_DATE = "2026-01-20";
const ENTRY_DATE = "2026-01-06";
const SNAPSHOT_ID = "entry-20260106-094500";

function contract(right: OptionRight, strike: number): OptionContract {
  const suffix = right === "put" ? "P" : "C";
  const contractId = `NIFTY-${EXPIRY_DATE.replaceAll("-", "")}-${strike}-${suffix}`;
  return {
    contractId,
    exchange: "NSE",
    underlying: "NIFTY 50",
    expiryDate: EXPIRY_DATE,
    series: "weekly",
    right,
    strike: `${strike}.00`,
    lotSize: 50,
    tickSize: "0.05",
    listedFrom: "2025-12-01",
    listedThrough: EXPIRY_DATE,
    sourceRef: `synthetic/iron-condor/contracts/${contractId}`,
  };
}

function quote(contractId: string, bid: string, ask: string): OptionQuote {
  return {
    snapshotId: SNAPSHOT_ID,
    contractId,
    bid,
    ask,
    sourceRef: `synthetic/iron-condor/quotes/${contractId}`,
  };
}

function open(date: string): ExchangeCalendarDay {
  return {
    date,
    status: "open",
    sessionOpen: `${date}T09:15:00+05:30`,
    sessionClose: `${date}T15:30:00+05:30`,
    sourceRef: `synthetic/iron-condor/calendar/${date}`,
  };
}

function closed(date: string): ExchangeCalendarDay {
  return {
    date,
    status: "closed",
    reason: "Synthetic exchange closure",
    sourceRef: `synthetic/iron-condor/calendar/${date}`,
  };
}

export function createSyntheticIronCondorEntryOracle(): CanonicalDataset {
  const optionContracts = [
    contract("put", 23_500),
    contract("put", 23_600),
    contract("put", 24_000),
    contract("call", 24_000),
    contract("put", 24_100),
    contract("call", 24_100),
    contract("call", 24_400),
    contract("call", 24_500),
  ];
  const byIdentity = new Map(
    optionContracts.map((item) => [`${item.right}:${item.strike}`, item.contractId]),
  );
  const optionQuotes = [
    quote(byIdentity.get("put:23500.00") ?? "", "19.95", "20.00"),
    quote(byIdentity.get("put:23600.00") ?? "", "50.00", "50.05"),
    quote(byIdentity.get("call:24400.00") ?? "", "55.00", "55.05"),
    quote(byIdentity.get("call:24500.00") ?? "", "21.95", "22.00"),
  ];

  return {
    schemaVersion: "1",
    datasetId: "synthetic-iron-condor-entry-oracle",
    contentDigest: "synthetic-iron-condor-entry-oracle-v1",
    timestampZone: "Asia/Kolkata",
    coverage: { from: ENTRY_DATE, through: EXPIRY_DATE },
    provenance: {
      kind: "synthetic",
      source: "Backtest Trace Iron Condor entry oracle",
      usageRights: "Project-owned synthetic data",
    },
    exchangeCalendar: [
      open("2026-01-06"),
      open("2026-01-07"),
      open("2026-01-08"),
      open("2026-01-09"),
      closed("2026-01-10"),
      closed("2026-01-11"),
      open("2026-01-12"),
      open("2026-01-13"),
      open("2026-01-14"),
      open("2026-01-15"),
      open("2026-01-16"),
      closed("2026-01-17"),
      closed("2026-01-18"),
      open("2026-01-19"),
      open("2026-01-20"),
    ],
    optionContracts,
    optionSnapshots: [
      {
        snapshotId: SNAPSHOT_ID,
        exchange: "NSE",
        underlying: "NIFTY 50",
        observedAt: `${ENTRY_DATE}T09:45:00+05:30`,
        underlyingSpot: "24000.00",
        sourceRef: `synthetic/iron-condor/snapshots/${SNAPSHOT_ID}`,
      },
    ],
    optionQuotes,
    equityBars: [],
  };
}
