import { describe, expect, it } from "vitest";
import type { EquityBar } from "../domain";
import { validateAndNormalizeDataset } from "../import";
import { createSyntheticDemo, SYNTHETIC_DEMOS } from "./demo";

describe("public synthetic demonstrations", () => {
  it("ships one deterministic project-owned demo for each strategy", () => {
    expect(SYNTHETIC_DEMOS.map((demo) => demo.id)).toEqual([
      "iron-condor-lifecycle-v1",
      "equity-ema-v1",
    ]);

    for (const demo of SYNTHETIC_DEMOS) {
      const first = createSyntheticDemo(demo.id);
      const second = createSyntheticDemo(demo.id);
      expect(first).toEqual(second);
      expect(first).not.toBe(second);
      expect(first.provenance).toMatchObject({
        kind: "synthetic",
        usageRights: "Project-owned synthetic data",
      });
      expect(validateAndNormalizeDataset(first)).toMatchObject({ ok: true });
    }
  });

  it("returns fresh fixture graphs so one demo run cannot contaminate another", () => {
    const first = createSyntheticDemo("equity-ema-v1");
    const second = createSyntheticDemo("equity-ema-v1");

    (first.equityBars as EquityBar[]).reverse();
    expect(first.equityBars).not.toEqual(second.equityBars);
    expect(createSyntheticDemo("equity-ema-v1")).toEqual(second);
  });

  it("rejects an unknown demo ID instead of silently selecting another strategy", () => {
    expect(() => createSyntheticDemo("private-demo" as never)).toThrowError(
      new RangeError("Unknown synthetic demo ID."),
    );
  });
});
