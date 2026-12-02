import { describe, expect, it } from "vitest";

import { createSyntheticIronCondorEntryOracle } from "../fixtures/iron-condor-entry";
import { resolveDteSession } from "./calendar";
import { findIronCondorEntry, type IronCondorEntryRequest } from "./iron-condor-entry";
import { findIronCondorExit, type OpenedIronCondorEntry } from "./iron-condor-exit";
import type { CanonicalDataset, OptionQuote, OptionSnapshot } from "./market-data";

type PriceMode =
  | "profit"
  | "stop"
  | "neutral"
  | "profit-equality"
  | "profit-next"
  | "stop-equality"
  | "stop-next";

function withExitSnapshot(
  dataset: CanonicalDataset,
  snapshotId: string,
  observedAt: string,
  mode: PriceMode,
  missingContractId?: string,
): CanonicalDataset {
  const snapshot: OptionSnapshot = {
    snapshotId,
    exchange: "NSE",
    underlying: "NIFTY 50",
    observedAt,
    sourceRef: `synthetic/exit/${snapshotId}`,
  };
  const held = new Set([
    "NIFTY-20260120-23500-P",
    "NIFTY-20260120-23600-P",
    "NIFTY-20260120-24400-C",
    "NIFTY-20260120-24500-C",
  ]);
  const quotes: OptionQuote[] = dataset.optionContracts
    .filter(
      (contract) => held.has(contract.contractId) && contract.contractId !== missingContractId,
    )
    .map((contract) => {
      const isLong = contract.strike === "23500.00" || contract.strike === "24500.00";
      const [bid, ask] =
        mode === "profit-equality"
          ? isLong
            ? ["10.00", "10.05"]
            : ["25.30", "25.35"]
          : mode === "profit-next"
            ? isLong
              ? ["10.00", "10.05"]
              : ["25.25", "25.30"]
            : mode === "stop-equality"
              ? isLong
                ? ["10.00", "10.05"]
                : ["56.25", "56.30"]
              : mode === "stop-next"
                ? isLong
                  ? ["10.00", "10.05"]
                  : ["56.30", "56.35"]
                : mode === "profit"
                  ? isLong
                    ? ["5.00", "5.05"]
                    : ["9.95", "10.00"]
                  : mode === "stop"
                    ? isLong
                      ? ["5.00", "5.05"]
                      : ["59.95", "60.00"]
                    : isLong
                      ? ["10.00", "10.05"]
                      : ["29.95", "30.00"];
      return {
        snapshotId,
        contractId: contract.contractId,
        bid,
        ask,
        sourceRef: `synthetic/exit/${snapshotId}/${contract.contractId}`,
      };
    });
  return {
    ...dataset,
    optionSnapshots: [...dataset.optionSnapshots, snapshot],
    optionQuotes: [...dataset.optionQuotes, ...quotes],
  };
}

function openedEntry(dataset: CanonicalDataset, target = "50", stop = "50"): OpenedIronCondorEntry {
  const entrySession = resolveDteSession(dataset, {
    expiryDate: "2026-01-20",
    requestedDte: 14,
    purpose: "entry",
  });
  if (entrySession.status !== "resolved") {
    throw new Error("Synthetic entry session must resolve.");
  }
  const request: IronCondorEntryRequest = {
    entrySession,
    series: "weekly",
    profitTargetPercent: target,
    stopLossPercent: stop,
  };
  const entry = findIronCondorEntry(dataset, request);
  if (entry.status !== "opened") {
    throw new Error("Synthetic entry must open.");
  }
  return entry;
}

function exitSession(dataset: CanonicalDataset) {
  const session = resolveDteSession(dataset, {
    expiryDate: "2026-01-20",
    requestedDte: 4,
    purpose: "exit",
  });
  if (session.status !== "resolved") {
    throw new Error("Synthetic exit session must resolve.");
  }
  return session;
}

