import { describe, expect, it } from "vitest";
import { runEquityEmaBacktest } from "../domain";
import { createSyntheticDemo } from "../fixtures/demo";
import { createSyntheticEmaOracle } from "../fixtures/equity-ema";
import { CANONICAL_JSON_IMPORT_V1, createCoverageReport, importCanonicalJson } from "../import";
import {
  type IronCondorWorkerResult,
  processWorkerRequest,
  WORKER_PROTOCOL_VERSION,
  type WorkerResponse,
} from "../worker/protocol";
import { createRunRecord, validateRunRecord } from "./run-record";
import { successfulRun } from "./test-support";

describe("versioned run records", () => {
  it("retains the inputs, assumptions, events, fills, fees, summary, and completion state", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    const record = createRunRecord({
      runId: "run-condor-001",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: {
        expiryDate: "2026-01-20",
        series: "weekly",
        profitTargetPercent: "50",
        stopLossPercent: "100",
      },
      strategy: "iron-condor",
      result,
    });

    expect(record.recordVersion).toBe(1);
    expect(record.dataset).toMatchObject({
      datasetId: dataset.datasetId,
      contentDigest: dataset.contentDigest,
      provenance: dataset.provenance,
      coverage: dataset.coverage,
    });
    expect(record.strategy.version).toBe("iron-condor-14dte-4dte-v1");
    expect(record.completionState).toBe("completed");
    expect(record.events.length).toBeGreaterThan(0);
    expect(record.fills).toHaveLength(8);
    expect(record.fees.brokeragePaise).toBe(16_000n);
    expect(record.summary).toMatchObject({ fillCount: 8, netPnlPaise: expect.any(BigInt) });
  });

  it("rejects a result from a different dataset", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    expect(() =>
      createRunRecord({
        runId: "mismatch",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset: { ...dataset, datasetId: "other" },
        coverage: createCoverageReport(dataset, []),
        configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
        strategy: "equity-ema",
        result,
      }),
    ).toThrowError("dataset identity");
  });

  it("accounts for every modeled equity fill fee", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    const record = createRunRecord({
      runId: "run-equity-001",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
      strategy: "equity-ema",
      result,
    });
    expect(record.fees.brokeragePaise).toBe(
      record.fills.reduce((total, fill) => total + fill.brokeragePaise, 0n),
    );
    expect(record.fills).toHaveLength(2);
    expect(record.fees.brokeragePaise).toBe(4_000n);
  });

  it("retains the entry fee and open-position receipt", () => {
    const dataset = createSyntheticEmaOracle({
      closes: [...Array.from({ length: 50 }, () => 100), 105.95, 94.85, 101],
    });
    const result = runEquityEmaBacktest(dataset, {
      symbol: "SYNTH",
      interval: "1d",
      allocationPaise: 1_000_000n,
    });
    const record = createRunRecord({
      runId: "open-equity",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
      strategy: "equity-ema",
      result,
    });
    expect(record.fills).toHaveLength(1);
    expect(record.fees.brokeragePaise).toBe(2_000n);
    expect(record.receipt.result).toMatchObject({ openPosition: { quantity: 99 } });
  });

  it("requires a canonical UTC save timestamp", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    expect(() =>
      createRunRecord({
        runId: "ambiguous-time",
        savedAt: "2026-12-03 10:00:00",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
        strategy: "equity-ema",
        result,
      }),
    ).toThrowError("save time");
  });

  it("rejects settings that contradict the engine receipt", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    expect(() =>
      createRunRecord({
        runId: "wrong-cohort",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: {
          expiryDate: "2026-01-20",
          series: "monthly",
          profitTargetPercent: "50",
          stopLossPercent: "100",
        },
        strategy: "iron-condor",
        result,
      }),
    ).toThrowError("configuration");
  });

  it("rejects internally inconsistent fills, summaries, receipts, and coverage", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    const record = createRunRecord({
      runId: "tamper-target",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: {
        expiryDate: "2026-01-20",
        series: "weekly",
        profitTargetPercent: "50",
        stopLossPercent: "100",
      },
      strategy: "iron-condor",
      result,
    });
    expect(() =>
      validateRunRecord({ ...record, summary: { ...record.summary, netPnlPaise: 1n } }),
    ).toThrowError("reconcile");
    expect(() =>
      validateRunRecord({
        ...record,
        fills: [{ ...record.fills[0], quantity: 99 }, ...record.fills.slice(1)],
      }),
    ).toThrowError("fill");
    expect(() => validateRunRecord({ ...record, receipt: null })).toThrowError("receipt");
    expect(() =>
      validateRunRecord({
        ...record,
        dataset: { ...record.dataset, report: { datasetId: record.dataset.datasetId } },
      }),
    ).toThrowError("coverage");
  });

  it("rejects undeclared raw data and nonportable audit values", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    const record = createRunRecord({
      runId: "privacy-target",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
      strategy: "equity-ema",
      result,
    });
    expect(() =>
      validateRunRecord({
        ...record,
        dataset: { ...record.dataset, equityBars: dataset.equityBars },
      }),
    ).toThrowError("undeclared");
    expect(() =>
      validateRunRecord({
        ...record,
        receipt: { configuration: record.strategy.configuration, result: new Map() },
      }),
    ).toThrowError("plain");
    expect(() =>
      validateRunRecord({
        ...record,
        receipt: { configuration: record.strategy.configuration, result: { $bigint: "42" } },
      }),
    ).toThrowError("reserved");
  });

  it("projects declared settings and rejects undeclared receipt data", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    const configuration = {
      symbol: "SYNTH",
      interval: "1d",
      allocationPaise: 1_000_000n,
      equityBars: dataset.equityBars,
    } as const;
    const record = createRunRecord({
      runId: "project-settings",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration,
      strategy: "equity-ema",
      result,
    });
    expect(record.strategy.configuration).not.toHaveProperty("equityBars");
    expect(record.receipt.configuration).not.toHaveProperty("equityBars");
    const resultWithRaw = { ...result, equityBars: dataset.equityBars };
    expect(() =>
      createRunRecord({
        runId: "reject-result-extra",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration,
        strategy: "equity-ema",
        result: resultWithRaw,
      }),
    ).toThrowError("undeclared");
  });

  it("requires every equity fill to belong to exactly one trade or the open position", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    const record = createRunRecord({
      runId: "equity-fill-ownership",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
      strategy: "equity-ema",
      result,
    });
    if (result.status !== "completed" || !result.completedTrades[0])
      throw new Error("oracle failed");
    const trade = result.completedTrades[0];
    expect(() =>
      validateRunRecord({
        ...record,
        summary: {
          ...record.summary,
          grossPnlPaise: trade.grossPnlPaise * 2n,
          netPnlPaise: trade.netPnlPaise * 2n,
        },
        receipt: {
          ...record.receipt,
          result: {
            ...result,
            completedTrades: [trade, trade],
            realizedGrossPnlPaise: trade.grossPnlPaise * 2n,
            realizedBrokeragePaise: trade.brokeragePaise * 2n,
            realizedNetPnlPaise: trade.netPnlPaise * 2n,
          },
        },
      }),
    ).toThrowError("ledger");
  });

  it("requires a closed Condor receipt to retain both atomic four-leg baskets", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    const record = createRunRecord({
      runId: "condor-basket-ownership",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: result.settings,
      strategy: "iron-condor",
      result,
    });
    if (result.entry.status !== "opened" || result.exit?.status !== "closed")
      throw new Error("oracle failed");
    const entry = { ...result.entry, opening: { ...result.entry.opening, fills: [] } };
    const exit = { ...result.exit, entryDecision: entry };
    expect(() =>
      validateRunRecord({
        ...record,
        events: [result.sessions, entry, exit],
        receipt: { ...record.receipt, result: { ...result, entry, exit } },
      }),
    ).toThrowError("reconcile");
  });

  it("derives coverage counts and validates dates and diagnostics", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    const coverage = createCoverageReport(dataset, []);
    expect(() =>
      createRunRecord({
        runId: "stale-coverage",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: { ...coverage, counts: { ...coverage.counts, equityBars: 0 } },
        configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
        strategy: "equity-ema",
        result,
      }),
    ).toThrowError("derived");
    const record = createRunRecord({
      runId: "bad-diagnostic",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage,
      configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
      strategy: "equity-ema",
      result,
    });
    expect(() =>
      validateRunRecord({
        ...record,
        dataset: {
          ...record.dataset,
          coverage: { from: "not-a-date", through: "also-not-a-date" },
          report: {
            ...record.dataset.report,
            coverage: { from: "not-a-date", through: "also-not-a-date" },
            diagnostics: [null],
          },
        },
      }),
    ).toThrowError("coverage");
  });

  it("preserves a defined unresolved Condor receipt with an unknown held series", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    if (result.entry.status !== "opened") throw new Error("oracle failed");
    const unresolved = {
      ...result,
      exit: {
        status: "unresolved" as const,
        reason: "INVALID_HELD_POSITION" as const,
        exitSession: result.sessions.exit,
        heldPosition: result.entry.opening,
        entryDecision: result.entry,
        series: null,
        candidateSkips: [],
        cohortHalted: true as const,
      },
    };
    const record = createRunRecord({
      runId: "unresolved-series",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: result.settings,
      strategy: "iron-condor",
      result: unresolved,
    });
    expect(record.completionState).toBe("unresolved");
    expect(validateRunRecord(record)).toEqual(record);
  });

  it("rejects undeclared nested market data and fills without matching signals", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    if (result.status !== "completed" || !result.indicators[0]) throw new Error("oracle failed");
    const withRawIndicator = {
      ...result,
      indicators: [
        { ...result.indicators[0], equityBars: dataset.equityBars },
        ...result.indicators.slice(1),
      ],
    };
    expect(() =>
      createRunRecord({
        runId: "nested-raw",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
        strategy: "equity-ema",
        result: withRawIndicator,
      }),
    ).toThrowError("undeclared");

    const record = createRunRecord({
      runId: "missing-signals",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
      strategy: "equity-ema",
      result,
    });
    expect(() =>
      validateRunRecord({
        ...record,
        events: [],
        receipt: { ...record.receipt, result: { ...result, signals: [] } },
      }),
    ).toThrowError("signals");
  });

  it("rejects reversed equity trade chronology and impossible coverage counts", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    if (result.status !== "completed" || !result.completedTrades[0])
      throw new Error("oracle failed");
    const record = createRunRecord({
      runId: "equity-ordering",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
      strategy: "equity-ema",
      result,
    });
    const trade = result.completedTrades[0];
    expect(() =>
      validateRunRecord({
        ...record,
        receipt: {
          ...record.receipt,
          result: {
            ...result,
            completedTrades: [{ ...trade, entry: trade.exit, exit: trade.entry }],
          },
        },
      }),
    ).toThrowError("trade ledger");
    expect(() =>
      validateRunRecord({
        ...record,
        dataset: {
          ...record.dataset,
          report: {
            ...record.dataset.report,
            counts: {
              ...record.dataset.report.counts,
              calendarDays: record.dataset.report.counts.calendarDays + 1,
            },
          },
        },
      }),
    ).toThrowError("coverage");
  });

  it("reconciles each Condor basket, session, credit, and modeled cost assumption", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    if (result.entry.status !== "opened" || result.exit?.status !== "closed")
      throw new Error("oracle failed");
    const record = createRunRecord({
      runId: "condor-integrity",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: result.settings,
      strategy: "iron-condor",
      result,
    });
    const duplicate = {
      ...result.exit.exitExecution.fills[3],
      instrumentId: result.exit.exitExecution.fills[2]?.instrumentId,
    };
    const duplicateExitFills = [...result.exit.exitExecution.fills.slice(0, 3), duplicate];
    const duplicateExit = {
      ...result.exit,
      fills: [...result.entry.opening.fills, ...duplicateExitFills],
      exitExecution: { ...result.exit.exitExecution, fills: duplicateExitFills },
    };
    expect(() =>
      validateRunRecord({
        ...record,
        fills: duplicateExit.fills,
        events: [result.sessions, result.entry, duplicateExit],
        receipt: { ...record.receipt, result: { ...result, exit: duplicateExit } },
      }),
    ).toThrowError();
    expect(() =>
      validateRunRecord({
        ...record,
        events: [result.sessions, result.entry, { ...result.exit, initialGrossCreditPaise: 1n }],
        receipt: {
          ...record.receipt,
          result: { ...result, exit: { ...result.exit, initialGrossCreditPaise: 1n } },
        },
      }),
    ).toThrowError("P&L");
    const wrongCostExit = {
      ...result.exit,
      exitExecution: {
        ...result.exit.exitExecution,
        configuration: { ...result.exit.exitExecution.configuration, brokeragePaise: 1n },
      },
    };
    expect(() =>
      validateRunRecord({
        ...record,
        events: [result.sessions, result.entry, wrongCostExit],
        receipt: { ...record.receipt, result: { ...result, exit: wrongCostExit } },
      }),
    ).toThrowError("incomplete");
    expect(() =>
      validateRunRecord({
        ...record,
        events: [{ entry: result.sessions.entry }, result.entry, result.exit],
        receipt: {
          ...record.receipt,
          result: { ...result, sessions: { entry: result.sessions.entry } },
        },
      }),
    ).toThrowError("sessions");
  });

  it("stores blocked blank Condor thresholds but rejects invalid opened thresholds", () => {
    const dataset = createSyntheticDemo("iron-condor-lifecycle-v1");
    const messages: WorkerResponse[] = [];
    processWorkerRequest(
      {
        protocolVersion: WORKER_PROTOCOL_VERSION,
        requestId: "blank-settings",
        kind: "run-iron-condor",
        payload: {
          dataset,
          settings: {
            expiryDate: "2026-01-20",
            series: "weekly",
            profitTargetPercent: "",
            stopLossPercent: "",
          },
        },
      },
      (message) => messages.push(message),
    );
    const response = messages.at(-1);
    if (response?.type !== "success" || response.kind !== "run-iron-condor")
      throw new Error("worker oracle failed");
    expect(
      createRunRecord({
        runId: "blocked-blank-settings",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: response.result.settings,
        strategy: "iron-condor",
        result: response.result,
      }).completionState,
    ).toBe("blocked");

    const oracle = successfulRun("run-iron-condor");
    if (oracle.result.entry.status !== "opened") throw new Error("oracle failed");
    const invalidResult: IronCondorWorkerResult = {
      ...oracle.result,
      settings: { ...oracle.result.settings, profitTargetPercent: "invalid" },
      entry: { ...oracle.result.entry, profitTargetPercent: "invalid" },
      exit:
        oracle.result.exit === null
          ? null
          : {
              ...oracle.result.exit,
              entryDecision: { ...oracle.result.entry, profitTargetPercent: "invalid" },
            },
    };
    expect(() =>
      createRunRecord({
        runId: "invalid-opened-settings",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset: oracle.dataset,
        coverage: createCoverageReport(oracle.dataset, []),
        configuration: invalidResult.settings,
        strategy: "iron-condor",
        result: invalidResult,
      }),
    ).toThrowError("entry receipt");
  });

  it("requires explicit unresolved and closed Condor lifecycle evidence", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    if (result.entry.status !== "opened" || result.exit?.status !== "closed")
      throw new Error("oracle failed");
    const noReasons = { ...result.exit, reasons: [] };
    expect(() =>
      createRunRecord({
        runId: "closed-without-reason",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: result.settings,
        strategy: "iron-condor",
        result: { ...result, exit: noReasons },
      }),
    ).toThrowError("incomplete");
    const unresolved = {
      ...result,
      exit: {
        status: "unresolved" as const,
        reason: "" as "NO_COMPLETE_EXIT",
        exitSession: result.sessions.exit,
        heldPosition: result.entry.opening,
        entryDecision: result.entry,
        series: result.settings.series,
        candidateSkips: [],
        cohortHalted: false as true,
      },
    };
    expect(() =>
      createRunRecord({
        runId: "invalid-unresolved",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: result.settings,
        strategy: "iron-condor",
        result: unresolved,
      }),
    ).toThrowError("Open Iron Condor");
  });

  it("accepts equivalent canonical timestamps in genuine equity fill receipts", () => {
    const source = createSyntheticDemo("equity-ema-v1");
    const original = runEquityEmaBacktest(source, {
      symbol: "SYNTH",
      interval: "1d",
      allocationPaise: 102_000n,
    });
    if (original.status !== "completed" || !original.fills[0]) throw new Error("oracle failed");
    const fillEpoch = Date.parse(original.fills[0].observedAt);
    const dataset = {
      ...source,
      exchangeCalendar: source.exchangeCalendar.map((day) =>
        day.status === "open" && Date.parse(day.sessionOpen) === fillEpoch
          ? { ...day, sessionOpen: day.sessionOpen.replace(".000+05:30", "+05:30") }
          : day,
      ),
    };
    const result = runEquityEmaBacktest(dataset, {
      symbol: "SYNTH",
      interval: "1d",
      allocationPaise: 102_000n,
    });
    expect(
      createRunRecord({
        runId: "equivalent-fill-time",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 102_000n },
        strategy: "equity-ema",
        result,
      }).completionState,
    ).toBe("completed");
  });

  it("accepts importer diagnostics after canonical sorting changes their source index", () => {
    const source = createSyntheticDemo("equity-ema-v1");
    const imported = importCanonicalJson({
      format: CANONICAL_JSON_IMPORT_V1,
      text: JSON.stringify({
        ...source,
        equityBars: source.equityBars.filter((_, index) => index !== 51).reverse(),
      }),
    });
    if (!imported.ok) throw new Error("import oracle failed");
    expect(imported.report.diagnostics).not.toHaveLength(0);
    const result = runEquityEmaBacktest(imported.dataset, {
      symbol: "SYNTH",
      interval: "1d",
      allocationPaise: 102_000n,
    });
    expect(
      createRunRecord({
        runId: "normalized-diagnostics",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset: imported.dataset,
        coverage: imported.report,
        configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 102_000n },
        strategy: "equity-ema",
        result,
      }).completionState,
    ).toBe("completed");
  });

  it("rejects structurally empty equity signals even when event copies agree", () => {
    const { dataset, result } = successfulRun("run-equity-ema");
    if (result.status !== "completed") throw new Error("oracle failed");
    const record = createRunRecord({
      runId: "empty-signal",
      savedAt: "2026-12-03T10:00:00.000Z",
      engineVersion: "0.1.0",
      dataset,
      coverage: createCoverageReport(dataset, []),
      configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
      strategy: "equity-ema",
      result,
    });
    expect(() =>
      validateRunRecord({
        ...record,
        events: [...record.events, {}],
        receipt: { ...record.receipt, result: { ...result, signals: [...result.signals, {}] } },
      }),
    ).toThrowError("signal receipt");
  });

  it("rejects non-atomic Condor baskets and selected legs unrelated to fills", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    if (result.entry.status !== "opened" || result.exit?.status !== "closed")
      throw new Error("oracle failed");
    const firstOpeningFill = result.entry.opening.fills[0];
    if (!firstOpeningFill) throw new Error("oracle failed");
    const shiftedFill = {
      ...firstOpeningFill,
      observedAt: "2026-01-06T10:00:00+05:30",
    };
    const shiftedOpening = {
      ...result.entry.opening,
      fills: [shiftedFill, ...result.entry.opening.fills.slice(1)],
    };
    const shiftedEntry = { ...result.entry, opening: shiftedOpening };
    const shiftedExit = {
      ...result.exit,
      entryDecision: shiftedEntry,
      fills: [...shiftedOpening.fills, ...result.exit.exitExecution.fills],
    };
    expect(() =>
      createRunRecord({
        runId: "non-atomic-basket",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: result.settings,
        strategy: "iron-condor",
        result: {
          ...result,
          entry: shiftedEntry,
          exit: shiftedExit,
        } as unknown as IronCondorWorkerResult,
      }),
    ).toThrowError("entry receipt");

    const selectedLegs = result.entry.selectedLegs.map((leg, index) =>
      index === 0 ? { ...leg, contractId: "UNRELATED-CONTRACT" } : leg,
    );
    const unrelatedEntry = { ...result.entry, selectedLegs };
    expect(() =>
      createRunRecord({
        runId: "unrelated-leg",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: result.settings,
        strategy: "iron-condor",
        result: {
          ...result,
          entry: unrelatedEntry,
          exit: { ...result.exit, entryDecision: unrelatedEntry },
        } as unknown as IronCondorWorkerResult,
      }),
    ).toThrowError("reverse");
  });

  it("rejects impossible Condor schedules, attribution, and no-trade evidence", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    if (result.entry.status !== "opened" || result.exit?.status !== "closed")
      throw new Error("oracle failed");
    const invalidSessions = {
      ...result.sessions,
      exit: { ...result.sessions.exit, requestedDte: 14 },
    };
    expect(() =>
      createRunRecord({
        runId: "invalid-session",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: result.settings,
        strategy: "iron-condor",
        result: {
          ...result,
          sessions: invalidSessions,
          exit: { ...result.exit, exitSession: invalidSessions.exit },
        } as unknown as IronCondorWorkerResult,
      }),
    ).toThrowError("sessions");
    expect(() =>
      createRunRecord({
        runId: "missing-series",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: result.settings,
        strategy: "iron-condor",
        result: {
          ...result,
          exit: { ...result.exit, series: null },
        } as unknown as IronCondorWorkerResult,
      }),
    ).toThrowError("series");

    const blocked = {
      ...result,
      entry: { status: "blocked" as const, issues: [], candidateSkips: [] as const },
      exit: null,
    };
    expect(() =>
      createRunRecord({
        runId: "blocked-without-evidence",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: result.settings,
        strategy: "iron-condor",
        result: blocked,
      }),
    ).toThrowError("issues");
  });

  it("reconciles opening credit for unresolved Condor receipts", () => {
    const { dataset, result } = successfulRun("run-iron-condor");
    if (result.entry.status !== "opened") throw new Error("oracle failed");
    const entry = { ...result.entry, initialGrossCreditPaise: 1n };
    const unresolved = {
      ...result,
      entry,
      exit: {
        status: "unresolved" as const,
        reason: "NO_COMPLETE_EXIT" as const,
        exitSession: result.sessions.exit,
        heldPosition: entry.opening,
        entryDecision: entry,
        series: result.settings.series,
        candidateSkips: [],
        cohortHalted: true as const,
      },
    };
    expect(() =>
      createRunRecord({
        runId: "unresolved-wrong-credit",
        savedAt: "2026-12-03T10:00:00.000Z",
        engineVersion: "0.1.0",
        dataset,
        coverage: createCoverageReport(dataset, []),
        configuration: result.settings,
        strategy: "iron-condor",
        result: unresolved,
      }),
    ).toThrowError("Open Iron Condor");
  });
});
