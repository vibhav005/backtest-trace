import { describe, expect, it } from "vitest";

import { createSyntheticIronCondorEntryOracle } from "../fixtures/iron-condor-entry";
import { validateAndNormalizeDataset } from "../import/validate-dataset";
import { findIronCondorEntry, type IronCondorEntryRequest } from "./iron-condor-entry";
import type { CanonicalDataset, OptionQuote, OptionSnapshot } from "./market-data";

const validRequest = (): IronCondorEntryRequest => ({
  entrySession: {
    status: "resolved",
    expiryDate: "2026-01-20",
    requestedDte: 14,
    targetDate: "2026-01-06",
    resolvedDate: "2026-01-06",
    actualDte: 14,
    rolled: false,
    outcome: "continue",
  },
  series: "weekly",
  profitTargetPercent: "25",
  stopLossPercent: "50",
});

function snapshotCopy(
  dataset: CanonicalDataset,
  snapshotId: string,
  observedAt: string,
): { snapshot: OptionSnapshot; quotes: OptionQuote[] } {
  const first = dataset.optionSnapshots[0];
  if (!first) {
    throw new Error("Synthetic entry oracle requires a snapshot.");
  }
  return {
    snapshot: { ...first, snapshotId, observedAt, sourceRef: `synthetic/${snapshotId}` },
    quotes: dataset.optionQuotes.map((quote) => ({
      ...quote,
      snapshotId,
      sourceRef: `synthetic/${snapshotId}/${quote.contractId}`,
    })),
  };
}

