import { describe, expect, it, vi } from "vitest";
import { createSyntheticEmaOracle } from "../fixtures/equity-ema";
import { validateAndNormalizeDataset } from "../import/validate-dataset";
import { runEquityEmaBacktest } from "./equity-ema";
import { summarizeFillLedger } from "./execution";
import type { EquityBar } from "./market-data";

const executionProbe = vi.hoisted(() => ({
  beforeDirectFill: undefined as (() => void) | undefined,
}));

vi.mock("./execution", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./execution")>();
  return {
    ...actual,
    modelDirectFill: (...args: Parameters<typeof actual.modelDirectFill>) => {
      executionProbe.beforeDirectFill?.();
      return actual.modelDirectFill(...args);
    },
  };
});

function completed(dataset = createSyntheticEmaOracle(), allocationPaise = 102_000n) {
  const result = runEquityEmaBacktest(dataset, {
    allocationPaise,
    interval: "1d",
    symbol: "SYNTH",
  });
  expect(result.status).toBe("completed");
  if (result.status !== "completed") throw new Error("Expected a completed EMA run.");
  return result;
}

describe("long-only EMA 20/50 replay", () => {
  it("uses a canonically valid project-owned synthetic oracle", () => {
    expect(validateAndNormalizeDataset(createSyntheticEmaOracle())).toMatchObject({
      ok: true,
      diagnostics: [],
    });
  });

  it("SMA-seeds both EMAs and signals only after a strict completed-close cross", () => {
    const result = completed();
    const seed = result.indicators.find((point) => point.barId === "EMA-D-50");
    const cross = result.indicators.find((point) => point.barId === "EMA-D-51");

    expect(seed).toMatchObject({ ema20: 100, ema50: 100 });
    expect(cross?.ema20).toBeCloseTo(100.95238095, 8);
    expect(cross?.ema50).toBeCloseTo(100.39215686, 8);
    expect(result.signals[0]).toMatchObject({
      kind: "enter-long",
      signalBarId: "EMA-D-51",
      status: "filled",
      fillBarId: "EMA-D-52",
    });
    expect(result.signals.some((signal) => Number(signal.signalBarId.slice(6)) < 51)).toBe(false);
  });

  it("SMA-seeds varying closes at each period boundary", () => {
    const result = completed(
      createSyntheticEmaOracle({ closes: Array.from({ length: 50 }, (_, index) => index + 1) }),
    );

    expect(result.indicators[18]).not.toHaveProperty("ema20");
    expect(result.indicators[19]).toMatchObject({ ema20: 10.5 });
    expect(result.indicators[48]).not.toHaveProperty("ema50");
    expect(result.indicators[49]).toMatchObject({ ema50: 25.5 });
  });

  it("preserves equality for constant decimal warm-up prices", () => {
    const result = completed(
      createSyntheticEmaOracle({
        closes: [...Array.from({ length: 50 }, () => 100.04), 110, 110],
      }),
    );

    expect(result.indicators[49]).toMatchObject({ ema20: 100.04, ema50: 100.04 });
    expect(result.signals[0]).toMatchObject({
      kind: "enter-long",
      signalBarId: "EMA-D-51",
      status: "filled",
    });
  });

  it("does not fabricate a crossover from post-seed rounding noise", () => {
    const result = completed(
      createSyntheticEmaOracle({
        closes: [...Array.from({ length: 50 }, () => 100), 105.95, 94.85, 101],
      }),
    );

    expect(result.indicators[51]?.ema20).toBeCloseTo(100 + 1 / 45, 12);
    expect(result.indicators[51]?.ema50).toBeCloseTo(100 + 1 / 45, 12);
    expect(result.fills.map((fill) => fill.side)).toEqual(["buy"]);
    expect(result.openPosition).toMatchObject({ quantity: 10 });
  });

  it("reconciles the documented ten-share round trip to a ₹240 net loss", () => {
    const result = completed();

    expect(
      result.fills.map((fill) => ({
        side: fill.side,
        quantity: fill.quantity,
        price: fill.fillPricePaise,
      })),
    ).toEqual([
      { side: "buy", quantity: 10, price: 10_000n },
      { side: "sell", quantity: 10, price: 8_000n },
    ]);
    expect(result.completedTrades).toHaveLength(1);
    expect(result.completedTrades[0]).toMatchObject({
      quantity: 10,
      grossPnlPaise: -20_000n,
      brokeragePaise: 4_000n,
      netPnlPaise: -24_000n,
    });
    expect(result).toMatchObject({
      openPosition: null,
      realizedGrossPnlPaise: -20_000n,
      realizedBrokeragePaise: 4_000n,
      realizedNetPnlPaise: -24_000n,
    });
  });

  it("records a bearish cross while flat without opening a short position", () => {
    const dataset = createSyntheticEmaOracle({
      closes: [...Array.from({ length: 50 }, () => 100), 90, 90],
    });
    const result = completed(dataset);

    expect(result.signals).toHaveLength(1);
    expect(result.signals[0]).toMatchObject({
      kind: "exit-long",
      status: "ignored",
      reason: "ALREADY_FLAT",
    });
    expect(result.fills).toEqual([]);
    expect(result.openPosition).toBeNull();
  });

  it("does not replace a missing expected open with a later bar", () => {
    const source = createSyntheticEmaOracle();
    const dataset = {
      ...source,
      equityBars: source.equityBars.filter((bar) => bar.barId !== "EMA-D-52"),
    };
    const result = completed(dataset);

    expect(result.signals[0]).toMatchObject({
      kind: "enter-long",
      status: "unfilled",
      reason: "MISSING_EXPECTED_OPEN",
      expectedFillTime: source.equityBars[51]?.openTime,
    });
    expect(result.fills).toEqual([]);
  });

  it("sizes whole shares inside allocation including brokerage and skips when one cannot fit", () => {
    const exact = completed(createSyntheticEmaOracle(), 102_000n);
    expect(exact.fills[0]?.quantity).toBe(10);

    const tooSmall = completed(createSyntheticEmaOracle(), 11_999n);
    expect(tooSmall.signals[0]).toMatchObject({
      kind: "enter-long",
      status: "skipped",
      reason: "INSUFFICIENT_ALLOCATION",
      observedOpenPaise: 10_000n,
      fillSourceRef: "synthetic-equity-52",
    });
    expect(tooSmall.fills).toEqual([]);
  });

  it("identifies a filled entry that remains open at the end of the dataset", () => {
    const source = createSyntheticEmaOracle();
    const dataset = {
      ...source,
      equityBars: source.equityBars.filter((bar) => Number(bar.barId.slice(6)) <= 52),
    };
    const result = completed(dataset);

    expect(result.openPosition).toMatchObject({ quantity: 10, entry: { side: "buy" } });
    expect(result.completedTrades).toEqual([]);
    expect(result.realizedNetPnlPaise).toBe(0n);
  });

  it("retains the long position when the expected exit open is absent", () => {
    const source = createSyntheticEmaOracle();
    const dataset = {
      ...source,
      equityBars: source.equityBars.filter((bar) => bar.barId !== "EMA-D-54"),
    };
    const result = completed(dataset);

    expect(result.signals.at(-1)).toMatchObject({
      kind: "exit-long",
      status: "unfilled",
      reason: "MISSING_EXPECTED_OPEN",
      expectedFillTime: source.equityBars[53]?.openTime,
    });
    expect(result.openPosition).toMatchObject({ quantity: 10 });
    expect(result.completedTrades).toEqual([]);
  });

  it("fills an intraday signal at the immediately expected interval open", () => {
    const source = createSyntheticEmaOracle();
    const date = source.exchangeCalendar[0]?.date ?? "2026-01-05";
    const equityBars = source.equityBars.map((bar, index): EquityBar => {
      const openMinutes = 9 * 60 + 15 + index * 5;
      const closeMinutes = openMinutes + 5;
      const time = (minutes: number) =>
        `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;
      return {
        ...bar,
        interval: "5m",
        sessionDate: date,
        openTime: `${date}T${time(openMinutes)}+05:30`,
        closeTime: `${date}T${time(closeMinutes)}+05:30`,
      };
    });
    const dataset = {
      ...source,
      coverage: { from: date, through: date },
      exchangeCalendar: [
        source.exchangeCalendar[0] as NonNullable<(typeof source.exchangeCalendar)[0]>,
      ],
      equityBars,
    };
    const result = runEquityEmaBacktest(dataset, {
      allocationPaise: 102_000n,
      interval: "5m",
      symbol: "SYNTH",
    });

    expect(result.status).toBe("completed");
    if (result.status !== "completed") throw new Error("Expected a completed EMA run.");
    expect(result.signals[0]).toMatchObject({
      signalBarId: "EMA-D-51",
      expectedFillTime: equityBars[50]?.closeTime,
      fillBarId: "EMA-D-52",
      status: "filled",
    });
  });

  it("resolves a next-open fill before reading that bar's closing observation", () => {
    const source = createSyntheticEmaOracle();
    const original = source.equityBars[51] as EquityBar;
    let closeRead = false;
    let openRead = false;
    let directFillObserved = false;
    const guarded = { ...original };
    Object.defineProperties(guarded, {
      open: {
        configurable: true,
        enumerable: true,
        get: () => {
          expect(closeRead).toBe(false);
          openRead = true;
          return original.open;
        },
      },
      close: {
        configurable: true,
        enumerable: true,
        get: () => {
          closeRead = true;
          return original.close;
        },
      },
    });
    const dataset = {
      ...source,
      equityBars: source.equityBars.map((bar, index) => (index === 51 ? guarded : bar)),
    };

    executionProbe.beforeDirectFill = () => {
      if (!directFillObserved) {
        expect(closeRead).toBe(false);
        directFillObserved = true;
      }
    };
    try {
      completed(dataset);
    } finally {
      executionProbe.beforeDirectFill = undefined;
    }
    expect({ openRead, closeRead, directFillObserved }).toEqual({
      openRead: true,
      closeRead: true,
      directFillObserved: true,
    });
  });

  it("matches equivalent canonical timestamp spellings by instant", () => {
    const source = createSyntheticEmaOracle();
    const dataset = {
      ...source,
      equityBars: source.equityBars.map((bar, index) => {
        if (index === 50) {
          return { ...bar, closeTime: bar.closeTime.replace("+05:30", ".000+05:30") };
        }
        if (index === 51) {
          return { ...bar, openTime: bar.openTime.replace("+05:30", ".000+05:30") };
        }
        return bar;
      }),
    };

    expect(validateAndNormalizeDataset(dataset)).toMatchObject({ ok: true });
    expect(completed(dataset).signals[0]).toMatchObject({
      status: "filled",
      fillBarId: "EMA-D-52",
    });
  });

  it("blocks invalid settings and malformed execution prices", () => {
    const source = createSyntheticEmaOracle();
    expect(
      runEquityEmaBacktest(source, { allocationPaise: 0n, interval: "1d", symbol: "SYNTH" }),
    ).toEqual({ status: "blocked", reason: "INVALID_ALLOCATION" });
    expect(
      runEquityEmaBacktest(source, {
        allocationPaise: 102_000n,
        interval: "30m" as never,
        symbol: "SYNTH",
      }),
    ).toEqual({ status: "blocked", reason: "INVALID_INTERVAL" });
    expect(
      runEquityEmaBacktest(source, {
        allocationPaise: 102_000n,
        interval: "1d",
        symbol: " ",
      }),
    ).toEqual({ status: "blocked", reason: "INVALID_SYMBOL" });
    expect(runEquityEmaBacktest(source, null as never)).toEqual({
      status: "blocked",
      reason: "INVALID_SYMBOL",
    });

    const invalidOpen = {
      ...source,
      equityBars: source.equityBars.map((bar, index) =>
        index === 51 ? { ...bar, open: "0.00" } : bar,
      ),
    };
    expect(
      runEquityEmaBacktest(invalidOpen, {
        allocationPaise: 102_000n,
        interval: "1d",
        symbol: "SYNTH",
      }),
    ).toEqual({ status: "blocked", reason: "INVALID_DATASET" });
  });

  it("accepts the exact nonblank symbol identity preserved by canonical validation", () => {
    const source = createSyntheticEmaOracle();
    const dataset = {
      ...source,
      equityBars: source.equityBars.map((bar) => ({ ...bar, symbol: " SYNTH " })),
    };
    expect(validateAndNormalizeDataset(dataset)).toMatchObject({ ok: true });

    const result = runEquityEmaBacktest(dataset, {
      allocationPaise: 102_000n,
      interval: "1d",
      symbol: " SYNTH ",
    });
    expect(result.status).toBe("completed");
  });

  it("keeps custom low-price fixtures canonical and blocks non-finite indicators", () => {
    expect(
      validateAndNormalizeDataset(
        createSyntheticEmaOracle({ closes: Array.from({ length: 52 }, () => 1) }),
      ),
    ).toMatchObject({ ok: true });

    const source = createSyntheticEmaOracle();
    const huge = `1${"0".repeat(309)}`;
    const dataset = {
      ...source,
      equityBars: source.equityBars.map((bar) => ({
        ...bar,
        open: huge,
        high: huge,
        low: huge,
        close: huge,
      })),
    };
    expect(validateAndNormalizeDataset(dataset)).toMatchObject({ ok: true });
    expect(
      runEquityEmaBacktest(dataset, {
        allocationPaise: 102_000n,
        interval: "1d",
        symbol: "SYNTH",
      }),
    ).toEqual({ status: "blocked", reason: "INVALID_DATASET" });
  });

  it("uses collision-free order IDs for opaque bar identifiers", () => {
    const source = createSyntheticEmaOracle({
      closes: [...Array.from({ length: 50 }, () => 100), 110, 110, 80, 80, 160, 160],
    });
    const ids = new Map([
      [50, "a:b"],
      [51, "c"],
      [54, "a"],
      [55, "b:c"],
    ]);
    const dataset = {
      ...source,
      equityBars: source.equityBars.map((bar, index) => ({
        ...bar,
        barId: ids.get(index) ?? bar.barId,
      })),
    };
    expect(validateAndNormalizeDataset(dataset)).toMatchObject({ ok: true });
    const result = completed(dataset);
    const orderIds = result.fills.map((fill) => fill.orderId);

    expect(new Set(orderIds).size).toBe(orderIds.length);
    expect(() => summarizeFillLedger(result.fills)).not.toThrow();
  });

  it("is deterministic when canonical bars and sessions arrive in reverse order", () => {
    const source = createSyntheticEmaOracle();
    const ordered = completed(source);
    const reversed = completed({
      ...source,
      exchangeCalendar: [...source.exchangeCalendar].reverse(),
      equityBars: [...source.equityBars].reverse(),
    });

    expect(reversed).toEqual(ordered);
  });
});
