import type { CanonicalDataset, EquityEmaRunResult } from "../domain";
import { createSyntheticDemo } from "../fixtures/demo";
import {
  type IronCondorWorkerResult,
  processWorkerRequest,
  WORKER_PROTOCOL_VERSION,
  type WorkerResponse,
} from "../worker/protocol";

export function successfulRun(kind: "run-equity-ema"): {
  dataset: CanonicalDataset;
  result: EquityEmaRunResult;
};
export function successfulRun(kind: "run-iron-condor"): {
  dataset: CanonicalDataset;
  result: IronCondorWorkerResult;
};
export function successfulRun(kind: "run-equity-ema" | "run-iron-condor") {
  const dataset = createSyntheticDemo(
    kind === "run-equity-ema" ? "equity-ema-v1" : "iron-condor-lifecycle-v1",
  );
  const messages: WorkerResponse[] = [];
  processWorkerRequest(
    kind === "run-equity-ema"
      ? {
          protocolVersion: WORKER_PROTOCOL_VERSION,
          requestId: "audit-equity",
          kind,
          payload: {
            dataset,
            settings: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
          },
        }
      : {
          protocolVersion: WORKER_PROTOCOL_VERSION,
          requestId: "audit-condor",
          kind,
          payload: {
            dataset,
            settings: {
              expiryDate: "2026-01-20",
              series: "weekly",
              profitTargetPercent: "50",
              stopLossPercent: "100",
            },
          },
        },
    (message) => messages.push(message),
  );
  const response = messages.find((message) => message.type === "success");
  if (response?.type !== "success" || response.kind !== kind) throw new Error("run failed");
  return { dataset, result: response.result };
}
