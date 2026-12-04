import {
  type CanonicalDataset,
  type EquityEmaRunResult,
  type LedgerFill,
  summarizeFillLedger,
} from "../domain";
import {
  createCoverageReport,
  type DatasetCoverageReport,
  validateAndNormalizeDataset,
} from "../import";
import type { IronCondorWorkerResult, IronCondorWorkerSettings } from "../worker/protocol";

export const RUN_RECORD_VERSION = 1 as const;
export type AuditValue =
  | null
  | boolean
  | number
  | string
  | bigint
  | readonly AuditValue[]
  | { readonly [key: string]: AuditValue };
export type RunConfiguration = Readonly<Record<string, AuditValue>>;
export type RunCompletionState = "blocked" | "completed" | "opened" | "skipped" | "unresolved";

export interface RunRecordV1 {
  readonly recordVersion: typeof RUN_RECORD_VERSION;
  readonly runId: string;
  readonly savedAt: string;
  readonly engineVersion: string;
  readonly dataset: {
    readonly datasetId: string;
    readonly contentDigest: string;
    readonly provenance: CanonicalDataset["provenance"];
    readonly coverage: CanonicalDataset["coverage"];
    readonly report: DatasetCoverageReport;
  };
  readonly strategy: {
    readonly kind: "equity-ema" | "iron-condor";
    readonly version: string;
    readonly configuration: RunConfiguration;
  };
  readonly completionState: RunCompletionState;
  readonly events: readonly AuditValue[];
  readonly fills: readonly LedgerFill[];
  readonly fees: { readonly brokeragePaise: bigint };
  readonly summary: {
    readonly fillCount: number;
    readonly grossPnlPaise: bigint;
    readonly netPnlPaise: bigint;
  };
  readonly receipt: { readonly configuration: RunConfiguration; readonly result: AuditValue };
}

interface CommonInput {
  readonly runId: string;
  readonly savedAt: string;
  readonly engineVersion: string;
  readonly dataset: CanonicalDataset;
  readonly coverage: DatasetCoverageReport;
}
export type CreateRunRecordInput =
  | (CommonInput & {
      readonly strategy: "equity-ema";
      readonly configuration: {
        readonly symbol: string;
        readonly interval: string;
        readonly allocationPaise: bigint;
      };
      readonly result: EquityEmaRunResult;
    })
  | (CommonInput & {
      readonly strategy: "iron-condor";
      readonly configuration: IronCondorWorkerSettings;
      readonly result: IronCondorWorkerResult;
    });

export class RunRecordError extends Error {
  constructor(
    readonly code: "CORRUPT_RECORD" | "UNSUPPORTED_VERSION",
    message: string,
  ) {
    super(message);
    this.name = "RunRecordError";
  }
}

type UnknownRecord = Record<string, unknown>;
function isObject(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isPlainObject(value: unknown): value is UnknownRecord {
  if (!isObject(value)) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}
function nonBlank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
function positiveDecimal(value: unknown): value is string {
  return (
    typeof value === "string" && /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value) && /[1-9]/.test(value)
  );
}
function asAuditValue(value: unknown): AuditValue {
  return value as AuditValue;
}
function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length && left.every((item, index) => sameValue(item, right[index]))
    );
  }
  if (!isPlainObject(left) || !isPlainObject(right)) return false;
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key, index) => key === rightKeys[index] && sameValue(left[key], right[key]))
  );
}
function diagnosticIdentity(value: unknown): unknown {
  if (!isPlainObject(value)) return value;
  return {
    ...value,
    path: typeof value.path === "string" ? value.path.replace(/\[\d+\]/g, "[]") : value.path,
  };
}
function sameCoverageReport(left: DatasetCoverageReport, right: DatasetCoverageReport): boolean {
  return sameValue(
    { ...left, diagnostics: left.diagnostics.map(diagnosticIdentity) },
    { ...right, diagnostics: right.diagnostics.map(diagnosticIdentity) },
  );
}
function assertOnlyKeys(value: UnknownRecord, allowed: readonly string[], path: string): void {
  const allowedKeys = new Set(allowed);
  const undeclared = Object.keys(value).filter((key) => !allowedKeys.has(key));
  if (undeclared.length > 0) {
    throw new RunRecordError(
      "CORRUPT_RECORD",
      `Run record contains undeclared fields at ${path}: ${undeclared.join(", ")}.`,
    );
  }
}
function assertAuditValue(value: unknown, path: string, ancestors = new Set<object>()): void {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    typeof value === "bigint" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return;
  if (typeof value !== "object")
    throw new RunRecordError("CORRUPT_RECORD", `Unsupported value at ${path}.`);
  if (ancestors.has(value))
    throw new RunRecordError("CORRUPT_RECORD", `Cyclic audit value at ${path}.`);
  ancestors.add(value);
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      assertAuditValue(item, `${path}[${index}]`, ancestors);
    });
  } else {
    if (!isPlainObject(value))
      throw new RunRecordError("CORRUPT_RECORD", `Audit value at ${path} must be a plain object.`);
    if (Object.hasOwn(value, "$bigint"))
      throw new RunRecordError(
        "CORRUPT_RECORD",
        `Audit value at ${path} uses reserved key $bigint.`,
      );
    for (const [key, item] of Object.entries(value))
      assertAuditValue(item, `${path}.${key}`, ancestors);
  }
  ancestors.delete(value);
}

