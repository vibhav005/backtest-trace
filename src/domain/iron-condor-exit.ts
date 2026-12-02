import { type DteSessionResolution, type ResolvedDteSession, resolveDteSession } from "./calendar";
import {
  closeOptionBasket,
  type ModeledOptionFill,
  type OptionBasketExecution,
  type OptionFillRequest,
  summarizeFillLedger,
} from "./execution";
import type { IronCondorEntryResult } from "./iron-condor-entry";
import type { CanonicalDataset, OptionContract, OptionQuote, OptionSnapshot } from "./market-data";
import { parseInrPaise } from "./money";
import {
  type OptionQuoteIndex,
  openSessionIndexFor,
  optionContractIndexFor,
  optionQuoteIndexFor,
  optionSnapshotIdIndexFor,
  optionSnapshotIndexFor,
  parseOptionTimestamp,
} from "./option-index";

export type OpenedIronCondorEntry = Extract<IronCondorEntryResult, { status: "opened" }>;
export type IronCondorExitReason = "profit-target" | "stop-loss" | "scheduled-exit";

export interface IronCondorExitRequest {
  readonly entry: OpenedIronCondorEntry;
  readonly exitSession: DteSessionResolution;
}

export interface IronCondorExitCandidateSkip {
  readonly snapshotId: string;
  readonly observedAt: string;
  readonly reason: "MISSING_HELD_QUOTE" | "UNUSABLE_HELD_QUOTE";
  readonly contractId?: string;
}

export type IronCondorExitResult =
  | {
      readonly status: "closed";
      readonly reasons: readonly IronCondorExitReason[];
      readonly snapshotId: string;
      readonly observedAt: string;
      readonly initialGrossCreditPaise: bigint;
      readonly exitGrossCashPaise: bigint;
      readonly grossPnlPaise: bigint;
      readonly brokeragePaise: bigint;
      readonly netPnlPaise: bigint;
      readonly fillCount: 8;
      readonly fills: readonly ModeledOptionFill[];
      readonly entryDecision: OpenedIronCondorEntry;
      readonly exitExecution: OptionBasketExecution;
      readonly exitSession: DteSessionResolution;
      readonly series: "weekly" | "monthly";
      readonly candidateSkips: readonly IronCondorExitCandidateSkip[];
      readonly cohortHalted: false;
    }
  | {
      readonly status: "unresolved";
      readonly reason:
        | "EXIT_SESSION_UNAVAILABLE"
        | "INVALID_EXIT_SETTINGS"
        | "INVALID_HELD_POSITION"
        | "NO_COMPLETE_EXIT";
      readonly exitSession: DteSessionResolution | null;
      readonly heldPosition: OpenedIronCondorEntry["opening"];
      readonly entryDecision: OpenedIronCondorEntry;
      readonly series: "weekly" | "monthly" | null;
      readonly candidateSkips: readonly IronCondorExitCandidateSkip[];
      readonly cohortHalted: true;
    };

