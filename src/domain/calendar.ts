import type { CanonicalDataset, ExchangeCalendarDay } from "./market-data";

export type DteSessionPurpose = "entry" | "exit";
export type DteResolutionStatus = "resolved" | "unknown-coverage" | "no-fallback";
export type DteResolutionOutcome = "continue" | "skip" | "unresolved";

export interface DteSessionRequest {
  readonly expiryDate: string;
  readonly requestedDte: number;
  readonly purpose: DteSessionPurpose;
}

interface DteSessionResolutionBase {
  readonly actualDte: number | null;
  readonly expiryDate: string;
  readonly outcome: DteResolutionOutcome;
  readonly requestedDte: number;
  readonly resolvedDate: string | null;
  readonly rolled: boolean;
  readonly targetDate: string;
}

export interface ResolvedDteSession extends DteSessionResolutionBase {
  readonly actualDte: number;
  readonly outcome: "continue";
  readonly resolvedDate: string;
  readonly status: "resolved";
}

export interface UnknownDteSession extends DteSessionResolutionBase {
  readonly actualDte: null;
  readonly blockingDate: string;
  readonly outcome: "skip" | "unresolved";
  readonly resolvedDate: null;
  readonly status: "unknown-coverage";
}

export interface NoFallbackDteSession extends DteSessionResolutionBase {
  readonly actualDte: null;
  readonly outcome: "skip" | "unresolved";
  readonly resolvedDate: null;
  readonly status: "no-fallback";
}

export type DteSessionResolution = ResolvedDteSession | UnknownDteSession | NoFallbackDteSession;

export interface IronCondorDteSessions {
  readonly entry: DteSessionResolution;
  readonly exit: DteSessionResolution;
}

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function dateOrdinal(value: string): number | undefined {
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const instant = new Date(0);
  instant.setUTCHours(0, 0, 0, 0);
  instant.setUTCFullYear(year, month - 1, day);
  if (
    instant.getUTCFullYear() !== year ||
    instant.getUTCMonth() !== month - 1 ||
    instant.getUTCDate() !== day
  ) {
    return undefined;
  }
  return Math.floor(instant.getTime() / DAY_MS);
}

function ordinalDate(ordinal: number): string | undefined {
  const instant = new Date(ordinal * DAY_MS);
  if (Number.isNaN(instant.getTime())) {
    return undefined;
  }
  const value = instant.toISOString().slice(0, 10);
  return DATE_PATTERN.test(value) ? value : undefined;
}

function unresolvedOutcome(purpose: DteSessionPurpose): "skip" | "unresolved" {
  return purpose === "entry" ? "skip" : "unresolved";
}

function findCalendarDay(
  calendar: readonly ExchangeCalendarDay[],
  date: string,
): ExchangeCalendarDay | undefined {
  let low = 0;
  let high = calendar.length - 1;
  while (low <= high) {
    const middle = low + Math.floor((high - low) / 2);
    const candidate = calendar[middle];
    if (!candidate) {
      return undefined;
    }
    if (candidate.date === date) {
      return candidate;
    }
    if (candidate.date < date) {
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return undefined;
}

export function resolveDteSession(
  dataset: CanonicalDataset,
  request: DteSessionRequest,
): DteSessionResolution {
  if (!Number.isSafeInteger(request.requestedDte) || request.requestedDte <= 0) {
    throw new RangeError("Requested DTE must be a positive safe integer.");
  }
  const expiryOrdinal = dateOrdinal(request.expiryDate);
  if (expiryOrdinal === undefined) {
    throw new RangeError("Expiry date must be a valid YYYY-MM-DD calendar date.");
  }

  const targetOrdinal = expiryOrdinal - request.requestedDte;
  const targetDate = ordinalDate(targetOrdinal);
  if (!targetDate) {
    throw new RangeError("Target date must be a representable YYYY-MM-DD calendar date.");
  }
  if (findCalendarDay(dataset.exchangeCalendar, request.expiryDate)?.status === "closed") {
    throw new RangeError("Expiry date is a confirmed exchange closure.");
  }
  const target = findCalendarDay(dataset.exchangeCalendar, targetDate);
  const failureBase = {
    expiryDate: request.expiryDate,
    requestedDte: request.requestedDte,
    targetDate,
    resolvedDate: null,
    actualDte: null,
    outcome: unresolvedOutcome(request.purpose),
  } as const;

  if (!target) {
    return {
      ...failureBase,
      status: "unknown-coverage",
      blockingDate: targetDate,
      rolled: false,
    };
  }
  if (target.status === "open") {
    return {
      status: "resolved",
      expiryDate: request.expiryDate,
      requestedDte: request.requestedDte,
      targetDate,
      resolvedDate: targetDate,
      actualDte: request.requestedDte,
      rolled: false,
      outcome: "continue",
    };
  }

  for (
    let candidateOrdinal = targetOrdinal + 1;
    candidateOrdinal < expiryOrdinal;
    candidateOrdinal += 1
  ) {
    const candidateDate = ordinalDate(candidateOrdinal);
    if (!candidateDate) {
      throw new RangeError("Target date must be a representable YYYY-MM-DD calendar date.");
    }
    const candidate = findCalendarDay(dataset.exchangeCalendar, candidateDate);
    if (!candidate) {
      return {
        ...failureBase,
        status: "unknown-coverage",
        blockingDate: candidateDate,
        rolled: false,
      };
    }
    if (candidate.status === "open") {
      return {
        status: "resolved",
        expiryDate: request.expiryDate,
        requestedDte: request.requestedDte,
        targetDate,
        resolvedDate: candidateDate,
        actualDte: expiryOrdinal - candidateOrdinal,
        rolled: true,
        outcome: "continue",
      };
    }
  }

  return { ...failureBase, status: "no-fallback", rolled: false };
}

export function resolveIronCondorDteSessions(
  dataset: CanonicalDataset,
  expiryDate: string,
): IronCondorDteSessions {
  return {
    entry: resolveDteSession(dataset, { expiryDate, requestedDte: 14, purpose: "entry" }),
    exit: resolveDteSession(dataset, { expiryDate, requestedDte: 4, purpose: "exit" }),
  };
}
