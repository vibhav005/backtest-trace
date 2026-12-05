import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { createSyntheticDemo } from "../fixtures";
import { processWorkerRequest, WORKER_PROTOCOL_VERSION, type WorkerResponse } from "../worker";
import { App, CondorResult, EquityResult } from "./App";
import {
  condorSetupIssues,
  equityCoverageCount,
  equitySetupIssues,
  formatPaise,
  hasEquityCoverage,
  hasOptionCoverage,
  initialInvestigationState,
  investigationReducer,
  selectedExpiryIssue,
  shouldAcceptResponse,
} from "./investigation";

function replay(input: unknown): WorkerResponse {
  const messages: WorkerResponse[] = [];
  processWorkerRequest(input, (message) => messages.push(message));
  const response = messages.at(-1);
  if (!response) throw new Error("Expected a worker response.");
  return response;
}

describe("investigation desk contract", () => {
  it("requires explicit positive Condor thresholds and a valid expiry", () => {
    expect(
      condorSetupIssues({
        expiryDate: "",
        profitTargetPercent: "0",
        series: "weekly",
        stopLossPercent: "-1",
      }),
    ).toEqual({
      expiryDate: "Choose an expiry date.",
      profitTargetPercent: "Enter a positive target percentage.",
      stopLossPercent: "Enter a positive stop percentage.",
    });
    expect(
      condorSetupIssues({
        expiryDate: "2026-01-20",
        profitTargetPercent: "50",
        series: "monthly",
        stopLossPercent: "100",
      }),
    ).toEqual({});
  });

  it("requires a supported equity interval and positive rupee allocation", () => {
    expect(equitySetupIssues({ allocationRupees: "0", interval: "2h", symbol: "" })).toEqual({
      allocationRupees: "Enter a positive rupee allocation.",
      interval: "Choose a supported execution interval.",
      symbol: "Enter an equity symbol.",
    });
    expect(
      equitySetupIssues({ allocationRupees: "100000", interval: "1d", symbol: "SYNTH" }),
    ).toEqual({});
    expect(
      equitySetupIssues({ allocationRupees: "1.001", interval: "1d", symbol: "SYNTH" }),
    ).toEqual({ allocationRupees: "Use no more than two decimal places." });
  });

  it("distinguishes selected-stream coverage and rejects stale worker responses", () => {
    const equity = createSyntheticDemo("equity-ema-v1");
    const condor = createSyntheticDemo("iron-condor-lifecycle-v1");

    expect(hasEquityCoverage(equity, "SYNTH", "1d")).toBe(true);
    expect(equityCoverageCount(equity, "SYNTH", "1d")).toBe(54);
    expect(
      hasEquityCoverage({ ...equity, equityBars: equity.equityBars.slice(0, 50) }, "SYNTH", "1d"),
    ).toBe(false);
    expect(hasEquityCoverage(equity, "SYNTH", "5m")).toBe(false);
    expect(hasOptionCoverage(condor, "weekly", "2026-01-20")).toBe(true);
    expect(
      hasOptionCoverage(
        { ...condor, optionQuotes: condor.optionQuotes.slice(0, 1) },
        "weekly",
        "2026-01-20",
      ),
    ).toBe(false);
    expect(hasOptionCoverage(condor, "monthly", "2026-01-20")).toBe(false);

    const entrySnapshotId = condor.optionSnapshots[0]?.snapshotId;
    expect(entrySnapshotId).toBeDefined();
    expect(
      hasOptionCoverage(
        {
          ...condor,
          optionQuotes: condor.optionQuotes.filter((quote) => quote.snapshotId !== entrySnapshotId),
        },
        "weekly",
        "2026-01-20",
      ),
    ).toBe(false);
    expect(shouldAcceptResponse("current", "current")).toBe(true);
    expect(shouldAcceptResponse("current", "late")).toBe(false);
  });

  it("separates a confirmed closed expiry from unknown calendar coverage", () => {
    const condor = createSyntheticDemo("iron-condor-lifecycle-v1");
    expect(selectedExpiryIssue(condor, "2026-01-10")).toBe(
      "The selected expiry is confirmed closed by this dataset.",
    );
    expect(selectedExpiryIssue(condor, "2027-01-10")).toBeUndefined();
  });

  it("formats exact paise without converting through floating point", () => {
    expect(formatPaise(123_201n)).toBe("₹1,232.01");
    expect(formatPaise(-119_806_799n)).toBe("−₹1,198,067.99");
  });

  it("exposes a keyboard-native, labelled investigation journey", () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain("Skip to investigation desk");
    expect(html).toContain("How Backtest Trace works");
    expect(html).toContain("A backtest is a replay, not a prediction");
    expect(html).toContain("Take a guided tour");
    expect(html).toContain('aria-labelledby="tour-title"');
    expect(html).toContain("Step 1 of 5");
    expect(html).toContain("Why this matters");
    expect(html).toContain("How to read this section");
    expect(html).toContain("Data quality");
    expect(html).toContain("Weekly options");
    expect(html).toContain("Monthly options");
    expect(html).toContain("Equity EMA");
    expect(html).toContain("Run replay");
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Not investment advice");
    expect(html).toContain("Load synthetic demo");
    expect(html).toContain("Saved receipts");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Run replay<\/button>/);
  });

  it("keeps progress, failure, and cancellation as explicit non-result states", () => {
    const validating = investigationReducer(initialInvestigationState, {
      type: "worker-progress",
      phase: "validating",
    });
    const failed = investigationReducer(validating, {
      type: "worker-failure",
      message: "Replay requires a valid canonical schema v1 dataset.",
    });
    const cancelled = investigationReducer(validating, { type: "cancelled" });

    expect(validating.run).toEqual({ status: "running", phase: "validating" });
    expect(failed.run).toEqual({
      status: "failed",
      message: "Replay requires a valid canonical schema v1 dataset.",
    });
    expect(cancelled.run).toEqual({ status: "cancelled" });
  });

  it("renders a Condor decision timeline, reconciliation, and fill ledger", () => {
    const response = replay({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "ui-condor",
      kind: "run-iron-condor",
      payload: {
        dataset: createSyntheticDemo("iron-condor-lifecycle-v1"),
        settings: {
          expiryDate: "2026-01-20",
          series: "weekly",
          profitTargetPercent: "50",
          stopLossPercent: "100",
        },
      },
    });
    if (response.type !== "success" || response.kind !== "run-iron-condor") {
      throw new Error("Expected a successful Condor replay.");
    }

    const html = renderToStaticMarkup(<CondorResult result={response.result} />);

    expect(html).toContain("Weekly Iron Condor");
    expect(html).toContain("Decision timeline");
    expect(html).toContain("Four-leg basket opened");
    expect(html).toContain("scheduled-exit");
    expect(html).toContain("Modeled fill ledger");
    expect(html).toContain("Brokerage");
    expect(html).toContain("Source quote");
    expect(html).toContain("Submitted target");
  });

  it("renders bigint-bearing missing-leg evidence without crashing", () => {
    const dataset = createSyntheticDemo("iron-condor-lifecycle-v1");
    const missingContractId = "NIFTY-20260120-23500-P";
    const response = replay({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "ui-condor-missing-leg",
      kind: "run-iron-condor",
      payload: {
        dataset: {
          ...dataset,
          contentDigest: "ui-condor-missing-leg-v1",
          optionContracts: dataset.optionContracts.filter(
            (contract) => contract.contractId !== missingContractId,
          ),
          optionQuotes: dataset.optionQuotes.filter(
            (quote) => quote.contractId !== missingContractId,
          ),
        },
        settings: {
          expiryDate: "2026-01-20",
          series: "weekly",
          profitTargetPercent: "50",
          stopLossPercent: "100",
        },
      },
    });
    if (response.type !== "success" || response.kind !== "run-iron-condor") {
      throw new Error("Expected a successful skipped Condor replay.");
    }

    const html = renderToStaticMarkup(<CondorResult result={response.result} />);
    expect(html).toContain("No trade opened");
    expect(html).toContain("rejected observation");
    expect(html).toContain("MISSING REQUIRED CONTRACT");
  });

  it("renders equity signals and the no-trade alternative without a chart", () => {
    const response = replay({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "ui-equity",
      kind: "run-equity-ema",
      payload: {
        dataset: createSyntheticDemo("equity-ema-v1"),
        settings: { allocationPaise: 102_000n, interval: "1d", symbol: "SYNTH" },
      },
    });
    if (response.type !== "success" || response.kind !== "run-equity-ema") {
      throw new Error("Expected a successful equity replay.");
    }

    const resultHtml = renderToStaticMarkup(<EquityResult result={response.result} />);
    expect(resultHtml).toContain("Signal timeline");
    expect(resultHtml).toContain("Bullish crossover");
    expect(resultHtml).toContain("Bearish crossover");
    expect(resultHtml).toContain("EMA 20:");
    expect(resultHtml).toContain("Expected fill:");
    expect(resultHtml).toContain("Modeled fill ledger");

    if (response.result.status !== "completed") throw new Error("Expected completed result.");
    const emptyHtml = renderToStaticMarkup(
      <EquityResult
        result={{
          ...response.result,
          completedTrades: [],
          fills: [],
          openPosition: null,
          signals: [],
        }}
      />,
    );
    expect(emptyHtml).toContain("No modeled trades");
    expect(emptyHtml).toContain("No crossover signals were observed");
  });
});