interface Percentage {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

const PERCENT_PATTERN = /^(?:0|[1-9]\d*)(?:\.(\d+))?$/;

function parsePercentage(value: string): Percentage | undefined {
  if (typeof value !== "string") return undefined;
  const match = PERCENT_PATTERN.exec(value);
  if (!match || !/[1-9]/.test(value)) return undefined;
  const fraction = match[1] ?? "";
  return {
    numerator: BigInt(value.replace(".", "")),
    denominator: 10n ** BigInt(fraction.length),
  };
}

function sessionsMatch(left: DteSessionResolution, right: DteSessionResolution): boolean {
  return (
    left.status === right.status &&
    left.expiryDate === right.expiryDate &&
    left.requestedDte === right.requestedDte &&
    left.targetDate === right.targetDate &&
    left.resolvedDate === right.resolvedDate &&
    left.actualDte === right.actualDte &&
    left.rolled === right.rolled &&
    left.outcome === right.outcome &&
    (left.status !== "unknown-coverage" ||
      (right.status === "unknown-coverage" && left.blockingDate === right.blockingDate))
  );
}

function resolveRequestedExitSession(
  dataset: CanonicalDataset,
  request: IronCondorExitRequest,
  expiryDate: string | undefined,
): { readonly resolution?: DteSessionResolution; readonly matches: boolean } {
  if (!expiryDate) return { matches: false };
  try {
    const resolved = resolveDteSession(dataset, {
      expiryDate,
      requestedDte: 4,
      purpose: "exit",
    });
    return { resolution: resolved, matches: sessionsMatch(resolved, request.exitSession) };
  } catch {
    return { matches: false };
  }
}

function* eligibleSnapshots(
  dataset: CanonicalDataset,
  entryObservedAt: string,
  lastDate: string,
  includeLastDate: boolean,
): Generator<OptionSnapshot> {
  const entryTime = parseOptionTimestamp(entryObservedAt);
  if (!entryTime) return;
  const sessions = openSessionIndexFor(dataset);
  const snapshots = optionSnapshotIndexFor(dataset);
  let low = 0;
  let high = snapshots.length;
  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if ((snapshots[middle]?.epoch ?? Number.POSITIVE_INFINITY) <= entryTime.epoch) low = middle + 1;
    else high = middle;
  }
  for (let index = low; index < snapshots.length; index += 1) {
    const item = snapshots[index];
    if (!item) break;
    if (item.localDate > lastDate || (!includeLastDate && item.localDate === lastDate)) break;
    if (item.localDate < entryTime.localDate) continue;
    const session = sessions.get(item.localDate);
    if (session && item.epoch >= session.openEpoch && item.epoch < session.closeEpoch) {
      yield item.snapshot;
    }
  }
}

function usableQuote(
  quote: OptionQuote,
  contract: OptionContract,
):
  | { readonly bidPaise: bigint; readonly askPaise: bigint; readonly tickPaise: bigint }
  | undefined {
  const bidPaise = parseInrPaise(quote.bid);
  const askPaise = parseInrPaise(quote.ask);
  const tickPaise = parseInrPaise(contract.tickSize);
  if (
    bidPaise === undefined ||
    askPaise === undefined ||
    tickPaise === undefined ||
    bidPaise <= 0n ||
    askPaise <= 0n ||
    tickPaise <= 0n ||
    bidPaise > askPaise ||
    bidPaise % tickPaise !== 0n ||
    askPaise % tickPaise !== 0n
  )
    return undefined;
  return { bidPaise, askPaise, tickPaise };
}

function exitRequests(
  entry: OpenedIronCondorEntry,
  snapshot: OptionSnapshot,
  quotes: OptionQuoteIndex,
  contracts: ReadonlyMap<string, OptionContract>,
): readonly OptionFillRequest[] | IronCondorExitCandidateSkip {
  const requests: OptionFillRequest[] = [];
  for (const held of entry.opening.fills) {
    const quote = quotes.get(snapshot.snapshotId)?.get(held.instrumentId);
    if (!quote) {
      return {
        snapshotId: snapshot.snapshotId,
        observedAt: snapshot.observedAt,
        reason: "MISSING_HELD_QUOTE",
        contractId: held.instrumentId,
      };
    }
    const contract = contracts.get(held.instrumentId);
    const parsed = contract ? usableQuote(quote, contract) : undefined;
    if (!parsed || parsed.tickPaise !== held.tickPaise) {
      return {
        snapshotId: snapshot.snapshotId,
        observedAt: snapshot.observedAt,
        reason: "UNUSABLE_HELD_QUOTE",
        contractId: held.instrumentId,
      };
    }
    requests.push({
      orderId: `exit:${snapshot.snapshotId}:${held.instrumentId}`,
      instrumentId: held.instrumentId,
      observedAt: snapshot.observedAt,
      quantity: held.quantity,
      side: held.side === "buy" ? "sell" : "buy",
      phase: "exit",
      ...parsed,
    });
  }
  return requests;
}

