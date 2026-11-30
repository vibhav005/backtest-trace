import { describe, expect, it } from "vitest";

import {
  closeOptionBasket,
  DEFAULT_BROKERAGE_PAISE,
  executeOptionBasket,
  modelDirectFill,
  modelOptionFill,
  type OptionFillRequest,
  summarizeFillLedger,
} from "./execution";
import { parseInrPaise, serializePaise } from "./money";

function optionOrder(
  orderId: string,
  instrumentId: string,
  phase: "entry" | "exit",
  side: "buy" | "sell",
  bidPaise: bigint,
  askPaise: bigint,
): OptionFillRequest {
  return {
    orderId,
    instrumentId,
    phase,
    side,
    bidPaise,
    askPaise,
    tickPaise: 5n,
    quantity: 10,
    observedAt: phase === "entry" ? "2026-01-06T09:45:00+05:30" : "2026-01-16T15:15:00+05:30",
  };
}

describe("exact execution money", () => {
  it("parses INR decimals to exact integer paise and serializes portable values", () => {
    expect(parseInrPaise("0")).toBe(0n);
    expect(parseInrPaise("10.05")).toBe(1_005n);
    expect(parseInrPaise("9007199254740993.99")).toBe(900_719_925_474_099_399n);
    expect(serializePaise(-13_800n)).toBe("-13800");
  });

  it.each(["", "01.00", "1.234", "-1.00", "1e3", Number.NaN])(
    "rejects malformed INR input %s",
    (value) => {
      expect(parseInrPaise(value)).toBeUndefined();
    },
  );
});

