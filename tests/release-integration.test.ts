import { describe, expect, it } from "vitest";

import { createSyntheticDemo } from "../src/fixtures";
import { processWorkerRequest, WORKER_PROTOCOL_VERSION, type WorkerResponse } from "../src/worker";

function runMissingLegScenario(): WorkerResponse[] {
  const source = createSyntheticDemo("iron-condor-lifecycle-v1");
  const scheduledSnapshot = source.optionSnapshots.find(
    (snapshot) => snapshot.observedAt === "2026-01-16T15:15:00+05:30",
  );
  if (!scheduledSnapshot) throw new Error("Synthetic scheduled-exit snapshot is required.");
  const dataset = {
    ...source,
    optionQuotes: source.optionQuotes.filter(
      (quote) =>
        !(
          quote.snapshotId === scheduledSnapshot.snapshotId &&
          quote.contractId === "NIFTY-20260120-24400-C"
        ),
    ),
  };
  const messages: WorkerResponse[] = [];
  processWorkerRequest(
    {
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: "release-missing-exit-leg",
      kind: "run-iron-condor",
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
  return messages;
}

describe("release integration and adversarial missing-data run", () => {
  it("halts with the exact four-leg position unresolved instead of inventing an exit quote", () => {
    const first = runMissingLegScenario();
    const second = runMissingLegScenario();

    expect(second).toEqual(first);
    expect(first.map((message) => message.type)).toEqual([
      "progress",
      "progress",
      "progress",
      "success",
    ]);
    expect(first.at(-1)).toMatchObject({
      type: "success",
      kind: "run-iron-condor",
      result: {
        entry: { status: "opened", opening: { fills: expect.any(Array) } },
        exit: {
          status: "unresolved",
          reason: "NO_COMPLETE_EXIT",
          series: "weekly",
          cohortHalted: true,
          candidateSkips: [
            {
              snapshotId: "scheduled-exit-20260116-151500",
              contractId: "NIFTY-20260120-24400-C",
              reason: "MISSING_HELD_QUOTE",
            },
          ],
        },
      },
    });
    const final = first.at(-1);
    if (final?.type !== "success" || final.kind !== "run-iron-condor") {
      throw new Error("Adversarial run must finish with an auditable strategy result.");
    }
    expect(final.result.entry.status).toBe("opened");
    if (final.result.entry.status !== "opened") throw new Error("Entry must remain opened.");
    expect(final.result.entry.opening.fills).toHaveLength(4);
    expect(final.result.exit?.status).toBe("unresolved");
    if (final.result.exit?.status !== "unresolved") {
      throw new Error("Missing exit data must retain an unresolved position.");
    }
    expect(final.result.exit.heldPosition).toEqual(final.result.entry.opening);
  });
});