function thresholdReached(
  grossPnlPaise: bigint,
  initialCreditPaise: bigint,
  percent: Percentage,
  direction: "profit" | "loss",
): boolean {
  const scaledPnl = grossPnlPaise * 100n * percent.denominator;
  const threshold = initialCreditPaise * percent.numerator;
  return direction === "profit" ? scaledPnl >= threshold : scaledPnl <= -threshold;
}

function isScheduledSnapshot(snapshot: OptionSnapshot, exitSession: ResolvedDteSession): boolean {
  const timestamp = parseOptionTimestamp(snapshot.observedAt);
  const scheduled = parseOptionTimestamp(`${exitSession.resolvedDate}T15:15:00+05:30`);
  return Boolean(
    timestamp &&
      scheduled &&
      timestamp.localDate === exitSession.resolvedDate &&
      timestamp.epoch >= scheduled.epoch,
  );
}

function validateHeldPosition(
  dataset: CanonicalDataset,
  entry: OpenedIronCondorEntry,
  contracts: ReadonlyMap<string, OptionContract>,
  quotes: OptionQuoteIndex,
): { readonly series: "weekly" | "monthly" } | undefined {
  try {
    const fills = entry.opening.fills;
    const ledger = summarizeFillLedger(fills);
    const first = fills[0];
    const firstTime = parseOptionTimestamp(first?.observedAt ?? "");
    const entryTime = parseOptionTimestamp(entry.entryObservedAt);
    const instrumentIds = new Set(fills.map((fill) => fill.instrumentId));
    const orderIds = new Set(fills.map((fill) => fill.orderId));
    const selected = new Map(entry.selectedLegs.map((leg) => [leg.contractId, leg]));
    const roles = new Set(entry.selectedLegs.map((leg) => leg.role));
    const firstContract = first ? contracts.get(first.instrumentId) : undefined;
    const namedSnapshot = optionSnapshotIdIndexFor(dataset).get(entry.entrySnapshotId);
    const entrySession = resolveDteSession(dataset, {
      expiryDate: entry.entrySession.expiryDate,
      requestedDte: 14,
      purpose: "entry",
    });
    const session = openSessionIndexFor(dataset).get(entry.entrySession.resolvedDate);
    const entryStart = parseOptionTimestamp(`${entry.entrySession.resolvedDate}T09:45:00+05:30`);
    const spotPaise = namedSnapshot?.snapshot.underlyingSpot
      ? parseInrPaise(namedSnapshot.snapshot.underlyingSpot)
      : undefined;
    const listedStrikes = firstContract
      ? [
          ...new Set(
            [...contracts.values()]
              .filter(
                (contract) =>
                  contract.exchange === "NSE" &&
                  contract.underlying === "NIFTY 50" &&
                  contract.expiryDate === firstContract.expiryDate &&
                  contract.series === firstContract.series &&
                  contract.listedFrom <= entry.entrySession.resolvedDate &&
                  contract.listedThrough >= entry.entrySession.resolvedDate,
              )
              .map((contract) => parseInrPaise(contract.strike))
              .filter((strike): strike is bigint => strike !== undefined)
              .map(String),
          ),
        ].map(BigInt)
      : [];
    const canonicalAtm =
      spotPaise === undefined
        ? undefined
        : listedStrikes.reduce<bigint | undefined>((nearest, strike) => {
            if (nearest === undefined) return strike;
            const distance = strike >= spotPaise ? strike - spotPaise : spotPaise - strike;
            const nearestDistance =
              nearest >= spotPaise ? nearest - spotPaise : spotPaise - nearest;
            return distance < nearestDistance || (distance === nearestDistance && strike < nearest)
              ? strike
              : nearest;
          }, undefined);
    if (
      !first ||
      !firstTime ||
      !entryTime ||
      !namedSnapshot ||
      namedSnapshot.epoch !== entryTime.epoch ||
      namedSnapshot.localDate !== entry.entrySession.resolvedDate ||
      entrySession.status !== "resolved" ||
      !sessionsMatch(entrySession, entry.entrySession) ||
      !session ||
      !entryStart ||
      entryTime.epoch < Math.max(entryStart.epoch, session.openEpoch) ||
      entryTime.epoch >= session.closeEpoch ||
      entryTime.epoch !== firstTime.epoch ||
      entry.opening.phase !== "entry" ||
      ledger.fillCount !== 4 ||
      ledger.grossCashPaise <= 0n ||
      ledger.grossCashPaise !== entry.initialGrossCreditPaise ||
      ledger.openPositions.length !== 4 ||
      instrumentIds.size !== 4 ||
      orderIds.size !== 4 ||
      entry.selectedLegs.length !== 4 ||
      selected.size !== 4 ||
      roles.size !== 4 ||
      fills.filter((fill) => fill.side === "buy").length !== 2 ||
      !firstContract ||
      canonicalAtm !== entry.atmStrikePaise
    )
      return undefined;
    for (const fill of fills) {
      const contract = contracts.get(fill.instrumentId);
      const selectedLeg = selected.get(fill.instrumentId);
      const sourceQuote = quotes.get(entry.entrySnapshotId)?.get(fill.instrumentId);
      if (
        fill.phase !== "entry" ||
        fill.quantity !== first.quantity ||
        parseOptionTimestamp(fill.observedAt)?.epoch !== firstTime.epoch ||
        fill.adverseBasisPoints !== entry.opening.configuration.adverseBasisPoints ||
        fill.brokeragePaise !== entry.opening.configuration.brokeragePaise ||
        !selectedLeg ||
        selectedLeg.side !== fill.side ||
        !sourceQuote ||
        parseInrPaise(sourceQuote.bid) !== fill.bidPaise ||
        parseInrPaise(sourceQuote.ask) !== fill.askPaise ||
        !contract ||
        contract.expiryDate !== entry.entrySession.expiryDate ||
        contract.series !== firstContract.series ||
        contract.lotSize !== fill.quantity ||
        parseInrPaise(contract.tickSize) !== fill.tickPaise
      )
        return undefined;
    }
    const expectedLegs = new Map([
      ["long-put", { side: "buy", right: "put", strikePaise: entry.atmStrikePaise - 50_000n }],
      ["short-put", { side: "sell", right: "put", strikePaise: entry.atmStrikePaise - 40_000n }],
      ["short-call", { side: "sell", right: "call", strikePaise: entry.atmStrikePaise + 40_000n }],
      ["long-call", { side: "buy", right: "call", strikePaise: entry.atmStrikePaise + 50_000n }],
    ] as const);
    for (const leg of entry.selectedLegs) {
      const expected = expectedLegs.get(leg.role);
      const contract = contracts.get(leg.contractId);
      if (
        !expected ||
        !contract ||
        leg.side !== expected.side ||
        contract.right !== expected.right ||
        leg.strikePaise !== expected.strikePaise ||
        parseInrPaise(contract.strike) !== expected.strikePaise
      )
        return undefined;
    }
    return { series: firstContract.series };
  } catch {
    return undefined;
  }
}