describe("modeled fills", () => {
  it("buys from ask with adverse adjustment rounded up to the tick", () => {
    const fill = modelOptionFill(optionOrder("buy", "23500P", "entry", "buy", 5n, 1_005n));

    expect(fill.sourcePricePaise).toBe(1_005n);
    expect(fill.fillPricePaise).toBe(1_015n);
    expect(fill.grossCashPaise).toBe(-10_150n);
    expect(fill.brokeragePaise).toBe(DEFAULT_BROKERAGE_PAISE);
    expect(fill.netCashPaise).toBe(-12_150n);
    expect(fill.adjustmentClamped).toBe(false);
  });

  it("sells from bid with adverse adjustment rounded down to the tick", () => {
    const fill = modelOptionFill(optionOrder("sell", "23600P", "entry", "sell", 995n, 1_000n));

    expect(fill.sourcePricePaise).toBe(995n);
    expect(fill.fillPricePaise).toBe(990n);
    expect(fill.grossCashPaise).toBe(9_900n);
    expect(fill.netCashPaise).toBe(7_900n);
    expect(fill.adjustmentClamped).toBe(false);
  });

  it("clamps a valid one-tick sell to one tick and records the clamp", () => {
    const fill = modelOptionFill(optionOrder("minimum", "24400C", "entry", "sell", 5n, 5n));

    expect(fill.fillPricePaise).toBe(5n);
    expect(fill.adjustmentClamped).toBe(true);
  });

  it("applies configured slippage and brokerage without floating-point arithmetic", () => {
    const noAdjustment = modelOptionFill(
      optionOrder("configured", "24400C", "entry", "sell", 995n, 1_005n),
      { adverseBasisPoints: 0n, brokeragePaise: 0n },
    );
    const defaultCosts = modelOptionFill(
      optionOrder("default", "24400C", "entry", "sell", 995n, 1_005n),
    );

    expect(noAdjustment.fillPricePaise).toBe(995n);
    expect(noAdjustment.netCashPaise).toBe(9_950n);
    expect(defaultCosts.fillPricePaise).toBe(990n);
    expect(defaultCosts.netCashPaise).toBe(7_900n);
  });

  it("inherits one effective cost configuration across an option round trip", () => {
    const opening = executeOptionBasket(
      [
        optionOrder("cost-long-put", "23500P", "entry", "buy", 90n, 95n),
        optionOrder("cost-short-put", "23600P", "entry", "sell", 255n, 260n),
        optionOrder("cost-short-call", "24400C", "entry", "sell", 305n, 310n),
        optionOrder("cost-long-call", "24500C", "entry", "buy", 140n, 145n),
      ],
      { adverseBasisPoints: 0n, brokeragePaise: 0n },
    );
    const closing = closeOptionBasket(opening, [
      optionOrder("cost-exit-long-put", "23500P", "exit", "sell", 25n, 30n),
      optionOrder("cost-exit-short-put", "23600P", "exit", "buy", 40n, 45n),
      optionOrder("cost-exit-short-call", "24400C", "exit", "buy", 70n, 75n),
      optionOrder("cost-exit-long-call", "24500C", "exit", "sell", 35n, 40n),
    ]);

    expect(closing.fills.every((fill) => fill.brokeragePaise === 0n)).toBe(true);
    expect(closing.fills.every((fill) => fill.adverseBasisPoints === 0n)).toBe(true);
  });

  it("supports exact direct fills and one brokerage charge per equity order", () => {
    const entry = modelDirectFill({
      orderId: "equity-entry",
      instrumentId: "RELIANCE",
      observedAt: "2026-01-05T09:20:00+05:30",
      quantity: 10,
      side: "buy",
      pricePaise: 10_000n,
    });
    const exit = modelDirectFill({
      orderId: "equity-exit",
      instrumentId: "RELIANCE",
      observedAt: "2026-01-06T09:20:00+05:30",
      quantity: 10,
      side: "sell",
      pricePaise: 10_000n,
    });

    expect(summarizeFillLedger([entry, exit])).toEqual({
      fillCount: 2,
      grossCashPaise: 0n,
      brokeragePaise: 4_000n,
      netCashPaise: -4_000n,
      openPositions: [],
    });
  });

  it("rejects offset-free observation times instead of using the host timezone", () => {
    expect(() =>
      modelDirectFill({
        orderId: "timezone-dependent",
        instrumentId: "RELIANCE",
        observedAt: "2026-01-05T09:20:00",
        quantity: 1,
        side: "buy",
        pricePaise: 10_000n,
      }),
    ).toThrowError("Observation time must be a canonical +05:30 timestamp.");
  });

  it("rejects unknown runtime order sides and opening phases", () => {
    expect(() =>
      modelDirectFill({
        orderId: "bad-side",
        instrumentId: "RELIANCE",
        observedAt: "2026-01-05T09:20:00+05:30",
        quantity: 1,
        side: "hold",
        pricePaise: 10_000n,
      } as never),
    ).toThrowError("Order side must be buy or sell.");

    const phaseLess = [
      optionOrder("phase-a", "A", "entry", "buy", 5n, 5n),
      optionOrder("phase-b", "B", "entry", "buy", 5n, 5n),
      optionOrder("phase-c", "C", "entry", "sell", 5n, 5n),
      optionOrder("phase-d", "D", "entry", "sell", 5n, 5n),
    ].map(({ phase: _phase, ...request }) => request);
    expect(() => executeOptionBasket(phaseLess as never)).toThrowError(
      "Opening basket legs must use the entry phase.",
    );
  });

  it("rejects invalid quantities, ticks, quotes, slippage, and brokerage", () => {
    expect(() =>
      modelOptionFill({ ...optionOrder("bad-quantity", "A", "entry", "buy", 5n, 5n), quantity: 0 }),
    ).toThrowError("Quantity must be a positive safe integer.");
    expect(() =>
      modelOptionFill({ ...optionOrder("bad-tick", "A", "entry", "buy", 5n, 5n), tickPaise: 0n }),
    ).toThrowError("Tick paise must be positive.");
    expect(() =>
      modelOptionFill({ ...optionOrder("bad-spread", "A", "entry", "buy", 10n, 5n) }),
    ).toThrowError("Bid paise must not exceed ask paise.");
    expect(() =>
      modelOptionFill(optionOrder("off-tick", "A", "entry", "sell", 1n, 5n)),
    ).toThrowError("Bid and ask paise must align to the contract tick.");
    expect(() =>
      modelOptionFill(optionOrder("bad-slippage", "A", "entry", "buy", 5n, 5n), {
        adverseBasisPoints: 10_000n,
      }),
    ).toThrowError("Adverse basis points must be between 0 and 9999.");
    expect(() =>
      modelDirectFill(
        {
          orderId: "bad-brokerage",
          instrumentId: "A",
          observedAt: "2026-01-05T09:20:00+05:30",
          quantity: 1,
          side: "buy",
          pricePaise: 1n,
        },
        { brokeragePaise: -1n },
      ),
    ).toThrowError("Brokerage paise must be non-negative.");
  });
});

