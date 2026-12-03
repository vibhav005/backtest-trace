import type { CanonicalDataset, OptionQuote } from "../domain";
import { createSyntheticEmaOracle } from "./equity-ema";
import { createSyntheticIronCondorEntryOracle } from "./iron-condor-entry";

export const SYNTHETIC_DEMOS = [
  {
    id: "iron-condor-lifecycle-v1",
    strategy: "iron-condor",
    title: "NIFTY 14-DTE to 4-DTE Iron Condor",
  },
  {
    id: "equity-ema-v1",
    strategy: "equity-ema",
    title: "Long-only EMA 20/50 crossover",
  },
] as const;

export type SyntheticDemoId = (typeof SYNTHETIC_DEMOS)[number]["id"];

function createSyntheticIronCondorLifecycle(): CanonicalDataset {
  const base = createSyntheticIronCondorEntryOracle();
  const snapshotId = "scheduled-exit-20260116-151500";
  const held = new Set([
    "NIFTY-20260120-23500-P",
    "NIFTY-20260120-23600-P",
    "NIFTY-20260120-24400-C",
    "NIFTY-20260120-24500-C",
  ]);
  const optionQuotes: OptionQuote[] = base.optionContracts
    .filter((contract) => held.has(contract.contractId))
    .map((contract) => {
      const isLong = contract.strike === "23500.00" || contract.strike === "24500.00";
      return {
        snapshotId,
        contractId: contract.contractId,
        bid: isLong ? "10.00" : "29.95",
        ask: isLong ? "10.05" : "30.00",
        sourceRef: `synthetic/demo/condor-exit/${contract.contractId}`,
      };
    });
  return {
    ...base,
    datasetId: "synthetic-iron-condor-lifecycle-v1",
    contentDigest: "synthetic-iron-condor-lifecycle-digest-v1",
    provenance: {
      kind: "synthetic",
      source: "Backtest Trace Iron Condor lifecycle demonstration",
      usageRights: "Project-owned synthetic data",
    },
    optionSnapshots: [
      ...base.optionSnapshots,
      {
        snapshotId,
        exchange: "NSE",
        underlying: "NIFTY 50",
        observedAt: "2026-01-16T15:15:00+05:30",
        sourceRef: "synthetic/demo/condor-exit/snapshot",
      },
    ],
    optionQuotes: [...base.optionQuotes, ...optionQuotes],
  };
}

export function createSyntheticDemo(id: SyntheticDemoId): CanonicalDataset {
  if (id === "iron-condor-lifecycle-v1") return createSyntheticIronCondorLifecycle();
  if (id === "equity-ema-v1") {
    const equity = createSyntheticEmaOracle();
    return {
      ...equity,
      provenance: {
        ...equity.provenance,
        usageRights: "Project-owned synthetic data",
      },
    };
  }
  throw new RangeError("Unknown synthetic demo ID.");
}