function assertIdentity(input: CreateRunRecordInput): void {
  const result = input.result;
  if (
    "datasetId" in result &&
    (result.datasetId !== input.dataset.datasetId ||
      result.contentDigest !== input.dataset.contentDigest)
  ) {
    throw new RangeError("Run result and dataset identity must match.");
  }
  if (
    input.coverage.datasetId !== input.dataset.datasetId ||
    input.coverage.coverage.from !== input.dataset.coverage.from ||
    input.coverage.coverage.through !== input.dataset.coverage.through
  ) {
    throw new RangeError("Coverage report and dataset identity must match.");
  }
  const validation = validateAndNormalizeDataset(input.dataset);
  if (
    !validation.ok ||
    !sameCoverageReport(input.coverage, createCoverageReport(input.dataset, validation.diagnostics))
  ) {
    throw new RangeError("Coverage report must be derived from the replayed dataset.");
  }
}
function assertConfiguration(input: CreateRunRecordInput): void {
  if (input.strategy === "equity-ema" && input.result.status !== "completed") {
    throw new RangeError("Only completed equity results contain verifiable replay settings.");
  }
  if (
    input.strategy === "equity-ema" &&
    input.result.status === "completed" &&
    (input.configuration.symbol !== input.result.symbol ||
      input.configuration.interval !== input.result.interval ||
      input.configuration.allocationPaise !== input.result.allocationPaise)
  ) {
    throw new RangeError("Equity configuration must match the engine receipt.");
  }
  if (input.strategy === "iron-condor") {
    if (!sameValue(input.configuration, input.result.settings)) {
      throw new RangeError("Iron Condor configuration must match the worker receipt.");
    }
    if (input.configuration.expiryDate !== input.result.sessions.entry.expiryDate)
      throw new RangeError("Iron Condor configuration must match the engine receipt.");
    if (
      input.result.entry.status === "opened" &&
      (input.configuration.profitTargetPercent !== input.result.entry.profitTargetPercent ||
        input.configuration.stopLossPercent !== input.result.entry.stopLossPercent)
    ) {
      throw new RangeError("Iron Condor configuration must match the engine receipt.");
    }
    if (
      input.result.exit &&
      input.result.exit.series !== null &&
      input.result.exit.series !== input.configuration.series
    )
      throw new RangeError("Iron Condor configuration must match the engine receipt.");
  }
}
function recordBase(input: CreateRunRecordInput) {
  const parsedSavedAt = Date.parse(input.savedAt);
  if (
    !nonBlank(input.runId) ||
    !nonBlank(input.engineVersion) ||
    Number.isNaN(parsedSavedAt) ||
    new Date(parsedSavedAt).toISOString() !== input.savedAt
  ) {
    throw new RangeError("Run ID, save time, and engine version must be valid.");
  }
  assertIdentity(input);
  assertConfiguration(input);
  return {
    recordVersion: RUN_RECORD_VERSION,
    runId: input.runId,
    savedAt: input.savedAt,
    engineVersion: input.engineVersion,
    dataset: {
      datasetId: input.dataset.datasetId,
      contentDigest: input.dataset.contentDigest,
      provenance: input.dataset.provenance,
      coverage: input.dataset.coverage,
      report: input.coverage,
    },
  } as const;
}

function createEquityRecord(
  input: Extract<CreateRunRecordInput, { strategy: "equity-ema" }>,
): RunRecordV1 {
  const { result } = input;
  const completed = result.status === "completed";
  const fills = completed ? result.fills : [];
  const configuration = {
    symbol: input.configuration.symbol,
    interval: input.configuration.interval,
    allocationPaise: input.configuration.allocationPaise,
  };
  return {
    ...recordBase(input),
    strategy: { kind: input.strategy, version: "equity-ema-20-50-v1", configuration },
    completionState: completed ? "completed" : "blocked",
    events: completed ? result.signals.map(asAuditValue) : [asAuditValue(result)],
    fills,
    fees: { brokeragePaise: fills.reduce((total, fill) => total + fill.brokeragePaise, 0n) },
    summary: {
      fillCount: fills.length,
      grossPnlPaise: completed ? result.realizedGrossPnlPaise : 0n,
      netPnlPaise: completed ? result.realizedNetPnlPaise : 0n,
    },
    receipt: { configuration, result: asAuditValue(result) },
  };
}
function createCondorRecord(
  input: Extract<CreateRunRecordInput, { strategy: "iron-condor" }>,
): RunRecordV1 {
  const { result } = input;
  const closed = result.exit?.status === "closed" ? result.exit : undefined;
  const fills =
    closed?.fills ?? (result.entry.status === "opened" ? result.entry.opening.fills : []);
  const completionState: RunCompletionState = closed
    ? "completed"
    : result.exit?.status === "unresolved"
      ? "unresolved"
      : result.entry.status === "opened"
        ? "opened"
        : result.entry.status;
  const configuration = {
    expiryDate: input.configuration.expiryDate,
    series: input.configuration.series,
    profitTargetPercent: input.configuration.profitTargetPercent,
    stopLossPercent: input.configuration.stopLossPercent,
  };
  return {
    ...recordBase(input),
    strategy: { kind: input.strategy, version: result.strategyVersion, configuration },
    completionState,
    events: [
      asAuditValue(result.sessions),
      asAuditValue(result.entry),
      ...(result.exit ? [asAuditValue(result.exit)] : []),
    ],
    fills,
    fees: { brokeragePaise: fills.reduce((total, fill) => total + fill.brokeragePaise, 0n) },
    summary: {
      fillCount: fills.length,
      grossPnlPaise: closed?.grossPnlPaise ?? 0n,
      netPnlPaise: closed?.netPnlPaise ?? 0n,
    },
    receipt: { configuration, result: asAuditValue(result) },
  };
}
export function createRunRecord(input: CreateRunRecordInput): RunRecordV1 {
  return validateRunRecord(
    input.strategy === "equity-ema" ? createEquityRecord(input) : createCondorRecord(input),
  );
}