function unresolved(
  entry: OpenedIronCondorEntry,
  exitSession: DteSessionResolution | null,
  reason:
    | "EXIT_SESSION_UNAVAILABLE"
    | "INVALID_EXIT_SETTINGS"
    | "INVALID_HELD_POSITION"
    | "NO_COMPLETE_EXIT",
  candidateSkips: readonly IronCondorExitCandidateSkip[],
  series: "weekly" | "monthly" | null,
): IronCondorExitResult {
  return {
    status: "unresolved",
    reason,
    exitSession,
    heldPosition: entry.opening,
    entryDecision: entry,
    series,
    candidateSkips,
    cohortHalted: true,
  };
}

export function findIronCondorExit(
  dataset: CanonicalDataset,
  request: IronCondorExitRequest,
): IronCondorExitResult {
  const contracts = optionContractIndexFor(dataset);
  const resolvedHeldContracts = request.entry.opening.fills.flatMap((fill) =>
    fill === undefined ? [] : (contracts.get(fill.instrumentId) ?? []),
  );
  const heldExpiries = new Set(resolvedHeldContracts.map((contract) => contract.expiryDate));
  const heldExpiry =
    request.entry.opening.fills.length === 4 &&
    resolvedHeldContracts.length === 4 &&
    heldExpiries.size === 1
      ? [...heldExpiries][0]
      : undefined;
  const sessionCheck = resolveRequestedExitSession(dataset, request, heldExpiry);
  const receiptExitSession = sessionCheck.resolution ?? null;
  const quotes = optionQuoteIndexFor(dataset);
  const heldPosition = validateHeldPosition(dataset, request.entry, contracts, quotes);
  if (!heldPosition) {
    return unresolved(request.entry, receiptExitSession, "INVALID_HELD_POSITION", [], null);
  }
  const { series } = heldPosition;
  const profitTarget = parsePercentage(request.entry.profitTargetPercent);
  const stopLoss = parsePercentage(request.entry.stopLossPercent);
  if (!profitTarget || !stopLoss) {
    return unresolved(request.entry, receiptExitSession, "INVALID_EXIT_SETTINGS", [], series);
  }
  const exitSession = sessionCheck.resolution;
  if (!exitSession) {
    return unresolved(request.entry, null, "EXIT_SESSION_UNAVAILABLE", [], series);
  }
  if (!sessionCheck.matches) {
    return unresolved(request.entry, exitSession, "EXIT_SESSION_UNAVAILABLE", [], series);
  }
  const scheduledSession = exitSession.status === "resolved" ? exitSession : undefined;
  const candidateSkips: IronCondorExitCandidateSkip[] = [];
  const lastDate = scheduledSession?.resolvedDate ?? exitSession.targetDate;
  for (const snapshot of eligibleSnapshots(
    dataset,
    request.entry.entryObservedAt,
    lastDate,
    scheduledSession !== undefined,
  )) {
    const requests = exitRequests(request.entry, snapshot, quotes, contracts);
    if ("reason" in requests) {
      candidateSkips.push(requests);
      continue;
    }
    let exitExecution: OptionBasketExecution;
    try {
      exitExecution = closeOptionBasket(request.entry.opening, requests);
    } catch {
      candidateSkips.push({
        snapshotId: snapshot.snapshotId,
        observedAt: snapshot.observedAt,
        reason: "UNUSABLE_HELD_QUOTE",
      });
      continue;
    }
    const exitGrossCashPaise = exitExecution.fills.reduce(
      (total, fill) => total + fill.grossCashPaise,
      0n,
    );
    const grossPnlPaise = request.entry.initialGrossCreditPaise + exitGrossCashPaise;
    const reasons: IronCondorExitReason[] = [];
    if (
      thresholdReached(grossPnlPaise, request.entry.initialGrossCreditPaise, profitTarget, "profit")
    )
      reasons.push("profit-target");
    if (thresholdReached(grossPnlPaise, request.entry.initialGrossCreditPaise, stopLoss, "loss"))
      reasons.push("stop-loss");
    if (scheduledSession && isScheduledSnapshot(snapshot, scheduledSession)) {
      reasons.push("scheduled-exit");
    }
    if (reasons.length === 0) continue;

    const fills = [...request.entry.opening.fills, ...exitExecution.fills];
    const ledger = summarizeFillLedger(fills);
    if (ledger.fillCount !== 8 || ledger.openPositions.length !== 0) {
      return unresolved(request.entry, exitSession, "NO_COMPLETE_EXIT", candidateSkips, series);
    }
    return {
      status: "closed",
      reasons,
      snapshotId: snapshot.snapshotId,
      observedAt: snapshot.observedAt,
      initialGrossCreditPaise: request.entry.initialGrossCreditPaise,
      exitGrossCashPaise,
      grossPnlPaise,
      brokeragePaise: ledger.brokeragePaise,
      netPnlPaise: ledger.netCashPaise,
      fillCount: 8,
      fills,
      entryDecision: request.entry,
      exitExecution,
      exitSession,
      series,
      candidateSkips,
      cohortHalted: false,
    };
  }
  return unresolved(
    request.entry,
    exitSession,
    scheduledSession ? "NO_COMPLETE_EXIT" : "EXIT_SESSION_UNAVAILABLE",
    candidateSkips,
    series,
  );
}
