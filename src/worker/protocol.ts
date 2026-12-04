import {
  type CanonicalDataset,
  type EquityEmaRequest,
  type EquityEmaRunResult,
  findIronCondorEntry,
  findIronCondorExit,
  type IronCondorDteSessions,
  type IronCondorEntryResult,
  type IronCondorExitResult,
  type OptionSeries,
  resolveIronCondorDteSessions,
  runEquityEmaBacktest,
  SUPPORTED_EQUITY_INTERVALS,
} from "../domain";
import {
  type CANONICAL_JSON_IMPORT_V1,
  createCoverageReport,
  type DatasetCoverageReport,
  importCanonicalJson,
  type ValidationDiagnostic,
  type ValidationIssue,
  validateAndNormalizeDataset,
} from "../import";

export const WORKER_PROTOCOL_VERSION = "1" as const;

export interface ImportCanonicalJsonWorkerRequest {
  readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  readonly requestId: string;
  readonly kind: "import-canonical-json";
  readonly payload: {
    readonly format: typeof CANONICAL_JSON_IMPORT_V1;
    readonly text: string;
  };
}

export interface RunEquityEmaWorkerRequest {
  readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  readonly requestId: string;
  readonly kind: "run-equity-ema";
  readonly payload: {
    readonly dataset: CanonicalDataset;
    readonly settings: EquityEmaRequest;
  };
}

export interface IronCondorWorkerSettings {
  readonly expiryDate: string;
  readonly series: OptionSeries;
  readonly profitTargetPercent: string;
  readonly stopLossPercent: string;
}

export interface RunIronCondorWorkerRequest {
  readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  readonly requestId: string;
  readonly kind: "run-iron-condor";
  readonly payload: {
    readonly dataset: CanonicalDataset;
    readonly settings: IronCondorWorkerSettings;
  };
}

export type WorkerRequest =
  | ImportCanonicalJsonWorkerRequest
  | RunEquityEmaWorkerRequest
  | RunIronCondorWorkerRequest;

export type WorkerPhase = "parsing" | "validating" | "validated" | "replaying";

export interface WorkerProgressResponse {
  readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  readonly requestId: string;
  readonly type: "progress";
  readonly phase: WorkerPhase;
  readonly report?: DatasetCoverageReport;
}

export interface IronCondorWorkerResult {
  readonly strategyVersion: "iron-condor-14dte-4dte-v1";
  readonly datasetId: string;
  readonly contentDigest: string;
  readonly settings: IronCondorWorkerSettings;
  readonly sessions: IronCondorDteSessions;
  readonly entry: IronCondorEntryResult;
  readonly exit: IronCondorExitResult | null;
}

export type WorkerSuccessResponse =
  | {
      readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
      readonly requestId: string;
      readonly type: "success";
      readonly kind: "import-canonical-json";
      readonly result: {
        readonly dataset: CanonicalDataset;
        readonly report: DatasetCoverageReport;
      };
    }
  | {
      readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
      readonly requestId: string;
      readonly type: "success";
      readonly kind: "run-equity-ema";
      readonly result: EquityEmaRunResult;
    }
  | {
      readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
      readonly requestId: string;
      readonly type: "success";
      readonly kind: "run-iron-condor";
      readonly result: IronCondorWorkerResult;
    };

export type WorkerFailureCode =
  | "INVALID_REQUEST"
  | "UNSUPPORTED_FORMAT"
  | "INVALID_JSON"
  | "INVALID_DATASET"
  | "INTERNAL_ERROR";

export interface WorkerFailureResponse {
  readonly protocolVersion: typeof WORKER_PROTOCOL_VERSION;
  readonly requestId: string;
  readonly type: "failure";
  readonly code: WorkerFailureCode;
  readonly message: string;
  readonly issues?: readonly ValidationIssue[];
  readonly diagnostics?: readonly ValidationDiagnostic[];
}

export type WorkerResponse = WorkerProgressResponse | WorkerSuccessResponse | WorkerFailureResponse;

export type WorkerResponseEmitter = (message: WorkerResponse) => void;

type UnknownRecord = Record<string, unknown>;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function requestIdFor(input: unknown): string {
  if (!isRecord(input)) return "unknown";
  return typeof input.requestId === "string" && input.requestId.trim()
    ? input.requestId
    : "unknown";
}

function isImportRequest(
  value: UnknownRecord,
): value is UnknownRecord & ImportCanonicalJsonWorkerRequest {
  if (value.kind !== "import-canonical-json" || !isRecord(value.payload)) return false;
  return typeof value.payload.format === "string" && typeof value.payload.text === "string";
}

function isEquityRequest(value: UnknownRecord): value is UnknownRecord & RunEquityEmaWorkerRequest {
  if (value.kind !== "run-equity-ema" || !isRecord(value.payload)) return false;
  const settings = value.payload.settings;
  return (
    isRecord(value.payload.dataset) &&
    isRecord(settings) &&
    typeof settings.symbol === "string" &&
    typeof settings.interval === "string" &&
    SUPPORTED_EQUITY_INTERVALS.includes(
      settings.interval as (typeof SUPPORTED_EQUITY_INTERVALS)[number],
    ) &&
    typeof settings.allocationPaise === "bigint"
  );
}

