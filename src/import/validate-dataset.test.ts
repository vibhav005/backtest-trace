import { describe, expect, it } from "vitest";

import { type CanonicalDataset, lookupCalendarDay } from "../domain";
import { createSyntheticCanonicalDataset } from "../fixtures";
import {
  type DatasetValidationResult,
  type ValidationIssueCode,
  validateAndNormalizeDataset,
} from "./validate-dataset";

type Mutable<T> = T extends readonly (infer Item)[]
  ? Mutable<Item>[]
  : T extends object
    ? { -readonly [Key in keyof T]: Mutable<T[Key]> }
    : T;

type MutableDataset = Mutable<CanonicalDataset>;

function mutableDataset(): MutableDataset {
  return structuredClone(createSyntheticCanonicalDataset()) as MutableDataset;
}

function itemAt<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`Synthetic fixture is missing item ${index}.`);
  }
  return item;
}

function expectIssue(
  result: DatasetValidationResult,
  code: ValidationIssueCode,
  path?: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) {
    throw new Error(`Expected ${code}, but validation succeeded.`);
  }
  const issue = result.issues.find((candidate) => candidate.code === code);
  expect(issue, `Expected issue ${code}`).toBeDefined();
  if (path) {
    expect(issue?.path).toBe(path);
  }
}

