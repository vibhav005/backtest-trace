import { describe, expect, it } from "vitest";

import { modelOptionFill, parseInrPaise } from "../src/domain";
import { createSyntheticDemo } from "../src/fixtures";
import { validateAndNormalizeDataset } from "../src/import";

function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state;
  };
}

function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = random() % (index + 1);
    [result[index], result[target]] = [result[target] as T, result[index] as T];
  }
  return result;
}

describe("release property invariants", () => {
  it("round-trips generated valid INR decimals to exact paise", () => {
    const random = generator(0x5eed1234);
    for (let example = 0; example < 500; example += 1) {
      const whole = random() % 10_000_000;
      const fraction = random() % 100;
      const decimal = `${whole}.${fraction.toString().padStart(2, "0")}`;
      expect(parseInrPaise(decimal)).toBe(BigInt(whole) * 100n + BigInt(fraction));
    }
  });

  it("never improves an option fill when generated slippage or brokerage increases", () => {
    const random = generator(0xc0ffee);
    const slippage = [0n, 25n, 50n, 100n, 500n];

    for (let example = 0; example < 150; example += 1) {
      const tickPaise = 5n;
      const bidPaise = BigInt(20 + (random() % 20_000)) * tickPaise;
      const askPaise = bidPaise + BigInt(1 + (random() % 8)) * tickPaise;
      const quantity = 1 + (random() % 500);
      const base = {
        orderId: `property-${example}`,
        instrumentId: `SYNTH-${example}`,
        observedAt: "2026-01-06T09:45:00+05:30",
        quantity,
        phase: "entry" as const,
        bidPaise,
        askPaise,
        tickPaise,
      };

      const buys = slippage.map((adverseBasisPoints) =>
        modelOptionFill({ ...base, side: "buy" }, { adverseBasisPoints, brokeragePaise: 0n }),
      );
      const sells = slippage.map((adverseBasisPoints) =>
        modelOptionFill({ ...base, side: "sell" }, { adverseBasisPoints, brokeragePaise: 0n }),
      );

      for (let index = 1; index < slippage.length; index += 1) {
        expect(buys[index]?.fillPricePaise).toBeGreaterThanOrEqual(
          buys[index - 1]?.fillPricePaise ?? 0n,
        );
        expect(buys[index]?.netCashPaise).toBeLessThanOrEqual(buys[index - 1]?.netCashPaise ?? 0n);
        expect(sells[index]?.fillPricePaise).toBeLessThanOrEqual(
          sells[index - 1]?.fillPricePaise ?? 0n,
        );
        expect(sells[index]?.netCashPaise).toBeLessThanOrEqual(
          sells[index - 1]?.netCashPaise ?? 0n,
        );
      }

      const free = modelOptionFill(
        { ...base, side: "sell" },
        { adverseBasisPoints: 50n, brokeragePaise: 0n },
      );
      const charged = modelOptionFill(
        { ...base, side: "sell" },
        { adverseBasisPoints: 50n, brokeragePaise: 2_000n },
      );
      expect(charged.netCashPaise).toBe(free.netCashPaise - 2_000n);

      const doubled = modelOptionFill(
        { ...base, orderId: `property-double-${example}`, quantity: quantity * 2, side: "sell" },
        { adverseBasisPoints: 50n, brokeragePaise: 0n },
      );
      expect(doubled.grossCashPaise).toBe(free.grossCashPaise * 2n);
      expect(doubled.netCashPaise).toBe(free.netCashPaise * 2n);
    }
  });

  it("normalizes generated row permutations to one canonical dataset", () => {
    const source = createSyntheticDemo("iron-condor-lifecycle-v1");
    const baseline = validateAndNormalizeDataset(source);
    expect(baseline.ok).toBe(true);
    if (!baseline.ok) throw new Error("Synthetic release fixture must be canonical.");

    for (let seed = 1; seed <= 40; seed += 1) {
      const random = generator(seed);
      const candidate = {
        ...source,
        exchangeCalendar: shuffled(source.exchangeCalendar, random),
        optionContracts: shuffled(source.optionContracts, random),
        optionSnapshots: shuffled(source.optionSnapshots, random),
        optionQuotes: shuffled(source.optionQuotes, random),
      };
      const normalized = validateAndNormalizeDataset(candidate);
      expect(normalized.ok).toBe(true);
      if (!normalized.ok) throw new Error(`Permutation ${seed} must remain canonical.`);
      expect(normalized.dataset).toEqual(baseline.dataset);
    }
  });
});
