import { afterEach, describe, expect, it, vi } from "vitest";
import { createReplayWorker } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("browser replay worker factory", () => {
  it("creates one named module worker from the local runtime bundle", () => {
    const workerConstructor = vi.fn();
    class WorkerProbe {
      constructor(url: URL, options: WorkerOptions) {
        workerConstructor(url, options);
      }
    }
    vi.stubGlobal("Worker", WorkerProbe);

    const worker = createReplayWorker();

    expect(worker).toBeInstanceOf(WorkerProbe);
    expect(workerConstructor).toHaveBeenCalledOnce();
    expect(String(workerConstructor.mock.calls[0]?.[0])).toContain("/worker/runtime.ts");
    expect(workerConstructor.mock.calls[0]?.[1]).toEqual({
      name: "backtest-trace-replay",
      type: "module",
    });
  });
});
