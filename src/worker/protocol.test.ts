import { afterEach, describe, expect, it, vi } from "vitest";
import { createSyntheticDemo } from "../fixtures/demo";
import { CANONICAL_JSON_IMPORT_V1 } from "../import/local-import";
import { processWorkerRequest, WORKER_PROTOCOL_VERSION, type WorkerResponse } from "./protocol";

afterEach(() => {
  vi.unstubAllGlobals();
});

function capture(input: unknown): WorkerResponse[] {
  const messages: WorkerResponse[] = [];
  processWorkerRequest(input, (message) => messages.push(message));
  return messages;
}

describe("typed local worker protocol", () => {
  it("emits import progress before normalized coverage success", () => {
    const messages = capture({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "import-1",
      kind: "import-canonical-json",
      payload: {
        format: CANONICAL_JSON_IMPORT_V1,
        text: JSON.stringify(createSyntheticDemo("equity-ema-v1")),
      },
    });

    expect(messages.map((message) => message.type)).toEqual(["progress", "progress", "success"]);
    expect(messages[0]).toMatchObject({ phase: "parsing", requestId: "import-1" });
    expect(messages[1]).toMatchObject({ phase: "validating", requestId: "import-1" });
    expect(messages[2]).toMatchObject({
      type: "success",
      kind: "import-canonical-json",
      requestId: "import-1",
      result: {
        report: {
          datasetId: "synthetic-ema-oracle-v1",
          counts: { equityBars: 54, equityStreams: 1 },
        },
      },
    });
  });

  it("reports only work actually reached by failed imports", () => {
    const invalidJson = capture({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "parse-failure",
      kind: "import-canonical-json",
      payload: { format: CANONICAL_JSON_IMPORT_V1, text: "{" },
    });
    const unsupportedFormat = capture({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "format-failure",
      kind: "import-canonical-json",
      payload: { format: "backtest-trace/canonical-json@2", text: "{}" },
    });

    expect(invalidJson.map((message) => message.type)).toEqual(["progress", "failure"]);
    expect(invalidJson[0]).toMatchObject({ phase: "parsing" });
    expect(invalidJson[1]).toMatchObject({ code: "INVALID_JSON" });
    expect(unsupportedFormat).toEqual([
      {
        protocolVersion: WORKER_PROTOCOL_VERSION,
        requestId: "format-failure",
        type: "failure",
        code: "UNSUPPORTED_FORMAT",
        message: "Unsupported local import format.",
      },
    ]);
  });

  it("emits validation coverage before deterministic equity replay", () => {
    const request = {
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "equity-1",
      kind: "run-equity-ema",
      payload: {
        dataset: createSyntheticDemo("equity-ema-v1"),
        settings: { allocationPaise: 102_000n, interval: "1d", symbol: "SYNTH" },
      },
    } as const;

    const first = capture(request);
    const second = capture(request);

    expect(first).toEqual(second);
    expect(first.map((message) => message.type)).toEqual([
      "progress",
      "progress",
      "progress",
      "success",
    ]);
    expect(first[1]).toMatchObject({
      phase: "validated",
      report: { datasetId: "synthetic-ema-oracle-v1", counts: { equityBars: 54 } },
    });
    expect(first[2]).toMatchObject({ phase: "replaying" });
    expect(first[3]).toMatchObject({
      type: "success",
      kind: "run-equity-ema",
      result: { status: "completed", realizedNetPnlPaise: -24_000n },
    });
  });

  it("replays the complete synthetic Iron Condor lifecycle", () => {
    const messages = capture({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "condor-1",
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

    expect(messages[1]).toMatchObject({
      type: "progress",
      phase: "validated",
      report: { datasetId: "synthetic-iron-condor-lifecycle-v1" },
    });
    expect(messages.at(-1)).toMatchObject({
      type: "success",
      kind: "run-iron-condor",
      result: {
        strategyVersion: "iron-condor-14dte-4dte-v1",
        settings: { expiryDate: "2026-01-20", series: "weekly" },
        sessions: {
          entry: { status: "resolved", resolvedDate: "2026-01-06" },
          exit: { status: "resolved", resolvedDate: "2026-01-16" },
        },
        entry: { status: "opened" },
        exit: { status: "closed", reasons: ["scheduled-exit"], fillCount: 8 },
      },
    });
  });

  it("projects only declared Condor settings into the worker receipt", () => {
    const messages = capture({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "condor-projection",
      kind: "run-iron-condor",
      payload: {
        dataset: createSyntheticDemo("iron-condor-lifecycle-v1"),
        settings: {
          expiryDate: "2026-01-20",
          series: "weekly",
          profitTargetPercent: "50",
          stopLossPercent: "100",
          privateLabel: "do-not-retain",
        },
      },
    });

    const response = messages.at(-1);
    expect(response).toMatchObject({ type: "success", kind: "run-iron-condor" });
    if (response?.type !== "success" || response.kind !== "run-iron-condor")
      throw new Error("Expected Condor success.");
    expect(response.result.settings).toEqual({
      expiryDate: "2026-01-20",
      series: "weekly",
      profitTargetPercent: "50",
      stopLossPercent: "100",
    });
  });

  it("rejects a malformed Condor expiry as an invalid request", () => {
    const messages = capture({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "bad-expiry",
      kind: "run-iron-condor",
      payload: {
        dataset: createSyntheticDemo("iron-condor-lifecycle-v1"),
        settings: {
          expiryDate: "not-a-date",
          series: "weekly",
          profitTargetPercent: "50",
          stopLossPercent: "100",
        },
      },
    });

    expect(messages).toEqual([
      {
        protocolVersion: WORKER_PROTOCOL_VERSION,
        requestId: "bad-expiry",
        type: "failure",
        code: "INVALID_REQUEST",
        message: "Unsupported or malformed worker request.",
      },
    ]);
  });

  it("returns structural errors before replay and never invokes network APIs", () => {
    const fetchProbe = vi.fn();
    vi.stubGlobal("fetch", fetchProbe);
    const invalid = { ...createSyntheticDemo("equity-ema-v1"), equityBars: [] };
    delete (invalid as { exchangeCalendar?: unknown }).exchangeCalendar;

    const messages = capture({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "invalid-1",
      kind: "run-equity-ema",
      payload: {
        dataset: invalid,
        settings: { allocationPaise: 102_000n, interval: "1d", symbol: "SYNTH" },
      },
    });

    expect(messages.map((message) => message.type)).toEqual(["progress", "failure"]);
    const failure = messages[1];
    expect(failure).toMatchObject({ type: "failure", code: "INVALID_DATASET" });
    if (failure?.type !== "failure") throw new Error("Expected validation failure.");
    expect(failure.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "REQUIRED", path: "$.exchangeCalendar" }),
      ]),
    );
    expect(messages.some((message) => message.type === "success")).toBe(false);
    expect(fetchProbe).not.toHaveBeenCalled();
  });

  it("rejects malformed envelopes with a stable failure that does not echo input", () => {
    const messages = capture({
      protocolVersion: "private-token",
      requestId: "bad-1",
      kind: "unknown",
      payload: { secret: "DO-NOT-ECHO" },
    });

    expect(messages).toEqual([
      {
        protocolVersion: WORKER_PROTOCOL_VERSION,
        requestId: "bad-1",
        type: "failure",
        code: "INVALID_REQUEST",
        message: "Unsupported or malformed worker request.",
      },
    ]);
    expect(JSON.stringify(messages)).not.toContain("DO-NOT-ECHO");
  });
});