function isCondorRequest(
  value: UnknownRecord,
): value is UnknownRecord & RunIronCondorWorkerRequest {
  if (value.kind !== "run-iron-condor" || !isRecord(value.payload)) return false;
  const settings = value.payload.settings;
  return (
    isRecord(value.payload.dataset) &&
    isRecord(settings) &&
    isDate(settings.expiryDate) &&
    (settings.series === "weekly" || settings.series === "monthly") &&
    typeof settings.profitTargetPercent === "string" &&
    typeof settings.stopLossPercent === "string"
  );
}

function isWorkerRequest(value: unknown): value is WorkerRequest {
  if (!isRecord(value)) return false;
  if (
    value.protocolVersion !== WORKER_PROTOCOL_VERSION ||
    typeof value.requestId !== "string" ||
    !value.requestId.trim()
  ) {
    return false;
  }
  return isImportRequest(value) || isEquityRequest(value) || isCondorRequest(value);
}

function progress(
  requestId: string,
  phase: WorkerPhase,
  emit: WorkerResponseEmitter,
  report?: DatasetCoverageReport,
): void {
  emit({
    protocolVersion: WORKER_PROTOCOL_VERSION,
    requestId,
    type: "progress",
    phase,
    ...(report === undefined ? {} : { report }),
  });
}

function invalidRequest(requestId: string, emit: WorkerResponseEmitter): void {
  emit({
    protocolVersion: WORKER_PROTOCOL_VERSION,
    requestId,
    type: "failure",
    code: "INVALID_REQUEST",
    message: "Unsupported or malformed worker request.",
  });
}

function processImport(
  request: ImportCanonicalJsonWorkerRequest,
  emit: WorkerResponseEmitter,
): void {
  const result = importCanonicalJson(request.payload, (phase) =>
    progress(request.requestId, phase, emit),
  );
  if (!result.ok) {
    emit({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId: request.requestId,
      type: "failure",
      code: result.code,
      message: result.message,
      ...(result.code === "INVALID_DATASET"
        ? { issues: result.issues, diagnostics: result.diagnostics }
        : {}),
    });
    return;
  }
  emit({
    protocolVersion: WORKER_PROTOCOL_VERSION,
    requestId: request.requestId,
    type: "success",
    kind: request.kind,
    result: { dataset: result.dataset, report: result.report },
  });
}

function validatedDataset(
  requestId: string,
  input: unknown,
  emit: WorkerResponseEmitter,
): CanonicalDataset | undefined {
  progress(requestId, "validating", emit);
  const validation = validateAndNormalizeDataset(input);
  if (!validation.ok) {
    emit({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId,
      type: "failure",
      code: "INVALID_DATASET",
      message: "Replay requires a valid canonical schema v1 dataset.",
      issues: validation.issues,
      diagnostics: validation.diagnostics,
    });
    return undefined;
  }
  const report = createCoverageReport(validation.dataset, validation.diagnostics);
  progress(requestId, "validated", emit, report);
  return validation.dataset;
}

function processEquity(request: RunEquityEmaWorkerRequest, emit: WorkerResponseEmitter): void {
  const dataset = validatedDataset(request.requestId, request.payload.dataset, emit);
  if (!dataset) return;
  progress(request.requestId, "replaying", emit);
  emit({
    protocolVersion: WORKER_PROTOCOL_VERSION,
    requestId: request.requestId,
    type: "success",
    kind: request.kind,
    result: runEquityEmaBacktest(dataset, request.payload.settings),
  });
}

function processCondor(request: RunIronCondorWorkerRequest, emit: WorkerResponseEmitter): void {
  const dataset = validatedDataset(request.requestId, request.payload.dataset, emit);
  if (!dataset) return;
  progress(request.requestId, "replaying", emit);
  const sessions = resolveIronCondorDteSessions(dataset, request.payload.settings.expiryDate);
  const entry: IronCondorEntryResult =
    sessions.entry.status === "resolved"
      ? findIronCondorEntry(dataset, {
          entrySession: sessions.entry,
          series: request.payload.settings.series,
          profitTargetPercent: request.payload.settings.profitTargetPercent,
          stopLossPercent: request.payload.settings.stopLossPercent,
        })
      : { status: "skipped", reason: "ENTRY_SESSION_UNAVAILABLE", candidateSkips: [] };
  const exit =
    entry.status === "opened"
      ? findIronCondorExit(dataset, { entry, exitSession: sessions.exit })
      : null;
  emit({
    protocolVersion: WORKER_PROTOCOL_VERSION,
    requestId: request.requestId,
    type: "success",
    kind: request.kind,
    result: {
      strategyVersion: "iron-condor-14dte-4dte-v1",
      datasetId: dataset.datasetId,
      contentDigest: dataset.contentDigest,
      settings: {
        expiryDate: request.payload.settings.expiryDate,
        series: request.payload.settings.series,
        profitTargetPercent: request.payload.settings.profitTargetPercent,
        stopLossPercent: request.payload.settings.stopLossPercent,
      },
      sessions,
      entry,
      exit,
    },
  });
}

export function processWorkerRequest(input: unknown, emit: WorkerResponseEmitter): void {
  const requestId = requestIdFor(input);
  if (!isWorkerRequest(input)) {
    invalidRequest(requestId, emit);
    return;
  }
  try {
    if (input.kind === "import-canonical-json") processImport(input, emit);
    else if (input.kind === "run-equity-ema") processEquity(input, emit);
    else processCondor(input, emit);
  } catch {
    emit({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      requestId,
      type: "failure",
      code: "INTERNAL_ERROR",
      message: "The local worker could not complete the request.",
    });
  }
}