function validateCoverage(dataset: UnknownRecord): void {
  const provenance = dataset.provenance;
  const coverage = dataset.coverage;
  const report = dataset.report;
  if (
    !isPlainObject(provenance) ||
    !isPlainObject(coverage) ||
    !isPlainObject(report) ||
    !isPlainObject(report.counts)
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Run record coverage metadata is invalid.");
  }
  const counts = report.counts;
  assertOnlyKeys(
    dataset,
    ["datasetId", "contentDigest", "provenance", "coverage", "report"],
    "dataset",
  );
  assertOnlyKeys(provenance, ["kind", "source", "usageRights"], "dataset.provenance");
  assertOnlyKeys(coverage, ["from", "through"], "dataset.coverage");
  assertOnlyKeys(
    report,
    ["schemaVersion", "datasetId", "coverage", "provenanceKind", "counts", "diagnostics"],
    "dataset.report",
  );
  const countKeys = [
    "calendarDays",
    "openSessions",
    "closedSessions",
    "optionContracts",
    "optionSnapshots",
    "optionQuotes",
    "equityBars",
    "equityStreams",
  ];
  assertOnlyKeys(counts, countKeys, "dataset.report.counts");
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const validDate = (candidate: unknown): candidate is string => {
    if (typeof candidate !== "string" || !datePattern.test(candidate)) return false;
    const parsed = new Date(`${candidate}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === candidate;
  };
  const diagnosticsValid =
    Array.isArray(report.diagnostics) &&
    report.diagnostics.every((diagnostic) => {
      if (!isPlainObject(diagnostic)) return false;
      assertOnlyKeys(diagnostic, ["code", "path", "message", "sourceRef"], "diagnostic");
      return (
        diagnostic.code === "MISSING_EQUITY_BAR" &&
        nonBlank(diagnostic.path) &&
        nonBlank(diagnostic.message) &&
        (diagnostic.sourceRef === undefined || nonBlank(diagnostic.sourceRef))
      );
    });
  if (
    !nonBlank(dataset.datasetId) ||
    !nonBlank(dataset.contentDigest) ||
    !["synthetic", "manual", "imported"].includes(String(provenance.kind)) ||
    !nonBlank(provenance.source) ||
    !nonBlank(provenance.usageRights) ||
    !validDate(coverage.from) ||
    !validDate(coverage.through) ||
    coverage.from > coverage.through ||
    report.schemaVersion !== "1" ||
    report.datasetId !== dataset.datasetId ||
    report.provenanceKind !== provenance.kind ||
    !sameValue(report.coverage, coverage) ||
    !diagnosticsValid ||
    countKeys.some((key) => !Number.isSafeInteger(counts[key]) || Number(counts[key]) < 0) ||
    counts.calendarDays !== Number(counts.openSessions) + Number(counts.closedSessions) ||
    Number(counts.equityStreams) > Number(counts.equityBars)
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Run record coverage report does not reconcile.");
  }
}
function basicFillArray(value: unknown): value is LedgerFill[] {
  return (
    Array.isArray(value) &&
    value.every((fill) => {
      if (
        !isPlainObject(fill) ||
        (fill.fillKind !== "direct" && fill.fillKind !== "option") ||
        typeof fill.brokeragePaise !== "bigint"
      )
        return false;
      const common = [
        "orderId",
        "instrumentId",
        "observedAt",
        "quantity",
        "side",
        "adjustmentClamped",
        "brokeragePaise",
        "fillKind",
        "fillPricePaise",
        "grossCashPaise",
        "netCashPaise",
        "sourcePricePaise",
      ];
      assertOnlyKeys(
        fill,
        fill.fillKind === "direct"
          ? [...common, "pricePaise"]
          : [...common, "askPaise", "bidPaise", "phase", "tickPaise", "adverseBasisPoints"],
        "fill",
      );
      return true;
    })
  );
}
function ledgerFor(fills: LedgerFill[]) {
  try {
    return summarizeFillLedger(fills);
  } catch {
    throw new RunRecordError("CORRUPT_RECORD", "Run record contains an inconsistent fill ledger.");
  }
}

function sameInstant(left: unknown, right: unknown): boolean {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const leftEpoch = Date.parse(left);
  const rightEpoch = Date.parse(right);
  return !Number.isNaN(leftEpoch) && leftEpoch === rightEpoch;
}

function validEquitySignal(signal: UnknownRecord): boolean {
  const baseValid =
    (signal.kind === "enter-long" || signal.kind === "exit-long") &&
    ["filled", "ignored", "skipped", "unfilled"].includes(String(signal.status)) &&
    nonBlank(signal.signalBarId) &&
    nonBlank(signal.signalCloseTime) &&
    typeof signal.signalClosePaise === "bigint" &&
    typeof signal.previousEma20 === "number" &&
    Number.isFinite(signal.previousEma20) &&
    typeof signal.previousEma50 === "number" &&
    Number.isFinite(signal.previousEma50) &&
    typeof signal.currentEma20 === "number" &&
    Number.isFinite(signal.currentEma20) &&
    typeof signal.currentEma50 === "number" &&
    Number.isFinite(signal.currentEma50) &&
    (signal.expectedFillTime === null || nonBlank(signal.expectedFillTime)) &&
    nonBlank(signal.signalSourceRef);
  if (!baseValid) return false;
  if (signal.status === "filled") {
    const fills = [signal.fill];
    if (!basicFillArray(fills)) return false;
    const fill = fills[0];
    if (!fill) return false;
    return (
      signal.reason === undefined &&
      nonBlank(signal.fillBarId) &&
      nonBlank(signal.fillSourceRef) &&
      typeof signal.observedOpenPaise === "bigint" &&
      fill.fillKind === "direct" &&
      sameInstant(signal.expectedFillTime, fill.observedAt)
    );
  }
  if (signal.status === "skipped") {
    return (
      signal.reason === "INSUFFICIENT_ALLOCATION" &&
      nonBlank(signal.fillBarId) &&
      nonBlank(signal.fillSourceRef) &&
      typeof signal.observedOpenPaise === "bigint" &&
      signal.fill === undefined
    );
  }
  const hasNoFillEvidence =
    signal.fill === undefined &&
    signal.fillBarId === undefined &&
    signal.fillSourceRef === undefined &&
    signal.observedOpenPaise === undefined;
  if (signal.status === "ignored") return signal.reason === "ALREADY_FLAT" && hasNoFillEvidence;
  return signal.reason === "MISSING_EXPECTED_OPEN" && hasNoFillEvidence;
}

function validateEquityReceipt(record: RunRecordV1, result: UnknownRecord): void {
  if (result.status === "blocked") {
    throw new RunRecordError(
      "CORRUPT_RECORD",
      "Blocked equity outcomes do not contain verifiable replay settings.",
    );
  }
  assertOnlyKeys(
    result,
    [
      "status",
      "strategyVersion",
      "datasetId",
      "contentDigest",
      "symbol",
      "interval",
      "allocationPaise",
      "brokeragePaise",
      "indicators",
      "signals",
      "fills",
      "completedTrades",
      "openPosition",
      "realizedGrossPnlPaise",
      "realizedBrokeragePaise",
      "realizedNetPnlPaise",
    ],
    "receipt.result",
  );
  if (Array.isArray(result.indicators)) {
    for (const indicator of result.indicators) {
      if (!isPlainObject(indicator)) {
        throw new RunRecordError("CORRUPT_RECORD", "Equity indicator receipt is invalid.");
      }
      assertOnlyKeys(
        indicator,
        ["barId", "closeTime", "closePaise", "sourceRef", "ema20", "ema50"],
        "receipt.result.indicators[]",
      );
      if (
        !nonBlank(indicator.barId) ||
        !nonBlank(indicator.closeTime) ||
        typeof indicator.closePaise !== "bigint" ||
        !nonBlank(indicator.sourceRef) ||
        (indicator.ema20 !== undefined && typeof indicator.ema20 !== "number") ||
        (indicator.ema50 !== undefined && typeof indicator.ema50 !== "number")
      )
        throw new RunRecordError("CORRUPT_RECORD", "Equity indicator receipt is invalid.");
    }
  }
  if (Array.isArray(result.signals)) {
    for (const signal of result.signals) {
      if (!isPlainObject(signal)) {
        throw new RunRecordError("CORRUPT_RECORD", "Equity signal receipt is invalid.");
      }
      assertOnlyKeys(
        signal,
        [
          "kind",
          "status",
          "reason",
          "signalBarId",
          "signalCloseTime",
          "signalClosePaise",
          "previousEma20",
          "previousEma50",
          "currentEma20",
          "currentEma50",
          "expectedFillTime",
          "fillBarId",
          "fillSourceRef",
          "fill",
          "observedOpenPaise",
          "signalSourceRef",
        ],
        "receipt.result.signals[]",
      );
      if (!validEquitySignal(signal))
        throw new RunRecordError("CORRUPT_RECORD", "Equity signal receipt is invalid.");
    }
  }
  if (
    result.status !== "completed" ||
    result.strategyVersion !== record.strategy.version ||
    result.datasetId !== record.dataset.datasetId ||
    result.contentDigest !== record.dataset.contentDigest ||
    result.symbol !== record.strategy.configuration.symbol ||
    result.interval !== record.strategy.configuration.interval ||
    result.allocationPaise !== record.strategy.configuration.allocationPaise ||
    typeof result.allocationPaise !== "bigint" ||
    typeof result.brokeragePaise !== "bigint" ||
    !Array.isArray(result.indicators) ||
    !Array.isArray(result.signals) ||
    !basicFillArray(result.fills) ||
    !Array.isArray(result.completedTrades) ||
    record.completionState !== "completed" ||
    !sameValue(record.events, result.signals) ||
    !sameValue(record.fills, result.fills)
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Completed equity receipt does not reconcile.");
  }
  const filledSignals = new Map<string, UnknownRecord>();
  for (const signal of result.signals) {
    if (!isPlainObject(signal) || signal.status !== "filled" || !isPlainObject(signal.fill))
      continue;
    const orderId = String(signal.fill.orderId);
    if (filledSignals.has(orderId))
      throw new RunRecordError("CORRUPT_RECORD", "Equity signals duplicate a fill.");
    filledSignals.set(orderId, signal);
  }
  if (
    filledSignals.size !== record.fills.length ||
    record.fills.some((fill) => {
      const signal = filledSignals.get(fill.orderId);
      return (
        !signal ||
        !isPlainObject(signal.fill) ||
        !sameInstant(signal.expectedFillTime, fill.observedAt) ||
        !sameValue(signal.fill, fill)
      );
    })
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Equity signals do not reconcile to fills.");
  }
  if (record.fills.some((fill) => fill.brokeragePaise !== result.brokeragePaise)) {
    throw new RunRecordError("CORRUPT_RECORD", "Equity brokerage assumption does not match fills.");
  }
  let grossPnlPaise = 0n;
  let netPnlPaise = 0n;
  let brokeragePaise = 0n;
  const unclaimedFills = new Map(record.fills.map((fill) => [fill.orderId, fill]));
  for (const trade of result.completedTrades) {
    if (!isPlainObject(trade) || !basicFillArray([trade.entry, trade.exit]))
      throw new RunRecordError("CORRUPT_RECORD", "Equity trade receipt is invalid.");
    assertOnlyKeys(
      trade,
      ["entry", "exit", "quantity", "grossPnlPaise", "brokeragePaise", "netPnlPaise"],
      "receipt.result.completedTrades[]",
    );
    const ledger = ledgerFor([trade.entry as LedgerFill, trade.exit as LedgerFill]);
    const entry = trade.entry as LedgerFill;
    const exit = trade.exit as LedgerFill;
    if (
      entry.fillKind !== "direct" ||
      exit.fillKind !== "direct" ||
      entry.side !== "buy" ||
      exit.side !== "sell" ||
      entry.instrumentId !== record.strategy.configuration.symbol ||
      exit.instrumentId !== entry.instrumentId ||
      entry.quantity !== exit.quantity ||
      trade.quantity !== entry.quantity ||
      Date.parse(entry.observedAt) >= Date.parse(exit.observedAt) ||
      entry.orderId === exit.orderId ||
      !sameValue(unclaimedFills.get(entry.orderId), entry) ||
      !sameValue(unclaimedFills.get(exit.orderId), exit) ||
      trade.grossPnlPaise !== ledger.grossCashPaise ||
      trade.brokeragePaise !== ledger.brokeragePaise ||
      trade.netPnlPaise !== ledger.netCashPaise
    ) {
      throw new RunRecordError("CORRUPT_RECORD", "Equity trade ledger does not reconcile.");
    }
    unclaimedFills.delete(entry.orderId);
    unclaimedFills.delete(exit.orderId);
    grossPnlPaise += ledger.grossCashPaise;
    netPnlPaise += ledger.netCashPaise;
    brokeragePaise += ledger.brokeragePaise;
  }
  if (result.openPosition === null) {
    if (unclaimedFills.size !== 0) {
      throw new RunRecordError("CORRUPT_RECORD", "Equity fills are not owned by a trade.");
    }
  } else {
    if (
      !isPlainObject(result.openPosition) ||
      !isPlainObject(result.openPosition.entry) ||
      typeof result.openPosition.quantity !== "number" ||
      !isPlainObject(result.openPosition.entry) ||
      result.openPosition.entry.side !== "buy" ||
      result.openPosition.entry.fillKind !== "direct" ||
      result.openPosition.entry.instrumentId !== record.strategy.configuration.symbol ||
      result.openPosition.entry.quantity !== result.openPosition.quantity ||
      unclaimedFills.size !== 1 ||
      !sameValue(
        unclaimedFills.get(String(result.openPosition.entry.orderId)),
        result.openPosition.entry,
      )
    ) {
      throw new RunRecordError("CORRUPT_RECORD", "Open equity position does not own its fill.");
    }
    assertOnlyKeys(result.openPosition, ["entry", "quantity"], "receipt.result.openPosition");
  }
  if (
    result.realizedGrossPnlPaise !== grossPnlPaise ||
    result.realizedBrokeragePaise !== brokeragePaise ||
    result.realizedNetPnlPaise !== netPnlPaise ||
    record.summary.grossPnlPaise !== grossPnlPaise ||
    record.summary.netPnlPaise !== netPnlPaise
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Equity realized P&L does not reconcile.");
  }
}

function dateOrdinal(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
    ? Math.floor(parsed / 86_400_000)
    : undefined;
}

function validateSession(
  value: unknown,
  path: string,
  requestedDte?: 4 | 14,
  expiryDate?: unknown,
): value is UnknownRecord {
  if (!isPlainObject(value)) return false;
  assertOnlyKeys(
    value,
    [
      "actualDte",
      "blockingDate",
      "expiryDate",
      "outcome",
      "requestedDte",
      "resolvedDate",
      "rolled",
      "status",
      "targetDate",
    ],
    path,
  );
  const expiryOrdinal = dateOrdinal(value.expiryDate);
  const targetOrdinal = dateOrdinal(value.targetDate);
  const common =
    nonBlank(value.expiryDate) &&
    expiryOrdinal !== undefined &&
    (requestedDte === undefined
      ? Number.isSafeInteger(value.requestedDte)
      : value.requestedDte === requestedDte) &&
    (expiryDate === undefined || value.expiryDate === expiryDate) &&
    targetOrdinal !== undefined &&
    expiryOrdinal - Number(value.requestedDte) === targetOrdinal &&
    typeof value.rolled === "boolean";
  if (!common) return false;
  if (value.status === "resolved") {
    const resolvedOrdinal = dateOrdinal(value.resolvedDate);
    return (
      Number.isSafeInteger(value.actualDte) &&
      Number(value.actualDte) >= 0 &&
      resolvedOrdinal !== undefined &&
      expiryOrdinal - Number(value.actualDte) === resolvedOrdinal &&
      value.outcome === "continue" &&
      value.blockingDate === undefined
    );
  }
  if (value.status === "unknown-coverage") {
    return (
      value.actualDte === null &&
      value.resolvedDate === null &&
      (value.outcome === "skip" || value.outcome === "unresolved") &&
      nonBlank(value.blockingDate)
    );
  }
  return (
    value.status === "no-fallback" &&
    value.actualDte === null &&
    value.resolvedDate === null &&
    (value.outcome === "skip" || value.outcome === "unresolved") &&
    value.blockingDate === undefined
  );
}

type ValidatedBasket = UnknownRecord & {
  readonly configuration: UnknownRecord & {
    readonly adverseBasisPoints: bigint;
    readonly brokeragePaise: bigint;
  };
  readonly fills: LedgerFill[];
  readonly phase: "entry" | "exit";
};

function validateBasket(value: unknown, expectedPhase: "entry" | "exit"): value is ValidatedBasket {
  if (!isPlainObject(value)) return false;
  assertOnlyKeys(value, ["configuration", "fills", "phase"], "receipt.result.basket");
  if (!isPlainObject(value.configuration)) return false;
  assertOnlyKeys(
    value.configuration,
    ["adverseBasisPoints", "brokeragePaise"],
    "receipt.result.basket.configuration",
  );
  const adverseBasisPoints = value.configuration.adverseBasisPoints;
  const brokeragePaise = value.configuration.brokeragePaise;
  if (
    value.phase === expectedPhase &&
    typeof adverseBasisPoints === "bigint" &&
    typeof brokeragePaise === "bigint" &&
    basicFillArray(value.fills) &&
    value.fills.length === 4 &&
    value.fills.every(
      (fill) =>
        fill.fillKind === "option" &&
        fill.phase === expectedPhase &&
        fill.adverseBasisPoints === adverseBasisPoints &&
        fill.brokeragePaise === brokeragePaise,
    )
  ) {
    const fills = value.fills;
    const observedAt = fills[0]?.observedAt;
    const quantity = fills[0]?.quantity;
    return (
      nonBlank(observedAt) &&
      Number.isSafeInteger(quantity) &&
      Number(quantity) > 0 &&
      fills.every(
        (fill) => sameInstant(fill.observedAt, observedAt) && fill.quantity === quantity,
      ) &&
      fills.filter((fill) => fill.side === "buy").length === 2 &&
      fills.filter((fill) => fill.side === "sell").length === 2 &&
      new Set(fills.map((fill) => fill.instrumentId)).size === 4
    );
  }
  return false;
}

function validateCondorDetails(entry: UnknownRecord, exit: UnknownRecord | null): void {
  if (!Array.isArray(entry.candidateSkips))
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor candidate skips are invalid.");
  for (const skip of entry.candidateSkips) {
    if (!isPlainObject(skip))
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor candidate skip is invalid.");
    assertOnlyKeys(
      skip,
      ["snapshotId", "observedAt", "reason", "role", "contractId", "right", "strikePaise"],
      "receipt.result.entry.candidateSkips[]",
    );
    if (
      !nonBlank(skip.snapshotId) ||
      !nonBlank(skip.observedAt) ||
      ![
        "MISSING_UNDERLYING_SPOT",
        "NO_LISTED_ATM_STRIKE",
        "MISSING_REQUIRED_CONTRACT",
        "MIXED_LOT_SIZE",
        "MISSING_REQUIRED_QUOTE",
        "UNUSABLE_QUOTE",
        "NON_POSITIVE_MODELED_CREDIT",
      ].includes(String(skip.reason))
    )
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor candidate skip is invalid.");
  }
  if (entry.status === "opened") {
    if (!Array.isArray(entry.selectedLegs) || entry.selectedLegs.length !== 4)
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor selected legs are invalid.");
    for (const leg of entry.selectedLegs) {
      if (!isPlainObject(leg))
        throw new RunRecordError("CORRUPT_RECORD", "Iron Condor selected leg is invalid.");
      assertOnlyKeys(
        leg,
        ["contractId", "role", "side", "strikePaise"],
        "receipt.result.entry.selectedLegs[]",
      );
      if (
        !nonBlank(leg.contractId) ||
        !["long-put", "short-put", "short-call", "long-call"].includes(String(leg.role)) ||
        !["buy", "sell"].includes(String(leg.side)) ||
        typeof leg.strikePaise !== "bigint" ||
        leg.strikePaise <= 0n
      )
        throw new RunRecordError("CORRUPT_RECORD", "Iron Condor selected leg is invalid.");
    }
    if (
      new Set(entry.selectedLegs.map((leg) => (leg as UnknownRecord).role)).size !== 4 ||
      new Set(entry.selectedLegs.map((leg) => (leg as UnknownRecord).contractId)).size !== 4
    )
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor selected legs are invalid.");
    const strikes = new Map(
      entry.selectedLegs.map((leg) => {
        const selected = leg as UnknownRecord;
        return [String(selected.role), selected.strikePaise as bigint] as const;
      }),
    );
    if (
      !(
        (strikes.get("long-put") ?? 0n) < (strikes.get("short-put") ?? 0n) &&
        (strikes.get("short-put") ?? 0n) < (strikes.get("short-call") ?? 0n) &&
        (strikes.get("short-call") ?? 0n) < (strikes.get("long-call") ?? 0n)
      )
    )
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor selected strikes are invalid.");
  } else if (entry.status === "blocked") {
    if (!Array.isArray(entry.issues) || entry.issues.length === 0)
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor setting issues are invalid.");
    for (const issue of entry.issues) {
      if (!isPlainObject(issue))
        throw new RunRecordError("CORRUPT_RECORD", "Iron Condor setting issue is invalid.");
      assertOnlyKeys(issue, ["code", "field", "message"], "receipt.result.entry.issues[]");
      if (
        !["INVALID_PROFIT_TARGET_PERCENT", "INVALID_STOP_LOSS_PERCENT"].includes(
          String(issue.code),
        ) ||
        !["profitTargetPercent", "stopLossPercent"].includes(String(issue.field)) ||
        !nonBlank(issue.message)
      )
        throw new RunRecordError("CORRUPT_RECORD", "Iron Condor setting issue is invalid.");
    }
  } else if (
    entry.status === "skipped" &&
    ![
      "OPEN_POSITION",
      "ENTRY_SESSION_UNAVAILABLE",
      "NO_ELIGIBLE_SNAPSHOT",
      "NO_VALID_ENTRY",
    ].includes(String(entry.reason))
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor skip reason is invalid.");
  }
  if (exit) {
    if (!Array.isArray(exit.candidateSkips))
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor exit skips are invalid.");
    for (const skip of exit.candidateSkips) {
      if (!isPlainObject(skip))
        throw new RunRecordError("CORRUPT_RECORD", "Iron Condor exit skip is invalid.");
      assertOnlyKeys(
        skip,
        ["snapshotId", "observedAt", "reason", "contractId"],
        "receipt.result.exit.candidateSkips[]",
      );
      if (
        !nonBlank(skip.snapshotId) ||
        !nonBlank(skip.observedAt) ||
        !["MISSING_HELD_QUOTE", "UNUSABLE_HELD_QUOTE"].includes(String(skip.reason))
      )
        throw new RunRecordError("CORRUPT_RECORD", "Iron Condor exit skip is invalid.");
    }
  }
}

function selectedLegsMatchOpening(entry: UnknownRecord, opening: ValidatedBasket): boolean {
  if (!Array.isArray(entry.selectedLegs)) return false;
  const openingByInstrument = new Map(opening.fills.map((fill) => [fill.instrumentId, fill]));
  const expectedSideByRole: Record<string, string> = {
    "long-put": "buy",
    "short-put": "sell",
    "short-call": "sell",
    "long-call": "buy",
  };
  return entry.selectedLegs.every((candidate) => {
    if (!isPlainObject(candidate)) return false;
    const fill = openingByInstrument.get(String(candidate.contractId));
    return (
      Boolean(fill) &&
      fill?.side === candidate.side &&
      candidate.side === expectedSideByRole[String(candidate.role)]
    );
  });
}

function validateCondorReceipt(record: RunRecordV1, result: UnknownRecord): void {
  const sessions = result.sessions;
  const entry = result.entry;
  const exit = result.exit;
  assertOnlyKeys(
    result,
    ["strategyVersion", "datasetId", "contentDigest", "settings", "sessions", "entry", "exit"],
    "receipt.result",
  );
  if (!isPlainObject(entry)) {
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor entry receipt is invalid.");
  }
  if (entry.status === "opened") {
    assertOnlyKeys(
      entry,
      [
        "status",
        "entrySnapshotId",
        "entryObservedAt",
        "entrySession",
        "atmStrikePaise",
        "initialGrossCreditPaise",
        "selectedLegs",
        "opening",
        "profitTargetPercent",
        "stopLossPercent",
        "candidateSkips",
      ],
      "receipt.result.entry",
    );
  } else if (entry.status === "skipped") {
    assertOnlyKeys(entry, ["status", "reason", "candidateSkips"], "receipt.result.entry");
  } else if (entry.status === "blocked") {
    assertOnlyKeys(entry, ["status", "issues", "candidateSkips"], "receipt.result.entry");
  } else {
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor entry status is invalid.");
  }
  if (isPlainObject(exit)) {
    if (exit.status === "closed") {
      assertOnlyKeys(
        exit,
        [
          "status",
          "reasons",
          "snapshotId",
          "observedAt",
          "initialGrossCreditPaise",
          "exitGrossCashPaise",
          "grossPnlPaise",
          "brokeragePaise",
          "netPnlPaise",
          "fillCount",
          "fills",
          "entryDecision",
          "exitExecution",
          "exitSession",
          "series",
          "candidateSkips",
          "cohortHalted",
        ],
        "receipt.result.exit",
      );
    } else if (exit.status === "unresolved") {
      assertOnlyKeys(
        exit,
        [
          "status",
          "reason",
          "exitSession",
          "heldPosition",
          "entryDecision",
          "series",
          "candidateSkips",
          "cohortHalted",
        ],
        "receipt.result.exit",
      );
    } else {
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor exit status is invalid.");
    }
  }
  if (
    !isPlainObject(sessions) ||
    !validateSession(
      sessions.entry,
      "receipt.result.sessions.entry",
      14,
      record.strategy.configuration.expiryDate,
    ) ||
    !validateSession(
      sessions.exit,
      "receipt.result.sessions.exit",
      4,
      record.strategy.configuration.expiryDate,
    )
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor sessions are invalid.");
  }
  assertOnlyKeys(sessions, ["entry", "exit"], "receipt.result.sessions");
  validateCondorDetails(entry, isPlainObject(exit) ? exit : null);
  if (
    result.strategyVersion !== record.strategy.version ||
    result.datasetId !== record.dataset.datasetId ||
    result.contentDigest !== record.dataset.contentDigest ||
    !isPlainObject(result.settings) ||
    !sameValue(result.settings, record.strategy.configuration) ||
    (exit !== null && !isPlainObject(exit)) ||
    record.strategy.configuration.expiryDate !== sessions.entry.expiryDate
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor receipt metadata does not reconcile.");
  }
  if (!sameValue(record.events, [sessions, entry, ...(exit ? [exit] : [])]))
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor events do not match its receipt.");
  if (
    entry.status === "opened" &&
    (entry.profitTargetPercent !== record.strategy.configuration.profitTargetPercent ||
      entry.stopLossPercent !== record.strategy.configuration.stopLossPercent ||
      !positiveDecimal(entry.profitTargetPercent) ||
      !positiveDecimal(entry.stopLossPercent) ||
      !validateSession(
        entry.entrySession,
        "receipt.result.entry.entrySession",
        14,
        record.strategy.configuration.expiryDate,
      ) ||
      !sameValue(entry.entrySession, sessions.entry) ||
      !validateBasket(entry.opening, "entry"))
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor entry receipt does not reconcile.");
  }
  if (
    exit &&
    ((exit.status === "closed" && exit.series !== record.strategy.configuration.series) ||
      (exit.status === "unresolved" &&
        exit.series !== null &&
        exit.series !== record.strategy.configuration.series))
  )
    throw new RunRecordError("CORRUPT_RECORD", "Iron Condor series does not match its receipt.");
  if (exit && !sameValue(exit.exitSession, sessions.exit))
    throw new RunRecordError(
      "CORRUPT_RECORD",
      "Iron Condor exit session does not match its receipt.",
    );
  if (exit?.status === "closed") {
    const opening = entry.opening;
    const exitExecution = exit.exitExecution;
    if (
      record.completionState !== "completed" ||
      entry.status !== "opened" ||
      !validateBasket(opening, "entry") ||
      opening.fills.length !== 4 ||
      !validateBasket(exitExecution, "exit") ||
      exitExecution.fills.length !== 4 ||
      !basicFillArray(exit.fills) ||
      exit.fills.length !== 8 ||
      exit.fillCount !== 8 ||
      !Array.isArray(exit.reasons) ||
      exit.reasons.length === 0 ||
      exit.reasons.some(
        (reason) => !["profit-target", "stop-loss", "scheduled-exit"].includes(String(reason)),
      ) ||
      exit.cohortHalted !== false ||
      !sameValue(record.fills, exit.fills) ||
      !sameValue(exit.entryDecision, entry) ||
      !sameValue(exit.fills.slice(0, 4), opening.fills) ||
      !sameValue(exit.fills.slice(4), exitExecution.fills)
    )
      throw new RunRecordError("CORRUPT_RECORD", "Closed Iron Condor receipt is incomplete.");
    const openingByInstrument = new Map(opening.fills.map((fill) => [fill.instrumentId, fill]));
    const exitInstruments = new Set(exitExecution.fills.map((fill) => fill.instrumentId));
    if (
      openingByInstrument.size !== 4 ||
      exitInstruments.size !== 4 ||
      !selectedLegsMatchOpening(entry, opening) ||
      !sameInstant(opening.fills[0]?.observedAt, entry.entryObservedAt) ||
      !sameInstant(exitExecution.fills[0]?.observedAt, exit.observedAt) ||
      Date.parse(String(opening.fills[0]?.observedAt)) >=
        Date.parse(String(exitExecution.fills[0]?.observedAt)) ||
      exitExecution.fills.some((fill) => {
        const opened = openingByInstrument.get(fill.instrumentId);
        return !opened || opened.quantity !== fill.quantity || opened.side === fill.side;
      })
    ) {
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor exit does not reverse its basket.");
    }
    const openingLedger = ledgerFor(opening.fills);
    const exitLedger = ledgerFor(exitExecution.fills);
    const ledger = ledgerFor(exit.fills);
    if (
      openingLedger.grossCashPaise <= 0n ||
      openingLedger.openPositions.length !== 4 ||
      exitLedger.openPositions.length !== 4 ||
      ledger.openPositions.length !== 0 ||
      entry.initialGrossCreditPaise !== openingLedger.grossCashPaise ||
      exit.initialGrossCreditPaise !== openingLedger.grossCashPaise ||
      exit.exitGrossCashPaise !== exitLedger.grossCashPaise ||
      exit.grossPnlPaise !== ledger.grossCashPaise ||
      exit.brokeragePaise !== ledger.brokeragePaise ||
      exit.netPnlPaise !== ledger.netCashPaise ||
      record.summary.grossPnlPaise !== ledger.grossCashPaise ||
      record.summary.netPnlPaise !== ledger.netCashPaise
    ) {
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor P&L does not reconcile.");
    }
    return;
  }
  const expectedState = exit?.status === "unresolved" ? "unresolved" : entry.status;
  const expectedFills =
    entry.status === "opened" && isPlainObject(entry.opening) ? entry.opening.fills : [];
  const openLedger = basicFillArray(expectedFills) ? ledgerFor(expectedFills) : undefined;
  if (
    (exit?.status === "unresolved" &&
      (entry.status !== "opened" ||
        ![
          "EXIT_SESSION_UNAVAILABLE",
          "INVALID_EXIT_SETTINGS",
          "INVALID_HELD_POSITION",
          "NO_COMPLETE_EXIT",
        ].includes(String(exit.reason)) ||
        exit.cohortHalted !== true ||
        !sameValue(exit.entryDecision, entry) ||
        !sameValue(exit.heldPosition, entry.opening))) ||
    record.completionState !== expectedState ||
    !basicFillArray(expectedFills) ||
    (entry.status === "opened" && expectedFills.length !== 4) ||
    (entry.status === "opened" &&
      (!validateBasket(entry.opening, "entry") ||
        !openLedger ||
        openLedger.grossCashPaise <= 0n ||
        entry.initialGrossCreditPaise !== openLedger.grossCashPaise ||
        !selectedLegsMatchOpening(entry, entry.opening))) ||
    !sameValue(record.fills, expectedFills) ||
    record.summary.grossPnlPaise !== 0n ||
    record.summary.netPnlPaise !== 0n
  ) {
    throw new RunRecordError("CORRUPT_RECORD", "Open Iron Condor receipt does not reconcile.");
  }
}

export function validateRunRecord(value: unknown): RunRecordV1 {
  if (!isPlainObject(value))
    throw new RunRecordError("CORRUPT_RECORD", "Stored run is not an object.");
  if (value.recordVersion !== RUN_RECORD_VERSION) {
    if (typeof value.recordVersion === "number")
      throw new RunRecordError(
        "UNSUPPORTED_VERSION",
        `Unsupported run record version: ${value.recordVersion}.`,
      );
    throw new RunRecordError("CORRUPT_RECORD", "Run record version is missing.");
  }
  assertAuditValue(value, "record");
  assertOnlyKeys(
    value,
    [
      "recordVersion",
      "runId",
      "savedAt",
      "engineVersion",
      "dataset",
      "strategy",
      "completionState",
      "events",
      "fills",
      "fees",
      "summary",
      "receipt",
    ],
    "record",
  );
  const { dataset, strategy, fees, summary, receipt } = value;
  if (!isPlainObject(receipt)) {
    throw new RunRecordError("CORRUPT_RECORD", "Run record receipt is missing or invalid.");
  }
  if (
    !nonBlank(value.runId) ||
    !nonBlank(value.savedAt) ||
    Number.isNaN(Date.parse(value.savedAt)) ||
    new Date(value.savedAt).toISOString() !== value.savedAt ||
    !nonBlank(value.engineVersion) ||
    !isPlainObject(dataset) ||
    !isPlainObject(strategy) ||
    (strategy.kind !== "equity-ema" && strategy.kind !== "iron-condor") ||
    !nonBlank(strategy.version) ||
    !isPlainObject(strategy.configuration) ||
    !["blocked", "completed", "opened", "skipped", "unresolved"].includes(
      String(value.completionState),
    ) ||
    !Array.isArray(value.events) ||
    !basicFillArray(value.fills) ||
    !isPlainObject(fees) ||
    typeof fees.brokeragePaise !== "bigint" ||
    !isPlainObject(summary) ||
    !Number.isSafeInteger(summary.fillCount) ||
    typeof summary.grossPnlPaise !== "bigint" ||
    typeof summary.netPnlPaise !== "bigint" ||
    !isPlainObject(receipt.configuration) ||
    !isPlainObject(receipt.result)
  ) {
    throw new RunRecordError(
      "CORRUPT_RECORD",
      "Run record is missing required fields or field types.",
    );
  }
  assertOnlyKeys(strategy, ["kind", "version", "configuration"], "strategy");
  assertOnlyKeys(fees, ["brokeragePaise"], "fees");
  assertOnlyKeys(summary, ["fillCount", "grossPnlPaise", "netPnlPaise"], "summary");
  assertOnlyKeys(receipt, ["configuration", "result"], "receipt");
  if (strategy.kind === "equity-ema") {
    assertOnlyKeys(
      strategy.configuration,
      ["symbol", "interval", "allocationPaise"],
      "strategy.configuration",
    );
    if (
      !nonBlank(strategy.configuration.symbol) ||
      !["5m", "15m", "1h", "1d"].includes(String(strategy.configuration.interval)) ||
      typeof strategy.configuration.allocationPaise !== "bigint" ||
      strategy.configuration.allocationPaise <= 0n
    ) {
      throw new RunRecordError("CORRUPT_RECORD", "Equity configuration is invalid.");
    }
  } else {
    assertOnlyKeys(
      strategy.configuration,
      ["expiryDate", "series", "profitTargetPercent", "stopLossPercent"],
      "strategy.configuration",
    );
    if (
      !nonBlank(strategy.configuration.expiryDate) ||
      (strategy.configuration.series !== "weekly" && strategy.configuration.series !== "monthly") ||
      typeof strategy.configuration.profitTargetPercent !== "string" ||
      typeof strategy.configuration.stopLossPercent !== "string"
    ) {
      throw new RunRecordError("CORRUPT_RECORD", "Iron Condor configuration is invalid.");
    }
  }
  validateCoverage(dataset);
  if (!sameValue(strategy.configuration, receipt.configuration))
    throw new RunRecordError("CORRUPT_RECORD", "Run configuration does not match its receipt.");
  const record = value as unknown as RunRecordV1;
  const ledger = ledgerFor(record.fills as LedgerFill[]);
  if (summary.fillCount !== record.fills.length || fees.brokeragePaise !== ledger.brokeragePaise)
    throw new RunRecordError("CORRUPT_RECORD", "Run record ledger summary does not reconcile.");
  if (strategy.kind === "equity-ema") validateEquityReceipt(record, receipt.result);
  else validateCondorReceipt(record, receipt.result);
  return record;
}
