import type { CanonicalDataset, ProvenanceKind } from "../domain";
import {
  type ValidationDiagnostic,
  type ValidationIssue,
  validateAndNormalizeDataset,
} from "./validate-dataset";

export const CANONICAL_JSON_IMPORT_V1 = "backtest-trace/canonical-json@1" as const;

export interface LocalImportRequest {
  readonly format: typeof CANONICAL_JSON_IMPORT_V1;
  readonly text: string;
}

export type LocalImportPhase = "parsing" | "validating";

export interface DatasetCoverageCounts {
  readonly calendarDays: number;
  readonly openSessions: number;
  readonly closedSessions: number;
  readonly optionContracts: number;
  readonly optionSnapshots: number;
  readonly optionQuotes: number;
  readonly equityBars: number;
  readonly equityStreams: number;
}

export interface DatasetCoverageReport {
  readonly schemaVersion: "1";
  readonly datasetId: string;
  readonly coverage: CanonicalDataset["coverage"];
  readonly provenanceKind: ProvenanceKind;
  readonly counts: DatasetCoverageCounts;
  readonly diagnostics: readonly ValidationDiagnostic[];
}

export type LocalImportResult =
  | {
      readonly ok: true;
      readonly dataset: CanonicalDataset;
      readonly report: DatasetCoverageReport;
    }
  | {
      readonly ok: false;
      readonly code: "INVALID_REQUEST" | "UNSUPPORTED_FORMAT" | "INVALID_JSON";
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly code: "INVALID_DATASET";
      readonly message: string;
      readonly issues: readonly ValidationIssue[];
      readonly diagnostics: readonly ValidationDiagnostic[];
    };

export function createCoverageReport(
  dataset: CanonicalDataset,
  diagnostics: readonly ValidationDiagnostic[],
): DatasetCoverageReport {
  const streams = new Set(
    dataset.equityBars.map((bar) => JSON.stringify([bar.exchange, bar.symbol, bar.interval])),
  );
  let openSessions = 0;
  let closedSessions = 0;
  for (const day of dataset.exchangeCalendar) {
    if (day.status === "open") openSessions += 1;
    else closedSessions += 1;
  }
  return {
    schemaVersion: dataset.schemaVersion,
    datasetId: dataset.datasetId,
    coverage: dataset.coverage,
    provenanceKind: dataset.provenance.kind,
    counts: {
      calendarDays: dataset.exchangeCalendar.length,
      openSessions,
      closedSessions,
      optionContracts: dataset.optionContracts.length,
      optionSnapshots: dataset.optionSnapshots.length,
      optionQuotes: dataset.optionQuotes.length,
      equityBars: dataset.equityBars.length,
      equityStreams: streams.size,
    },
    diagnostics,
  };
}

export function importCanonicalJson(
  request: LocalImportRequest,
  onPhase?: (phase: LocalImportPhase) => void,
): LocalImportResult {
  if (
    typeof request !== "object" ||
    request === null ||
    typeof request.format !== "string" ||
    typeof request.text !== "string"
  ) {
    return {
      ok: false,
      code: "INVALID_REQUEST",
      message: "Malformed local import request.",
    };
  }
  if (request.format !== CANONICAL_JSON_IMPORT_V1) {
    return {
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      message: "Unsupported local import format.",
    };
  }
  onPhase?.("parsing");
  let parsed: unknown;
  try {
    parsed = JSON.parse(request.text) as unknown;
  } catch {
    return {
      ok: false,
      code: "INVALID_JSON",
      message: "The selected file is not valid JSON.",
    };
  }
  onPhase?.("validating");
  const validation = validateAndNormalizeDataset(parsed);
  if (!validation.ok) {
    return {
      ok: false,
      code: "INVALID_DATASET",
      message: "The selected file does not satisfy canonical schema v1.",
      issues: validation.issues,
      diagnostics: validation.diagnostics,
    };
  }
  return {
    ok: true,
    dataset: validation.dataset,
    report: createCoverageReport(validation.dataset, validation.diagnostics),
  };
}