describe("canonical market-data validation", () => {
  it("normalizes shuffled valid records deterministically without rewriting source values", () => {
    const ordered = createSyntheticCanonicalDataset();
    const shuffled = mutableDataset();
    shuffled.exchangeCalendar.reverse();
    shuffled.optionContracts.reverse();
    shuffled.optionSnapshots.reverse();
    shuffled.optionQuotes.reverse();
    shuffled.equityBars.reverse();
    const unchangedInput = structuredClone(shuffled);

    const orderedResult = validateAndNormalizeDataset(ordered);
    const shuffledResult = validateAndNormalizeDataset(shuffled);

    expect(orderedResult.ok).toBe(true);
    expect(shuffledResult.ok).toBe(true);
    if (!orderedResult.ok || !shuffledResult.ok) {
      throw new Error("Expected both synthetic datasets to validate.");
    }
    expect(shuffledResult.dataset).toEqual(orderedResult.dataset);
    expect(shuffled).toEqual(unchangedInput);
    expect(shuffledResult.dataset.optionContracts[0]?.strike).toBe("23500.00");
    expect(shuffledResult.dataset.optionQuotes[0]?.bid).toBe("10.05");
    expect(shuffledResult.dataset.optionQuotes[0]?.sourceRef).toBe("synthetic/quotes/put");
  });

  it("distinguishes an explicit closure from an unknown date and rejects coverage gaps", () => {
    const result = validateAndNormalizeDataset(createSyntheticCanonicalDataset());
    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("Expected the synthetic dataset to validate.");
    }

    expect(lookupCalendarDay(result.dataset, "2026-01-06")).toMatchObject({
      date: "2026-01-06",
      status: "closed",
    });
    expect(lookupCalendarDay(result.dataset, "2026-01-07")).toEqual({
      date: "2026-01-07",
      status: "unknown",
    });

    const gap = mutableDataset();
    gap.coverage.through = "2026-01-07";
    expectIssue(validateAndNormalizeDataset(gap), "CALENDAR_COVERAGE_GAP", "$.exchangeCalendar");
  });

  it("rejects a confirmed closure that also carries open-session timestamps", () => {
    const input = mutableDataset();
    const closedDay = itemAt(input.exchangeCalendar, 1) as unknown as {
      sessionClose: string;
      sessionOpen: string;
    };
    closedDay.sessionOpen = "2026-01-06T09:15:00+05:30";
    closedDay.sessionClose = "2026-01-06T15:30:00+05:30";

    expectIssue(
      validateAndNormalizeDataset(input),
      "INVALID_CALENDAR_SESSION",
      "$.exchangeCalendar[1]",
    );
  });

  it("rejects conflicting snapshots for the same underlying observation", () => {
    const input = mutableDataset();
    const duplicate = structuredClone(itemAt(input.optionSnapshots, 0));
    duplicate.snapshotId = "conflicting-snapshot";
    duplicate.underlyingSpot = "24001.00";
    input.optionSnapshots.push(duplicate);

    expectIssue(
      validateAndNormalizeDataset(input),
      "DUPLICATE_SNAPSHOT_OBSERVATION",
      "$.optionSnapshots[1]",
    );
  });

  it("rejects an option expiry on a confirmed exchange closure", () => {
    const input = mutableDataset();
    itemAt(input.optionContracts, 0).expiryDate = "2026-01-06";
    itemAt(input.optionContracts, 0).listedThrough = "2026-01-06";

    expectIssue(
      validateAndNormalizeDataset(input),
      "EXPIRY_ON_CLOSED_SESSION",
      "$.optionContracts[0].expiryDate",
    );
  });

  it("reports an internal equity-bar gap without rejecting the sparse dataset", () => {
    const input = mutableDataset();
    const secondBar = itemAt(input.equityBars, 1);
    secondBar.openTime = "2026-01-05T09:25:00+05:30";
    secondBar.closeTime = "2026-01-05T09:30:00+05:30";

    const result = validateAndNormalizeDataset(input);

    expect(result.ok).toBe(true);
    expect(result.diagnostics).toContainEqual({
      code: "MISSING_EQUITY_BAR",
      path: "$.equityBars[1].openTime",
      message: "Expected the next 5m bar at 2026-01-05T09:20:00+05:30.",
      sourceRef: "synthetic/equities/RELIANCE/2",
    });
  });

  it("does not call declared but malformed quote parents unknown", () => {
    const input = mutableDataset();
    itemAt(input.optionSnapshots, 0).observedAt = "2026-01-05T04:15:00Z";
    itemAt(input.optionContracts, 0).tickSize = "invalid";

    const result = validateAndNormalizeDataset(input);

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected malformed parent records to fail validation.");
    }
    expect(result.issues.map((issue) => issue.code)).toContain("INVALID_TIMESTAMP");
    expect(result.issues.map((issue) => issue.code)).toContain("INVALID_CONTRACT_PRICE");
    expect(result.issues.map((issue) => issue.code)).not.toContain("UNKNOWN_SNAPSHOT");
    expect(result.issues.map((issue) => issue.code)).not.toContain("UNKNOWN_CONTRACT");
  });

  it("distinguishes normal session boundaries from a missing open session", () => {
    const consecutive = mutableDataset();
    consecutive.exchangeCalendar[1] = {
      date: "2026-01-06",
      status: "open",
      sessionOpen: "2026-01-06T09:15:00+05:30",
      sessionClose: "2026-01-06T15:30:00+05:30",
      sourceRef: "synthetic/calendar/2026-01-06",
    };
    const first = itemAt(consecutive.equityBars, 0);
    first.interval = "1d";
    first.openTime = "2026-01-05T09:15:00+05:30";
    first.closeTime = "2026-01-05T15:30:00+05:30";
    const second = itemAt(consecutive.equityBars, 1);
    second.interval = "1d";
    second.sessionDate = "2026-01-06";
    second.openTime = "2026-01-06T09:15:00+05:30";
    second.closeTime = "2026-01-06T15:30:00+05:30";

    const consecutiveResult = validateAndNormalizeDataset(consecutive);
    expect(consecutiveResult.ok).toBe(true);
    expect(consecutiveResult.diagnostics).toEqual([]);

    const missingSession = structuredClone(consecutive);
    missingSession.coverage.through = "2026-01-07";
    missingSession.exchangeCalendar.push({
      date: "2026-01-07",
      status: "open",
      sessionOpen: "2026-01-07T09:15:00+05:30",
      sessionClose: "2026-01-07T15:30:00+05:30",
      sourceRef: "synthetic/calendar/2026-01-07",
    });
    const finalBar = itemAt(missingSession.equityBars, 1);
    finalBar.sessionDate = "2026-01-07";
    finalBar.openTime = "2026-01-07T09:15:00+05:30";
    finalBar.closeTime = "2026-01-07T15:30:00+05:30";

    const missingResult = validateAndNormalizeDataset(missingSession);
    expect(missingResult.ok).toBe(true);
    expect(missingResult.diagnostics).toContainEqual({
      code: "MISSING_EQUITY_BAR",
      path: "$.equityBars[1].openTime",
      message: "Expected the next 1d bar at 2026-01-06T09:15:00+05:30.",
      sourceRef: "synthetic/equities/RELIANCE/2",
    });
  });

  it("does not call a declared date unknown when its session metadata is malformed", () => {
    const input = mutableDataset();
    const openDay = itemAt(input.exchangeCalendar, 0);
    if (openDay.status !== "open") {
      throw new Error("Expected the first synthetic calendar day to be open.");
    }
    openDay.sessionOpen = "invalid";

    const result = validateAndNormalizeDataset(input);

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("Expected malformed session metadata to fail validation.");
    }
    const codes = result.issues.map((issue) => issue.code);
    expect(codes).toContain("INVALID_TIMESTAMP");
    expect(codes).not.toContain("CALENDAR_COVERAGE_GAP");
    expect(codes).not.toContain("UNKNOWN_SESSION_DATE");
  });

  it.each([
    {
      name: "calendar date",
      code: "DUPLICATE_CALENDAR_DATE" as const,
      path: "$.exchangeCalendar[1].date",
      mutate: (input: MutableDataset) => {
        input.exchangeCalendar[1] = structuredClone(itemAt(input.exchangeCalendar, 0));
      },
    },
    {
      name: "contract id",
      code: "DUPLICATE_CONTRACT_ID" as const,
      path: "$.optionContracts[1].contractId",
      mutate: (input: MutableDataset) => {
        itemAt(input.optionContracts, 1).contractId = itemAt(input.optionContracts, 0).contractId;
      },
    },
    {
      name: "snapshot id",
      code: "DUPLICATE_SNAPSHOT_ID" as const,
      path: "$.optionSnapshots[1].snapshotId",
      mutate: (input: MutableDataset) => {
        input.optionSnapshots.push(structuredClone(itemAt(input.optionSnapshots, 0)));
      },
    },
    {
      name: "quote key",
      code: "DUPLICATE_QUOTE_KEY" as const,
      path: "$.optionQuotes[1]",
      mutate: (input: MutableDataset) => {
        input.optionQuotes[1] = structuredClone(itemAt(input.optionQuotes, 0));
      },
    },
    {
      name: "equity bar id",
      code: "DUPLICATE_EQUITY_BAR_ID" as const,
      path: "$.equityBars[1].barId",
      mutate: (input: MutableDataset) => {
        itemAt(input.equityBars, 1).barId = itemAt(input.equityBars, 0).barId;
      },
    },
    {
      name: "equity bar stream key",
      code: "DUPLICATE_EQUITY_BAR_KEY" as const,
      path: "$.equityBars[1]",
      mutate: (input: MutableDataset) => {
        itemAt(input.equityBars, 1).openTime = itemAt(input.equityBars, 0).openTime;
      },
    },
  ])("rejects a duplicate $name", ({ code, path, mutate }) => {
    const input = mutableDataset();
    mutate(input);
    expectIssue(validateAndNormalizeDataset(input), code, path);
  });

  it.each([
    {
      name: "missing dataset id",
      code: "REQUIRED" as const,
      path: "$.datasetId",
      mutate: (input: MutableDataset) => {
        delete (input as { datasetId?: string }).datasetId;
      },
    },
    {
      name: "missing provenance source",
      code: "INVALID_PROVENANCE" as const,
      path: "$.provenance.source",
      mutate: (input: MutableDataset) => {
        input.provenance.source = " ";
      },
    },
    {
      name: "reversed coverage",
      code: "INVALID_COVERAGE" as const,
      path: "$.coverage",
      mutate: (input: MutableDataset) => {
        input.coverage.from = "2026-01-07";
      },
    },
    {
      name: "unsupported timestamp zone",
      code: "UNSUPPORTED_TIMESTAMP_ZONE" as const,
      path: "$.timestampZone",
      mutate: (input: MutableDataset) => {
        (input as { timestampZone: string }).timestampZone = "UTC";
      },
    },
  ])("reports stable metadata errors for $name", ({ code, path, mutate }) => {
    const input = mutableDataset();
    mutate(input);
    expectIssue(validateAndNormalizeDataset(input), code, path);
  });

  it.each([
    {
      name: "zero lot size",
      code: "INVALID_LOT_SIZE" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionContracts, 0).lotSize = 0;
      },
    },
    {
      name: "zero tick size",
      code: "INVALID_CONTRACT_PRICE" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionContracts, 0).tickSize = "0";
      },
    },
    {
      name: "zero bid",
      code: "INVALID_QUOTE_PRICE" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionQuotes, 0).bid = "0";
      },
    },
    {
      name: "bid above ask",
      code: "BID_ABOVE_ASK" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionQuotes, 0).bid = "10.15";
      },
    },
    {
      name: "off-tick bid",
      code: "OFF_TICK_QUOTE" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionQuotes, 0).bid = "10.03";
      },
    },
    {
      name: "unknown contract",
      code: "UNKNOWN_CONTRACT" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionQuotes, 0).contractId = "missing-contract";
      },
    },
    {
      name: "quote before contract listing",
      code: "CONTRACT_NOT_LISTED" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionContracts, 0).listedFrom = "2026-01-06";
      },
    },
    {
      name: "quote after contract expiry",
      code: "CONTRACT_NOT_LISTED" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionContracts, 0).expiryDate = "2026-01-04";
      },
    },
  ])("rejects $name", ({ code, mutate }) => {
    const input = mutableDataset();
    mutate(input);
    expectIssue(validateAndNormalizeDataset(input), code);
  });

  it.each([
    {
      name: "an option snapshot before the session",
      code: "OBSERVATION_OUTSIDE_SESSION" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionSnapshots, 0).observedAt = "2026-01-05T09:14:59+05:30";
      },
    },
    {
      name: "an option snapshot on a confirmed closure",
      code: "OBSERVATION_ON_CLOSED_SESSION" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionSnapshots, 0).observedAt = "2026-01-06T09:45:00+05:30";
      },
    },
    {
      name: "an option snapshot on an unknown date",
      code: "UNKNOWN_SESSION_DATE" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionSnapshots, 0).observedAt = "2026-01-07T09:45:00+05:30";
      },
    },
    {
      name: "a non-canonical timestamp offset",
      code: "INVALID_TIMESTAMP" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.optionSnapshots, 0).observedAt = "2026-01-05T04:15:00Z";
      },
    },
  ])("rejects $name", ({ code, mutate }) => {
    const input = mutableDataset();
    mutate(input);
    expectIssue(validateAndNormalizeDataset(input), code);
  });

  it.each([
    {
      name: "adjusted prices",
      code: "ADJUSTED_EQUITY_UNSUPPORTED" as const,
      mutate: (input: MutableDataset) => {
        (itemAt(input.equityBars, 0) as { priceBasis: string }).priceBasis = "adjusted";
      },
    },
    {
      name: "invalid OHLC bounds",
      code: "INVALID_OHLC_BOUNDS" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.equityBars, 0).high = "99.00";
      },
    },
    {
      name: "negative volume",
      code: "INVALID_VOLUME" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.equityBars, 0).volume = "-1";
      },
    },
    {
      name: "a non-positive bar duration",
      code: "INVALID_BAR_TIME" as const,
      mutate: (input: MutableDataset) => {
        const bar = itemAt(input.equityBars, 0);
        bar.openTime = bar.closeTime;
      },
    },
    {
      name: "a bar outside its session",
      code: "OBSERVATION_OUTSIDE_SESSION" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.equityBars, 0).openTime = "2026-01-05T09:10:00+05:30";
      },
    },
    {
      name: "a bar whose duration conflicts with its interval",
      code: "INVALID_BAR_INTERVAL" as const,
      mutate: (input: MutableDataset) => {
        itemAt(input.equityBars, 0).interval = "1d";
      },
    },
  ])("rejects $name", ({ code, mutate }) => {
    const input = mutableDataset();
    mutate(input);
    expectIssue(validateAndNormalizeDataset(input), code);
  });

  it("rejects overlapping bars within one stream while allowing shuffled adjacent bars", () => {
    const overlapping = mutableDataset();
    const secondBar = itemAt(overlapping.equityBars, 1);
    secondBar.openTime = "2026-01-05T09:19:00+05:30";
    secondBar.closeTime = "2026-01-05T09:24:00+05:30";

    expectIssue(validateAndNormalizeDataset(overlapping), "OVERLAPPING_EQUITY_BAR");

    const shuffled = mutableDataset();
    shuffled.equityBars.reverse();
    expect(validateAndNormalizeDataset(shuffled).ok).toBe(true);
  });

  it("reports one bounded calendar gap range and preserves original input indices", () => {
    const broadGap = mutableDataset();
    broadGap.coverage.through = "2026-12-31";
    const broadGapResult = validateAndNormalizeDataset(broadGap);
    expect(broadGapResult.ok).toBe(false);
    if (broadGapResult.ok) {
      throw new Error("Expected broad calendar coverage to fail.");
    }
    const gapIssues = broadGapResult.issues.filter(
      (candidate) => candidate.code === "CALENDAR_COVERAGE_GAP",
    );
    expect(gapIssues).toHaveLength(1);
    expect(gapIssues[0]?.message).toContain("2026-01-07 through 2026-12-31");

    const shifted = mutableDataset();
    shifted.exchangeCalendar.unshift(null as unknown as MutableDataset["exchangeCalendar"][number]);
    shifted.coverage.through = "2026-01-05";
    expectIssue(
      validateAndNormalizeDataset(shifted),
      "CALENDAR_OUTSIDE_COVERAGE",
      "$.exchangeCalendar[2].date",
    );
  });

  it("keeps distinct quote keys collision-free when IDs contain separators", () => {
    const input = mutableDataset();
    itemAt(input.optionContracts, 0).contractId = "c";
    itemAt(input.optionContracts, 1).contractId = "x|c";
    itemAt(input.optionSnapshots, 0).snapshotId = "s|x";
    const laterSnapshot = structuredClone(itemAt(input.optionSnapshots, 0));
    laterSnapshot.snapshotId = "s";
    laterSnapshot.observedAt = "2026-01-05T09:46:00+05:30";
    input.optionSnapshots.push(laterSnapshot);
    itemAt(input.optionQuotes, 0).snapshotId = "s|x";
    itemAt(input.optionQuotes, 0).contractId = "c";
    itemAt(input.optionQuotes, 1).snapshotId = "s";
    itemAt(input.optionQuotes, 1).contractId = "x|c";

    expect(validateAndNormalizeDataset(input).ok).toBe(true);
  });

  it("sorts normalized equity bars chronologically across independent streams", () => {
    const input = mutableDataset();
    const later = itemAt(input.equityBars, 0);
    later.symbol = "AAA";
    later.openTime = "2026-01-05T15:00:00+05:30";
    later.closeTime = "2026-01-05T15:05:00+05:30";
    const earlier = itemAt(input.equityBars, 1);
    earlier.symbol = "BBB";
    earlier.openTime = "2026-01-05T09:15:00+05:30";
    earlier.closeTime = "2026-01-05T09:20:00+05:30";

    const result = validateAndNormalizeDataset(input);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("Expected independent equity streams to validate.");
    }
    expect(result.dataset.equityBars.map((bar) => bar.symbol)).toEqual(["BBB", "AAA"]);
  });

  it("accepts a shortened final intraday bar ending at the supplied session close", () => {
    const input = mutableDataset();
    const finalBar = itemAt(input.equityBars, 0);
    finalBar.interval = "1h";
    finalBar.openTime = "2026-01-05T15:15:00+05:30";
    finalBar.closeTime = "2026-01-05T15:30:00+05:30";
    input.equityBars.splice(1);

    expect(validateAndNormalizeDataset(input).ok).toBe(true);
  });

  it("rejects timestamp precision finer than the documented millisecond limit", () => {
    const input = mutableDataset();
    itemAt(input.optionSnapshots, 0).observedAt = "2026-01-05T09:45:00.1234+05:30";

    expectIssue(validateAndNormalizeDataset(input), "INVALID_TIMESTAMP");
  });
});