describe("Iron Condor entry selection", () => {
  it("uses a synthetic oracle that passes the canonical validation boundary", () => {
    expect(validateAndNormalizeDataset(createSyntheticIronCondorEntryOracle())).toMatchObject({
      ok: true,
    });
  });

  it("opens the exact four-leg basket at the first valid synchronized snapshot", () => {
    const result = findIronCondorEntry(createSyntheticIronCondorEntryOracle(), validRequest());

    expect(result).toMatchObject({
      status: "opened",
      entrySnapshotId: "entry-20260106-094500",
      entryObservedAt: "2026-01-06T09:45:00+05:30",
      entrySession: {
        expiryDate: "2026-01-20",
        requestedDte: 14,
        targetDate: "2026-01-06",
        resolvedDate: "2026-01-06",
      },
      atmStrikePaise: 2_400_000n,
      profitTargetPercent: "25",
      stopLossPercent: "50",
      selectedLegs: [
        { role: "long-put", side: "buy", strikePaise: 2_350_000n },
        { role: "short-put", side: "sell", strikePaise: 2_360_000n },
        { role: "short-call", side: "sell", strikePaise: 2_440_000n },
        { role: "long-call", side: "buy", strikePaise: 2_450_000n },
      ],
      candidateSkips: [],
    });
    if (result.status !== "opened") {
      throw new Error("Expected an opening.");
    }
    expect(result.initialGrossCreditPaise).toBe(311_000n);
    expect(result.opening.fills).toHaveLength(4);
    expect(new Set(result.opening.fills.map((fill) => fill.observedAt))).toEqual(
      new Set(["2026-01-06T09:45:00+05:30"]),
    );
  });

  it("continues chronologically after a missing quote and opens the next valid snapshot", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const later = snapshotCopy(base, "entry-20260106-095000", "2026-01-06T09:50:00+05:30");
    const evenLater = snapshotCopy(base, "entry-20260106-095500", "2026-01-06T09:55:00+05:30");
    const dataset = {
      ...base,
      optionSnapshots: [evenLater.snapshot, ...base.optionSnapshots, later.snapshot],
      optionQuotes: [...base.optionQuotes.slice(1), ...evenLater.quotes, ...later.quotes],
    };

    expect(findIronCondorEntry(dataset, validRequest())).toMatchObject({
      status: "opened",
      entrySnapshotId: "entry-20260106-095000",
      candidateSkips: [
        {
          snapshotId: "entry-20260106-094500",
          reason: "MISSING_REQUIRED_QUOTE",
          role: "long-put",
          contractId: "NIFTY-20260120-23500-P",
        },
      ],
    });
  });

  it("chooses the lower listed strike when spot is exactly between two strikes", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const snapshot = base.optionSnapshots[0];
    if (!snapshot) {
      throw new Error("Synthetic entry oracle requires a snapshot.");
    }
    const optionContracts = [...base.optionContracts].sort((left, right) => {
      if (left.strike === "24100.00" && right.strike === "24000.00") {
        return -1;
      }
      if (left.strike === "24000.00" && right.strike === "24100.00") {
        return 1;
      }
      return 0;
    });
    const result = findIronCondorEntry(
      {
        ...base,
        optionContracts,
        optionSnapshots: [{ ...snapshot, underlyingSpot: "24050.00" }],
      },
      validRequest(),
    );

    expect(result).toMatchObject({ status: "opened", atmStrikePaise: 2_400_000n });
  });

  it("ignores nearer strikes from a different expiry or series", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const template = base.optionContracts.find(
      (contract) => contract.right === "put" && contract.strike === "24000.00",
    );
    if (!template) {
      throw new Error("Synthetic entry oracle requires its ATM contract.");
    }
    const optionContracts = [
      ...base.optionContracts,
      {
        ...template,
        contractId: "NIFTY-OTHER-SERIES-24025-P",
        series: "monthly" as const,
        strike: "24025.00",
      },
      {
        ...template,
        contractId: "NIFTY-OTHER-EXPIRY-24010-P",
        expiryDate: "2026-01-27",
        listedThrough: "2026-01-27",
        strike: "24010.00",
      },
    ];

    const snapshot = base.optionSnapshots[0];
    if (!snapshot) {
      throw new Error("Synthetic entry oracle requires a snapshot.");
    }
    expect(
      findIronCondorEntry(
        {
          ...base,
          optionContracts,
          optionSnapshots: [{ ...snapshot, underlyingSpot: "24020.00" }],
        },
        validRequest(),
      ),
    ).toMatchObject({
      status: "opened",
      atmStrikePaise: 2_400_000n,
    });
  });

  it("records a non-positive modeled credit without opening a basket", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const optionQuotes = base.optionQuotes.map((quote) => {
      const contract = base.optionContracts.find((item) => item.contractId === quote.contractId);
      const isShort =
        (contract?.right === "put" && contract.strike === "23600.00") ||
        (contract?.right === "call" && contract.strike === "24400.00");
      return isShort ? { ...quote, bid: "10.00", ask: "10.05" } : quote;
    });

    expect(findIronCondorEntry({ ...base, optionQuotes }, validRequest())).toMatchObject({
      status: "skipped",
      reason: "NO_VALID_ENTRY",
      candidateSkips: [{ reason: "NON_POSITIVE_MODELED_CREDIT" }],
    });
  });

  it("does not substitute a nearby contract when an exact required leg is absent", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const missing = base.optionContracts.find(
      (contract) => contract.right === "put" && contract.strike === "23500.00",
    );
    if (!missing) {
      throw new Error("Synthetic entry oracle requires its long put.");
    }
    const optionContracts = base.optionContracts.filter(
      (contract) => contract.contractId !== missing.contractId,
    );
    const optionQuotes = base.optionQuotes.filter(
      (quote) => quote.contractId !== missing.contractId,
    );
    const dataset = { ...base, optionContracts, optionQuotes };
    expect(validateAndNormalizeDataset(dataset)).toMatchObject({ ok: true });

    expect(findIronCondorEntry(dataset, validRequest())).toMatchObject({
      status: "skipped",
      reason: "NO_VALID_ENTRY",
      candidateSkips: [
        {
          reason: "MISSING_REQUIRED_CONTRACT",
          role: "long-put",
          right: "put",
          strikePaise: 2_350_000n,
        },
      ],
    });
  });

  it("rejects a candidate whose four exact legs do not share one lot size", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const optionContracts = base.optionContracts.map((contract) =>
      contract.right === "call" && contract.strike === "24500.00"
        ? { ...contract, lotSize: 25 }
        : contract,
    );

    expect(findIronCondorEntry({ ...base, optionContracts }, validRequest())).toMatchObject({
      status: "skipped",
      candidateSkips: [{ reason: "MIXED_LOT_SIZE" }],
    });
  });

  it("rejects a candidate with an unusable executable-side quote", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const optionQuotes = base.optionQuotes.map((quote, index) =>
      index === 0 ? { ...quote, ask: "0.00" } : quote,
    );

    expect(findIronCondorEntry({ ...base, optionQuotes }, validRequest())).toMatchObject({
      status: "skipped",
      candidateSkips: [
        {
          reason: "UNUSABLE_QUOTE",
          role: "long-put",
          contractId: "NIFTY-20260120-23500-P",
        },
      ],
    });
  });

  it.each([
    ["blank profit target", { profitTargetPercent: "" }, "INVALID_PROFIT_TARGET_PERCENT"],
    ["zero profit target", { profitTargetPercent: "0" }, "INVALID_PROFIT_TARGET_PERCENT"],
    ["negative stop loss", { stopLossPercent: "-1" }, "INVALID_STOP_LOSS_PERCENT"],
    ["missing stop loss", { stopLossPercent: undefined }, "INVALID_STOP_LOSS_PERCENT"],
  ] as const)("blocks the run for %s", (_label, override, code) => {
    expect(
      findIronCondorEntry(createSyntheticIronCondorEntryOracle(), {
        ...validRequest(),
        ...override,
      }),
    ).toMatchObject({ status: "blocked", issues: [{ code }], candidateSkips: [] });
  });

  it.each([25, ["25"]])("blocks non-string profit target input %j", (profitTargetPercent) => {
    expect(
      findIronCondorEntry(createSyntheticIronCondorEntryOracle(), {
        ...validRequest(),
        profitTargetPercent: profitTargetPercent as never,
      }),
    ).toMatchObject({
      status: "blocked",
      issues: [{ code: "INVALID_PROFIT_TARGET_PERCENT" }],
    });
  });

  it("ignores snapshots at market close and records that no eligible snapshot existed", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const snapshot = base.optionSnapshots[0];
    if (!snapshot) {
      throw new Error("Synthetic entry oracle requires a snapshot.");
    }

    expect(
      findIronCondorEntry(
        {
          ...base,
          optionSnapshots: [{ ...snapshot, observedAt: "2026-01-06T15:30:00+05:30" }],
        },
        validRequest(),
      ),
    ).toEqual({ status: "skipped", reason: "NO_ELIGIBLE_SNAPSHOT", candidateSkips: [] });
  });

  it("ignores a complete snapshot before 09:45 and opens at the lower boundary", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const early = snapshotCopy(base, "entry-20260106-094459999", "2026-01-06T09:44:59.999+05:30");

    expect(
      findIronCondorEntry(
        {
          ...base,
          optionSnapshots: [early.snapshot, ...base.optionSnapshots],
          optionQuotes: [...early.quotes, ...base.optionQuotes],
        },
        validRequest(),
      ),
    ).toMatchObject({
      status: "opened",
      entrySnapshotId: "entry-20260106-094500",
      candidateSkips: [],
    });
  });

  it("rejects a resolved session that does not represent the frozen 14-DTE entry", () => {
    const request = validRequest();
    expect(
      findIronCondorEntry(createSyntheticIronCondorEntryOracle(), {
        ...request,
        entrySession: { ...request.entrySession, requestedDte: 4 },
      }),
    ).toEqual({ status: "skipped", reason: "ENTRY_SESSION_UNAVAILABLE", candidateSkips: [] });
  });

  it("rejects a forged 14-DTE resolution that does not match this dataset", () => {
    const request = validRequest();
    expect(
      findIronCondorEntry(createSyntheticIronCondorEntryOracle(), {
        ...request,
        entrySession: {
          ...request.entrySession,
          resolvedDate: "2026-01-07",
          actualDte: 13,
          rolled: true,
        },
      }),
    ).toEqual({ status: "skipped", reason: "ENTRY_SESSION_UNAVAILABLE", candidateSkips: [] });
  });

  it("cannot satisfy an earlier leg with a delimiter-colliding later quote", () => {
    const base = createSyntheticIronCondorEntryOracle();
    const firstSnapshot = base.optionSnapshots[0];
    const target = base.optionContracts.find(
      (contract) => contract.right === "put" && contract.strike === "23500.00",
    );
    if (!firstSnapshot || !target) {
      throw new Error("Synthetic entry oracle requires its first long put.");
    }
    const firstSnapshotId = "snapshot\u0000suffix";
    const targetContractId = "target";
    const decoySnapshotId = "snapshot";
    const decoyContractId = "suffix\u0000target";
    const optionContracts = base.optionContracts.map((contract) =>
      contract.contractId === target.contractId
        ? { ...contract, contractId: targetContractId }
        : contract,
    );
    optionContracts.push({
      ...target,
      contractId: decoyContractId,
      series: "monthly",
      strike: "23000.00",
    });
    const optionQuotes = base.optionQuotes
      .filter((quote) => quote.contractId !== target.contractId)
      .map((quote) => ({ ...quote, snapshotId: firstSnapshotId }));
    optionQuotes.push({
      snapshotId: decoySnapshotId,
      contractId: decoyContractId,
      bid: "19.95",
      ask: "20.00",
      sourceRef: "synthetic/collision/decoy",
    });

    expect(
      findIronCondorEntry(
        {
          ...base,
          optionContracts,
          optionSnapshots: [
            { ...firstSnapshot, snapshotId: firstSnapshotId },
            {
              ...firstSnapshot,
              snapshotId: decoySnapshotId,
              observedAt: "2026-01-06T09:50:00+05:30",
              underlyingSpot: undefined,
            },
          ],
          optionQuotes,
        },
        validRequest(),
      ),
    ).toMatchObject({
      status: "skipped",
      candidateSkips: [
        {
          snapshotId: firstSnapshotId,
          reason: "MISSING_REQUIRED_QUOTE",
          role: "long-put",
          contractId: targetContractId,
        },
        { snapshotId: decoySnapshotId, reason: "MISSING_UNDERLYING_SPOT" },
      ],
    });
  });

  it("indexes an immutable dataset's quotes only once across expiry searches", () => {
    const base = createSyntheticIronCondorEntryOracle();
    let quoteReads = 0;
    const optionQuotes = new Proxy(base.optionQuotes, {
      get(target, property, receiver) {
        if (typeof property === "string" && /^\d+$/.test(property)) {
          quoteReads += 1;
        }
        return Reflect.get(target, property, receiver);
      },
    });
    const dataset = { ...base, optionQuotes };

    expect(findIronCondorEntry(dataset, validRequest()).status).toBe("opened");
    expect(findIronCondorEntry(dataset, validRequest()).status).toBe("opened");
    expect(quoteReads).toBeLessThanOrEqual(base.optionQuotes.length + 1);
  });

  it("prevents an overlapping entry while a prior basket remains open", () => {
    const dataset = createSyntheticIronCondorEntryOracle();
    const first = findIronCondorEntry(dataset, validRequest());
    if (first.status !== "opened") {
      throw new Error("Synthetic entry oracle should open its first basket.");
    }

    expect(
      findIronCondorEntry(dataset, { ...validRequest(), heldPosition: first.opening }),
    ).toEqual({ status: "skipped", reason: "OPEN_POSITION", candidateSkips: [] });
  });
});
