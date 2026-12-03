export function createReplayWorker(): Worker {
  return new Worker(new URL("./runtime.ts", import.meta.url), {
    name: "backtest-trace-replay",
    type: "module",
  });
}
