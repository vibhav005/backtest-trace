import { describe, expect, it } from "vitest";

import { appIdentity } from "./app-identity";

describe("application identity", () => {
  it("keeps the public product name and promise explicit", () => {
    expect(appIdentity).toEqual({
      name: "Backtest Trace",
      tagline: "Trace every rule, fill, fee, and result.",
      description: "Explainable strategy backtesting for options and equities.",
    });
  });
});
