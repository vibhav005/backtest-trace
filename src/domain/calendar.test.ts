import { describe, expect, it } from "vitest";

import { createSyntheticDteCalendarOracle } from "../fixtures/dte-calendar";
import { resolveDteSession, resolveIronCondorDteSessions } from "./calendar";
import type { CanonicalDataset, ExchangeCalendarDay } from "./market-data";

function datasetWithCalendar(
  calendar: readonly ExchangeCalendarDay[],
  coverage: CanonicalDataset["coverage"],
): CanonicalDataset {
  return {
    ...createSyntheticDteCalendarOracle(),
    coverage,
    exchangeCalendar: calendar,
  };
}

describe("exchange-calendar DTE resolution", () => {
  it("resolves the frozen 14-DTE entry and 4-DTE exit while preserving both dates", () => {
    const dataset = createSyntheticDteCalendarOracle();
    const expiryDate = dataset.optionContracts[0]?.expiryDate;
    if (!expiryDate) {
      throw new Error("Synthetic DTE oracle is missing expiry metadata.");
    }
    const result = resolveIronCondorDteSessions(dataset, expiryDate);

    expect(result).toEqual({
      entry: {
        status: "resolved",
        expiryDate: "2026-01-20",
        requestedDte: 14,
        targetDate: "2026-01-06",
        resolvedDate: "2026-01-07",
        actualDte: 13,
        rolled: true,
        outcome: "continue",
      },
      exit: {
        status: "resolved",
        expiryDate: "2026-01-20",
        requestedDte: 4,
        targetDate: "2026-01-16",
        resolvedDate: "2026-01-16",
        actualDte: 4,
        rolled: false,
        outcome: "continue",
      },
    });
  });

  it("rolls an explicitly closed weekend to the next supplied open session", () => {
    const dataset = createSyntheticDteCalendarOracle();
    const expiryDate = dataset.optionContracts.find(
      (contract) => contract.series === "monthly",
    )?.expiryDate;
    if (!expiryDate) {
      throw new Error("Synthetic DTE oracle is missing the weekend-roll expiry metadata.");
    }
    const result = resolveDteSession(dataset, {
      expiryDate,
      requestedDte: 4,
      purpose: "exit",
    });

    expect(result).toMatchObject({
      status: "resolved",
      targetDate: "2026-01-18",
      resolvedDate: "2026-01-19",
      actualDte: 3,
      rolled: true,
      outcome: "continue",
    });
  });

  it("reports an unknown target without inferring whether it is open or closed", () => {
    const dataset = createSyntheticDteCalendarOracle();

    expect(
      resolveDteSession(dataset, {
        expiryDate: "2026-02-06",
        requestedDte: 14,
        purpose: "entry",
      }),
    ).toMatchObject({
      status: "unknown-coverage",
      targetDate: "2026-01-23",
      blockingDate: "2026-01-23",
      resolvedDate: null,
      actualDte: null,
      outcome: "skip",
    });
  });

  it("stops at unknown coverage after a confirmed closure instead of jumping to a later open", () => {
    const full = createSyntheticDteCalendarOracle();
    const dataset = datasetWithCalendar(
      full.exchangeCalendar.filter((day) => day.date <= "2026-01-17"),
      { from: "2026-01-06", through: "2026-01-17" },
    );

    expect(
      resolveDteSession(dataset, {
        expiryDate: "2026-01-21",
        requestedDte: 4,
        purpose: "exit",
      }),
    ).toMatchObject({
      status: "unknown-coverage",
      targetDate: "2026-01-17",
      blockingDate: "2026-01-18",
      rolled: false,
      outcome: "unresolved",
    });
  });

  it.each([
    ["entry", "skip"],
    ["exit", "unresolved"],
  ] as const)("returns %s disposition when no session exists before expiry", (purpose, outcome) => {
    const result = resolveDteSession(createSyntheticDteCalendarOracle(), {
      expiryDate: "2026-01-19",
      requestedDte: 2,
      purpose,
    });

    expect(result).toMatchObject({
      status: "no-fallback",
      targetDate: "2026-01-17",
      resolvedDate: null,
      actualDte: null,
      rolled: false,
      outcome,
    });
  });

  it("subtracts calendar days correctly across a leap-year month boundary", () => {
    const date = "2028-02-16";
    const dataset = datasetWithCalendar(
      [
        {
          date,
          status: "open",
          sessionOpen: `${date}T09:15:00+05:30`,
          sessionClose: `${date}T15:30:00+05:30`,
          sourceRef: `synthetic/dte-calendar/${date}`,
        },
      ],
      { from: date, through: date },
    );

    expect(
      resolveDteSession(dataset, {
        expiryDate: "2028-03-01",
        requestedDte: 14,
        purpose: "entry",
      }),
    ).toMatchObject({
      status: "resolved",
      targetDate: "2028-02-16",
      resolvedDate: "2028-02-16",
      actualDte: 14,
    });
  });

  it.each([0, -1, 1.5])("rejects invalid requested DTE %s", (requestedDte) => {
    expect(() =>
      resolveDteSession(createSyntheticDteCalendarOracle(), {
        expiryDate: "2026-01-20",
        requestedDte,
        purpose: "entry",
      }),
    ).toThrowError("Requested DTE must be a positive safe integer.");
  });

  it("rejects a malformed or impossible expiry date", () => {
    expect(() =>
      resolveDteSession(createSyntheticDteCalendarOracle(), {
        expiryDate: "2026-02-30",
        requestedDte: 14,
        purpose: "entry",
      }),
    ).toThrowError("Expiry date must be a valid YYYY-MM-DD calendar date.");
  });

  it("rejects an expiry classified as a confirmed exchange closure", () => {
    expect(() =>
      resolveDteSession(createSyntheticDteCalendarOracle(), {
        expiryDate: "2026-01-17",
        requestedDte: 4,
        purpose: "entry",
      }),
    ).toThrowError("Expiry date is a confirmed exchange closure.");
  });

  it("rejects a requested DTE whose target cannot be represented as YYYY-MM-DD", () => {
    expect(() =>
      resolveDteSession(createSyntheticDteCalendarOracle(), {
        expiryDate: "2026-01-20",
        requestedDte: 1_000_000,
        purpose: "entry",
      }),
    ).toThrowError("Target date must be a representable YYYY-MM-DD calendar date.");
  });

  it("resolves from the normalized calendar without scanning every row", () => {
    const dataset = createSyntheticDteCalendarOracle();
    const historicalCalendar = Array.from({ length: 512 }, (_, index): ExchangeCalendarDay => {
      const instant = new Date(Date.UTC(2024, 0, index + 1));
      const date = instant.toISOString().slice(0, 10);
      return {
        date,
        status: "open",
        sessionOpen: `${date}T09:15:00+05:30`,
        sessionClose: `${date}T15:30:00+05:30`,
        sourceRef: `synthetic/lookup-scale/${date}`,
      };
    });
    let rowReads = 0;
    const guardedCalendar = new Proxy([...historicalCalendar, ...dataset.exchangeCalendar], {
      get(target, property, receiver) {
        if (typeof property === "string" && /^\d+$/.test(property)) {
          rowReads += 1;
        }
        return Reflect.get(target, property, receiver);
      },
    });

    expect(
      resolveDteSession(
        { ...dataset, exchangeCalendar: guardedCalendar },
        {
          expiryDate: "2026-01-20",
          requestedDte: 4,
          purpose: "exit",
        },
      ),
    ).toMatchObject({ status: "resolved", resolvedDate: "2026-01-16" });
    expect(rowReads).toBeLessThanOrEqual(24);
  });
});
