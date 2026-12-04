import { describe, expect, it } from "vitest";
import { createCoverageReport } from "../import";
import { createRunHistory, type RunRecordStore } from "./history";
import { createRunRecord } from "./run-record";
import { successfulRun } from "./test-support";

class MemoryStore implements RunRecordStore {
  readonly values = new Map<string, unknown>();
  async put(runId: string, value: unknown) {
    this.values.set(runId, value);
  }
  async get(runId: string) {
    return this.values.get(runId);
  }
  async getAll() {
    return [...this.values.values()];
  }
  async delete(runId: string) {
    this.values.delete(runId);
  }
  async clear() {
    this.values.clear();
  }
}

function equityRecord(runId: string, savedAt: string) {
  const { dataset, result } = successfulRun("run-equity-ema");
  return createRunRecord({
    runId,
    savedAt,
    engineVersion: "0.1.0",
    dataset,
    coverage: createCoverageReport(dataset, []),
    configuration: { symbol: "SYNTH", interval: "1d", allocationPaise: 1_000_000n },
    strategy: "equity-ema",
    result,
  });
}

describe("opt-in local run history", () => {
  it("writes nothing until save is explicitly called, then lists newest first", async () => {
    const store = new MemoryStore();
    const history = createRunHistory(store);
    const older = equityRecord("older", "2026-12-02T10:00:00.000Z");
    const newer = equityRecord("newer", "2026-12-03T10:00:00.000Z");
    expect(store.values.size).toBe(0);
    await history.save(older);
    await history.save(newer);
    expect((await history.list()).map((record) => record.runId)).toEqual(["newer", "older"]);
    expect(await history.get("older")).toEqual(older);
  });

  it("supports deleting one run and clearing all local history", async () => {
    const store = new MemoryStore();
    const history = createRunHistory(store);
    await history.save(equityRecord("one", "2026-12-02T10:00:00.000Z"));
    await history.save(equityRecord("two", "2026-12-03T10:00:00.000Z"));
    await history.delete("one");
    expect(await history.get("one")).toBeUndefined();
    await history.clear();
    expect(await history.list()).toEqual([]);
  });

  it("reports unsupported and corrupt stored records rather than hiding them", async () => {
    const store = new MemoryStore();
    const history = createRunHistory(store);
    store.values.set("future", { recordVersion: 99, runId: "future" });
    await expect(history.get("future")).rejects.toMatchObject({ code: "UNSUPPORTED_VERSION" });
    store.values.set("broken", { recordVersion: 1, runId: "broken" });
    await expect(history.get("broken")).rejects.toMatchObject({ code: "CORRUPT_RECORD" });
  });
});