describe("Iron Condor exits and receipts", () => {
  it("closes at the first complete profit-target snapshot and reconciles eight fills", () => {
    let dataset = createSyntheticIronCondorEntryOracle();
    dataset = withExitSnapshot(dataset, "profit", "2026-01-07T10:00:00+05:30", "profit");
    dataset = withExitSnapshot(dataset, "later", "2026-01-08T10:00:00+05:30", "stop");

    expect(
      findIronCondorExit(dataset, {
        entry: openedEntry(dataset),
        exitSession: exitSession(dataset),
      }),
    ).toMatchObject({
      status: "closed",
      reasons: ["profit-target"],
      snapshotId: "profit",
      initialGrossCreditPaise: 311_000n,
      exitGrossCashPaise: -51_000n,
      grossPnlPaise: 260_000n,
      fillCount: 8,
      brokeragePaise: 16_000n,
      netPnlPaise: 244_000n,
      cohortHalted: false,
      series: "weekly",
      entryDecision: {
        entrySnapshotId: "entry-20260106-094500",
        atmStrikePaise: 2_400_000n,
        profitTargetPercent: "50",
        stopLossPercent: "50",
      },
      exitSession: { requestedDte: 4, resolvedDate: "2026-01-16" },
    });
  });

  it("closes on the gross stop-loss threshold", () => {
    let dataset = createSyntheticIronCondorEntryOracle();
    dataset = withExitSnapshot(dataset, "stop", "2026-01-07T10:00:00+05:30", "stop");
    expect(
      findIronCondorExit(dataset, {
        entry: openedEntry(dataset),
        exitSession: exitSession(dataset),
      }),
    ).toMatchObject({
      status: "closed",
      reasons: ["stop-loss"],
      snapshotId: "stop",
      grossPnlPaise: -242_500n,
      brokeragePaise: 16_000n,
      netPnlPaise: -258_500n,
    });
  });

  it("records a target tied with scheduled exit but executes one close", () => {
    let dataset = createSyntheticIronCondorEntryOracle();
    dataset = withExitSnapshot(dataset, "tie", "2026-01-16T15:15:00+05:30", "profit");
    expect(
      findIronCondorExit(dataset, {
        entry: openedEntry(dataset),
        exitSession: exitSession(dataset),
      }),
    ).toMatchObject({
      status: "closed",
      reasons: ["profit-target", "scheduled-exit"],
      snapshotId: "tie",
      fillCount: 8,
    });
  });

  it("uses the first complete snapshot at or after 15:15 for the scheduled exit", () => {
    let dataset = createSyntheticIronCondorEntryOracle();
    dataset = withExitSnapshot(dataset, "before", "2026-01-16T15:14:59.999+05:30", "neutral");
    dataset = withExitSnapshot(dataset, "scheduled", "2026-01-16T15:15:00+05:30", "neutral");
    expect(
      findIronCondorExit(dataset, {
        entry: openedEntry(dataset, "1000", "1000"),
        exitSession: exitSession(dataset),
      }),
    ).toMatchObject({
      status: "closed",
      reasons: ["scheduled-exit"],
      snapshotId: "scheduled",
    });
  });

  it("continues after a missing held leg without substituting another contract", () => {
    let dataset = createSyntheticIronCondorEntryOracle();
    dataset = withExitSnapshot(
      dataset,
      "missing",
      "2026-01-07T10:00:00+05:30",
      "profit",
      "NIFTY-20260120-23500-P",
    );
    dataset = withExitSnapshot(dataset, "complete", "2026-01-07T10:05:00+05:30", "profit");
    expect(
      findIronCondorExit(dataset, {
        entry: openedEntry(dataset),
        exitSession: exitSession(dataset),
      }),
    ).toMatchObject({
      status: "closed",
      snapshotId: "complete",
      candidateSkips: [
        {
          snapshotId: "missing",
          reason: "MISSING_HELD_QUOTE",
          contractId: "NIFTY-20260120-23500-P",
        },
      ],
    });
  });

  it("retains the open basket and halts the cohort when scheduled coverage is incomplete", () => {
    let dataset = createSyntheticIronCondorEntryOracle();
    dataset = withExitSnapshot(
      dataset,
      "missing",
      "2026-01-16T15:15:00+05:30",
      "neutral",
      "NIFTY-20260120-24400-C",
    );
    const entry = openedEntry(dataset, "1000", "1000");
    const result = findIronCondorExit(dataset, { entry, exitSession: exitSession(dataset) });
    expect(result).toMatchObject({
      status: "unresolved",
      reason: "NO_COMPLETE_EXIT",
      heldPosition: entry.opening,
      entryDecision: { entrySnapshotId: entry.entrySnapshotId },
      series: "weekly",
      cohortHalted: true,
      candidateSkips: [{ contractId: "NIFTY-20260120-24400-C" }],
    });
  });

  it("rejects an exit-session resolution that was not derived from this dataset", () => {
    const dataset = createSyntheticIronCondorEntryOracle();
    const forged = { ...exitSession(dataset), resolvedDate: "2026-01-15" };
    expect(
      findIronCondorExit(dataset, { entry: openedEntry(dataset), exitSession: forged }),
    ).toMatchObject({
      status: "unresolved",
      reason: "EXIT_SESSION_UNAVAILABLE",
      cohortHalted: true,
    });
  });

  it("rejects a held receipt whose stated opening credit does not reconcile", () => {
    const dataset = createSyntheticIronCondorEntryOracle();
    const entry = { ...openedEntry(dataset), initialGrossCreditPaise: 1n };
    expect(findIronCondorExit(dataset, { entry, exitSession: exitSession(dataset) })).toMatchObject(
      {
        status: "unresolved",
        reason: "INVALID_HELD_POSITION",
        heldPosition: entry.opening,
        cohortHalted: true,
      },
    );
  });

  it("keeps an opened position unresolved when the 4-DTE calendar is unavailable", () => {
    const source = createSyntheticIronCondorEntryOracle();
    const entry = openedEntry(source);
    const dataset = {
      ...source,
      exchangeCalendar: source.exchangeCalendar.filter((day) => day.date !== "2026-01-16"),
    };
    const unavailable = resolveDteSession(dataset, {
      expiryDate: "2026-01-20",
      requestedDte: 4,
      purpose: "exit",
    });
    expect(findIronCondorExit(dataset, { entry, exitSession: unavailable })).toMatchObject({
      status: "unresolved",
      reason: "EXIT_SESSION_UNAVAILABLE",
      exitSession: { status: "unknown-coverage", blockingDate: "2026-01-16" },
      heldPosition: entry.opening,
      cohortHalted: true,
    });
  });

  it("rejects entry timestamps and cost configurations that do not match their fills", () => {
    const dataset = createSyntheticIronCondorEntryOracle();
    const entry = openedEntry(dataset);
    const invalidEntries = [
      { ...entry, entryObservedAt: "2026-01-06T10:00:00+05:30" },
      {
        ...entry,
        opening: {
          ...entry.opening,
          configuration: { ...entry.opening.configuration, brokeragePaise: 1n },
        },
      },
    ];
    for (const invalidEntry of invalidEntries) {
      expect(
        findIronCondorExit(dataset, {
          entry: invalidEntry,
          exitSession: exitSession(dataset),
        }),
      ).toMatchObject({
        status: "unresolved",
        reason: "INVALID_HELD_POSITION",
        candidateSkips: [],
      });
    }
  });

  it("reports malformed thresholds separately from calendar failures", () => {
    const dataset = createSyntheticIronCondorEntryOracle();
    const entry = { ...openedEntry(dataset), profitTargetPercent: "0" };
    expect(findIronCondorExit(dataset, { entry, exitSession: exitSession(dataset) })).toMatchObject(
      {
        status: "unresolved",
        reason: "INVALID_EXIT_SETTINGS",
        exitSession: { status: "resolved" },
      },
    );
  });

  it("triggers at exact target and stop equality", () => {
    let profitData = createSyntheticIronCondorEntryOracle();
    profitData = withExitSnapshot(
      profitData,
      "profit-equal",
      "2026-01-07T10:00:00+05:30",
      "profit-equality",
    );
    expect(
      findIronCondorExit(profitData, {
        entry: openedEntry(profitData),
        exitSession: exitSession(profitData),
      }),
    ).toMatchObject({ status: "closed", reasons: ["profit-target"], grossPnlPaise: 155_500n });

    let stopData = createSyntheticIronCondorEntryOracle();
    stopData = withExitSnapshot(
      stopData,
      "stop-equal",
      "2026-01-07T10:00:00+05:30",
      "stop-equality",
    );
    expect(
      findIronCondorExit(stopData, {
        entry: openedEntry(stopData),
        exitSession: exitSession(stopData),
      }),
    ).toMatchObject({ status: "closed", reasons: ["stop-loss"], grossPnlPaise: -155_500n });
  });

  it("uses unrounded fractional thresholds and charges only the eight receipt fills", () => {
    let profitData = createSyntheticIronCondorEntryOracle();
    profitData = withExitSnapshot(
      profitData,
      "profit-short",
      "2026-01-07T10:00:00+05:30",
      "profit-equality",
    );
    profitData = withExitSnapshot(
      profitData,
      "profit-trigger",
      "2026-01-07T10:05:00+05:30",
      "profit-next",
    );
    expect(
      findIronCondorExit(profitData, {
        entry: openedEntry(profitData, "50.0001", "1000"),
        exitSession: exitSession(profitData),
      }),
    ).toMatchObject({
      status: "closed",
      snapshotId: "profit-trigger",
      grossPnlPaise: 156_000n,
      brokeragePaise: 16_000n,
      fillCount: 8,
    });

    let stopData = createSyntheticIronCondorEntryOracle();
    stopData = withExitSnapshot(
      stopData,
      "stop-short",
      "2026-01-07T10:00:00+05:30",
      "stop-equality",
    );
    stopData = withExitSnapshot(stopData, "stop-trigger", "2026-01-07T10:05:00+05:30", "stop-next");
    expect(
      findIronCondorExit(stopData, {
        entry: openedEntry(stopData, "1000", "50.0001"),
        exitSession: exitSession(stopData),
      }),
    ).toMatchObject({
      status: "closed",
      snapshotId: "stop-trigger",
      grossPnlPaise: -156_000n,
      brokeragePaise: 16_000n,
      fillCount: 8,
    });
  });

  it("uses a rolled date, continues after incomplete 15:15, and excludes market close", () => {
    const source = createSyntheticIronCondorEntryOracle();
    const calendar = source.exchangeCalendar.map((day) =>
      day.date === "2026-01-16"
        ? {
            date: day.date,
            status: "closed" as const,
            reason: "Synthetic holiday",
            sourceRef: day.sourceRef,
          }
        : day,
    );
    let dataset: CanonicalDataset = { ...source, exchangeCalendar: calendar };
    dataset = withExitSnapshot(
      dataset,
      "missing",
      "2026-01-19T15:15:00+05:30",
      "neutral",
      "NIFTY-20260120-24400-C",
    );
    dataset = withExitSnapshot(dataset, "rolled", "2026-01-19T15:20:00+05:30", "neutral");
    expect(
      findIronCondorExit(dataset, {
        entry: openedEntry(dataset, "1000", "1000"),
        exitSession: exitSession(dataset),
      }),
    ).toMatchObject({
      status: "closed",
      snapshotId: "rolled",
      reasons: ["scheduled-exit"],
      exitSession: { targetDate: "2026-01-16", resolvedDate: "2026-01-19", rolled: true },
    });

    let closeOnly: CanonicalDataset = { ...source, exchangeCalendar: calendar };
    closeOnly = withExitSnapshot(closeOnly, "at-close", "2026-01-19T15:30:00+05:30", "neutral");
    expect(
      findIronCondorExit(closeOnly, {
        entry: openedEntry(closeOnly, "1000", "1000"),
        exitSession: exitSession(closeOnly),
      }),
    ).toMatchObject({ status: "unresolved", reason: "NO_COMPLETE_EXIT" });
  });

  it("honors an earlier price exit even when the later scheduled session is unavailable", () => {
    let dataset = createSyntheticIronCondorEntryOracle();
    dataset = withExitSnapshot(dataset, "early-profit", "2026-01-07T10:00:00+05:30", "profit");
    dataset = {
      ...dataset,
      exchangeCalendar: dataset.exchangeCalendar.filter((day) => day.date !== "2026-01-16"),
    };
    const unavailable = resolveDteSession(dataset, {
      expiryDate: "2026-01-20",
      requestedDte: 4,
      purpose: "exit",
    });
    expect(
      findIronCondorExit(dataset, {
        entry: openedEntry(dataset),
        exitSession: unavailable,
      }),
    ).toMatchObject({
      status: "closed",
      snapshotId: "early-profit",
      reasons: ["profit-target"],
      exitSession: { status: "unknown-coverage", blockingDate: "2026-01-16" },
    });
  });

  it("rejects a shifted entry receipt and selected-leg identities that disagree with metadata", () => {
    const dataset = createSyntheticIronCondorEntryOracle();
    const entry = openedEntry(dataset);
    const shiftedAt = "2026-01-06T09:30:00+05:30";
    const shifted = {
      ...entry,
      entryObservedAt: shiftedAt,
      opening: {
        ...entry.opening,
        fills: entry.opening.fills.map((fill) => ({ ...fill, observedAt: shiftedAt })),
      },
    };
    const swapped = {
      ...entry,
      selectedLegs: entry.selectedLegs.map((leg) =>
        leg.role === "long-put"
          ? { ...leg, role: "long-call" as const }
          : leg.role === "long-call"
            ? { ...leg, role: "long-put" as const }
            : leg,
      ),
    };
    for (const invalidEntry of [shifted, swapped]) {
      expect(
        findIronCondorExit(dataset, {
          entry: invalidEntry,
          exitSession: exitSession(dataset),
        }),
      ).toMatchObject({ status: "unresolved", reason: "INVALID_HELD_POSITION" });
    }
  });

  it("reports the dataset resolution instead of a stale supplied session", () => {
    const source = createSyntheticIronCondorEntryOracle();
    const entry = openedEntry(source);
    const stale = exitSession(source);
    const dataset = {
      ...source,
      exchangeCalendar: source.exchangeCalendar.filter((day) => day.date !== "2026-01-16"),
    };
    expect(findIronCondorExit(dataset, { entry, exitSession: stale })).toMatchObject({
      status: "unresolved",
      reason: "EXIT_SESSION_UNAVAILABLE",
      exitSession: { status: "unknown-coverage", blockingDate: "2026-01-16" },
    });
  });

  it("reconciles opening quotes, the 14-DTE session, and exactly four selected legs", () => {
    const source = createSyntheticIronCondorEntryOracle();
    const entry = openedEntry(source);
    const missingOpeningQuote = {
      ...source,
      optionQuotes: source.optionQuotes.filter(
        (quote) => quote.contractId !== entry.opening.fills[0]?.instrumentId,
      ),
    };
    expect(
      findIronCondorExit(missingOpeningQuote, {
        entry,
        exitSession: exitSession(missingOpeningQuote),
      }),
    ).toMatchObject({ status: "unresolved", reason: "INVALID_HELD_POSITION" });

    const invalidEntries = [
      {
        ...entry,
        entrySession: {
          ...entry.entrySession,
          requestedDte: 4,
          targetDate: "2026-01-16",
        },
      },
      {
        ...entry,
        selectedLegs: [
          ...entry.selectedLegs,
          entry.selectedLegs[0] as NonNullable<(typeof entry.selectedLegs)[0]>,
        ],
      },
    ];
    for (const invalidEntry of invalidEntries) {
      expect(
        findIronCondorExit(source, {
          entry: invalidEntry,
          exitSession: exitSession(source),
        }),
      ).toMatchObject({ status: "unresolved", reason: "INVALID_HELD_POSITION" });
    }
  });

  it("keeps the primary validation error while attaching fresh calendar evidence", () => {
    const source = createSyntheticIronCondorEntryOracle();
    const entry = { ...openedEntry(source), profitTargetPercent: "0" };
    const stale = exitSession(source);
    const dataset = {
      ...source,
      exchangeCalendar: source.exchangeCalendar.filter((day) => day.date !== "2026-01-16"),
    };
    expect(findIronCondorExit(dataset, { entry, exitSession: stale })).toMatchObject({
      status: "unresolved",
      reason: "INVALID_EXIT_SETTINGS",
      exitSession: { status: "unknown-coverage", blockingDate: "2026-01-16" },
    });
  });

  it("reconstructs ATM and schedule from canonical data and rejects runtime threshold types", () => {
    const source = createSyntheticIronCondorEntryOracle();
    const entry = openedEntry(source);
    const openingSnapshot = source.optionSnapshots[0] as OptionSnapshot;
    const changedSpot = {
      ...source,
      optionSnapshots: [{ ...openingSnapshot, underlyingSpot: "24100.00" }],
    };
    expect(
      findIronCondorExit(changedSpot, { entry, exitSession: exitSession(changedSpot) }),
    ).toMatchObject({ status: "unresolved", reason: "INVALID_HELD_POSITION" });

    const malformedEntrySession = {
      ...entry,
      entrySession: { ...entry.entrySession, expiryDate: "bad" },
    };
    const forgedExit = { ...exitSession(source), resolvedDate: "2026-01-14" };
    expect(
      findIronCondorExit(source, {
        entry: malformedEntrySession,
        exitSession: forgedExit,
      }),
    ).toMatchObject({
      status: "unresolved",
      reason: "INVALID_HELD_POSITION",
      exitSession: { expiryDate: "2026-01-20", resolvedDate: "2026-01-16" },
    });

    const numericThreshold = { ...entry, profitTargetPercent: 25 as never };
    expect(
      findIronCondorExit(source, {
        entry: numericThreshold,
        exitSession: exitSession(source),
      }),
    ).toMatchObject({ status: "unresolved", reason: "INVALID_EXIT_SETTINGS" });
  });

  it("infers an error-session expiry only from exactly four known held fills", () => {
    const source = createSyntheticIronCondorEntryOracle();
    const entry = openedEntry(source);
    const unknownContractFills = entry.opening.fills.map((fill, index) =>
      index === 0 ? { ...fill, instrumentId: "UNKNOWN-HELD-CONTRACT" } : fill,
    );
    const sparseFills = [...entry.opening.fills];
    delete sparseFills[0];
    const extraUnknownFill = {
      ...(entry.opening.fills[0] as NonNullable<(typeof entry.opening.fills)[0]>),
      instrumentId: "EXTRA-UNKNOWN-HELD-CONTRACT",
    };
    const extraFills = [...entry.opening.fills, extraUnknownFill];

    for (const fills of [unknownContractFills, sparseFills, extraFills]) {
      expect(
        findIronCondorExit(source, {
          entry: { ...entry, opening: { ...entry.opening, fills } },
          exitSession: exitSession(source),
        }),
      ).toMatchObject({
        status: "unresolved",
        reason: "INVALID_HELD_POSITION",
        exitSession: null,
      });
    }
  });
});