describe("four-leg atomic ledger", () => {
  const entry = [
    optionOrder("entry-long-put", "23500P", "entry", "buy", 90n, 95n),
    optionOrder("entry-short-put", "23600P", "entry", "sell", 255n, 260n),
    optionOrder("entry-short-call", "24400C", "entry", "sell", 305n, 310n),
    optionOrder("entry-long-call", "24500C", "entry", "buy", 140n, 145n),
  ] as const;
  const exit = [
    optionOrder("exit-long-put", "23500P", "exit", "sell", 25n, 30n),
    optionOrder("exit-short-put", "23600P", "exit", "buy", 40n, 45n),
    optionOrder("exit-short-call", "24400C", "exit", "buy", 70n, 75n),
    optionOrder("exit-long-call", "24500C", "exit", "sell", 35n, 40n),
  ] as const;

  it("reproduces the eight-fill, negative INR 138 Iron Condor oracle", () => {
    const entryExecution = executeOptionBasket(entry);
    const exitExecution = closeOptionBasket(entryExecution, exit);
    const summary = summarizeFillLedger([...entryExecution.fills, ...exitExecution.fills]);

    expect(entryExecution.fills.map((fill) => fill.fillPricePaise)).toEqual([
      100n,
      250n,
      300n,
      150n,
    ]);
    expect(exitExecution.fills.map((fill) => fill.fillPricePaise)).toEqual([20n, 50n, 80n, 30n]);
    expect(summarizeFillLedger(entryExecution.fills).grossCashPaise).toBe(3_000n);
    expect(summarizeFillLedger(exitExecution.fills).grossCashPaise).toBe(-800n);
    expect(summary).toEqual({
      fillCount: 8,
      grossCashPaise: 2_200n,
      brokeragePaise: 16_000n,
      netCashPaise: -13_800n,
      openPositions: [],
    });
  });

  it("rejects an incomplete or internally inconsistent basket before returning fills", () => {
    expect(() => executeOptionBasket(entry.slice(0, 3))).toThrowError(
      "An option basket requires exactly four leg orders.",
    );
    expect(() =>
      executeOptionBasket([
        { ...entry[0], observedAt: "2026-01-06T09:50:00+05:30" },
        ...entry.slice(1),
      ]),
    ).toThrowError("Option basket legs must share phase, timestamp, and quantity.");
    expect(() =>
      executeOptionBasket([{ ...entry[0], orderId: entry[1].orderId }, ...entry.slice(1)]),
    ).toThrowError("Option basket order and instrument IDs must be unique.");
    expect(() =>
      executeOptionBasket(entry.map((request) => ({ ...request, side: "buy" }))),
    ).toThrowError("An option basket requires exactly two buy and two sell orders.");
    expect(() => executeOptionBasket(exit)).toThrowError(
      "Exit baskets must close an explicit held basket.",
    );

    const opening = executeOptionBasket(entry);
    const nonReversingExit = exit.map((request, index) => ({
      ...request,
      side: entry[index]?.side ?? request.side,
    }));
    expect(() => closeOptionBasket(opening, nonReversingExit)).toThrowError(
      "Exit basket legs must reverse every held instrument and quantity.",
    );
    expect(() =>
      closeOptionBasket(
        opening,
        exit.map((request) => ({ ...request, observedAt: "2026-01-05T15:15:00+05:30" })),
      ),
    ).toThrowError("Exit basket observation must be strictly later than its opening.");
    expect(() =>
      closeOptionBasket(
        opening,
        exit.map((request) => ({ ...request, tickPaise: 1n })),
      ),
    ).toThrowError("Exit basket tick must match every held instrument.");
    expect(() =>
      closeOptionBasket(
        opening,
        exit.map((request, index) => ({
          ...request,
          orderId: opening.fills[index]?.orderId ?? request.orderId,
        })),
      ),
    ).toThrowError("Exit basket order IDs must differ from opening order IDs.");

    const unsynchronizedOpening = {
      ...opening,
      fills: opening.fills.map((fill, index) =>
        index === 0 ? fill : { ...fill, observedAt: "2026-01-06T12:00:00+05:30" },
      ),
    };
    expect(() => closeOptionBasket(unsynchronizedOpening, exit)).toThrowError(
      "Held opening must be a valid atomic entry basket.",
    );

    const impossibleOpening = {
      ...opening,
      fills: opening.fills.map((fill, index) =>
        index === 0
          ? {
              ...fill,
              fillPricePaise: 1n,
              grossCashPaise: -10n,
              netCashPaise: -2_010n,
            }
          : fill,
      ),
    };
    expect(() => closeOptionBasket(impossibleOpening, exit)).toThrowError(
      "Held opening must be a valid atomic entry basket.",
    );

    const mixedCostOpening = {
      ...opening,
      fills: opening.fills.map((fill, index) =>
        index === 0
          ? modelOptionFill(entry[0], { adverseBasisPoints: 0n, brokeragePaise: 0n })
          : fill,
      ),
    };
    expect(() => closeOptionBasket(mixedCostOpening, exit)).toThrowError(
      "Held opening must use one cost configuration.",
    );
  });

  it("treats equivalent canonical timestamp spellings as one synchronized instant", () => {
    const equivalentTimes = entry.map((request, index) =>
      index === 0 ? { ...request, observedAt: "2026-01-06T09:45:00.000+05:30" } : request,
    );

    expect(executeOptionBasket(equivalentTimes).fills).toHaveLength(4);
  });

  it("rejects duplicate or internally inconsistent ledger fills", () => {
    const fill = modelOptionFill(entry[0]);

    expect(() => summarizeFillLedger([fill, fill])).toThrowError(
      "Fill ledger order IDs must be unique.",
    );
    expect(() =>
      summarizeFillLedger([{ ...fill, netCashPaise: fill.netCashPaise + 1n }]),
    ).toThrowError("Fill ledger contains an inconsistent fill.");
    expect(() =>
      summarizeFillLedger([
        {
          ...fill,
          quantity: -1,
          grossCashPaise: fill.fillPricePaise,
          netCashPaise: fill.fillPricePaise - fill.brokeragePaise,
        },
      ]),
    ).toThrowError("Quantity must be a positive safe integer.");
    expect(() =>
      summarizeFillLedger([
        {
          ...fill,
          fillPricePaise: 1n,
          grossCashPaise: -10n,
          netCashPaise: -2_010n,
        },
      ]),
    ).toThrowError("Fill ledger contains an inconsistent fill.");
    const direct = modelDirectFill({
      orderId: "direct-price",
      instrumentId: "RELIANCE",
      observedAt: "2026-01-05T09:20:00+05:30",
      quantity: 1,
      side: "buy",
      pricePaise: 100n,
    });
    expect(() => summarizeFillLedger([{ ...direct, pricePaise: 90n }])).toThrowError(
      "Fill ledger contains an inconsistent fill.",
    );
    const { adverseBasisPoints: _adverseBasisPoints, ...missingSlippage } = fill;
    expect(() => summarizeFillLedger([missingSlippage as never])).toThrowError(
      "Fill ledger contains an inconsistent fill.",
    );
    expect(() => summarizeFillLedger([{ ...fill, fillKind: "unknown" } as never])).toThrowError(
      "Fill ledger contains an inconsistent fill.",
    );
  });

  it("orders open positions by code unit instead of the host locale", () => {
    const z = modelDirectFill({
      orderId: "z-order",
      instrumentId: "z",
      observedAt: "2026-01-05T09:20:00+05:30",
      quantity: 1,
      side: "buy",
      pricePaise: 100n,
    });
    const umlaut = modelDirectFill({
      orderId: "umlaut-order",
      instrumentId: "ä",
      observedAt: "2026-01-05T09:20:00+05:30",
      quantity: 1,
      side: "buy",
      pricePaise: 100n,
    });

    expect(
      summarizeFillLedger([umlaut, z]).openPositions.map(({ instrumentId }) => instrumentId),
    ).toEqual(["z", "ä"]);
  });
});
