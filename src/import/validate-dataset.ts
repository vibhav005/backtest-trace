import {
  CANONICAL_DATASET_SCHEMA_VERSION,
  CANONICAL_TIMESTAMP_ZONE,
  type CanonicalDataset,
  type ClosedCalendarDay,
  type DatasetCoverage,
  type DatasetProvenance,
  type EquityBar,
  type EquityInterval,
  type ExchangeCalendarDay,
  type OpenCalendarDay,
  type OptionContract,
  type OptionQuote,
  type OptionRight,
  type OptionSeries,
  type OptionSnapshot,
  SUPPORTED_EQUITY_INTERVALS,
} from "../domain";
import { isNonNegativeWholeNumber, parseInrDecimal } from "./decimal";

export type ValidationIssueCode =
  | "REQUIRED"
  | "INVALID_VALUE"
  | "INVALID_DATE"
  | "INVALID_TIMESTAMP"
  | "UNSUPPORTED_TIMESTAMP_ZONE"
  | "INVALID_PROVENANCE"
  | "INVALID_COVERAGE"
  | "DUPLICATE_CALENDAR_DATE"
  | "CALENDAR_COVERAGE_GAP"
  | "CALENDAR_OUTSIDE_COVERAGE"
  | "INVALID_CALENDAR_SESSION"
  | "DUPLICATE_CONTRACT_ID"
  | "DUPLICATE_CONTRACT_IDENTITY"
  | "INVALID_CONTRACT_PRICE"
  | "INVALID_LOT_SIZE"
  | "INVALID_CONTRACT_VALIDITY"
  | "EXPIRY_ON_CLOSED_SESSION"
  | "DUPLICATE_SNAPSHOT_ID"
  | "DUPLICATE_SNAPSHOT_OBSERVATION"
  | "INVALID_SNAPSHOT_SPOT"
  | "UNKNOWN_SESSION_DATE"
  | "OBSERVATION_ON_CLOSED_SESSION"
  | "OBSERVATION_OUTSIDE_SESSION"
  | "DUPLICATE_QUOTE_KEY"
  | "UNKNOWN_SNAPSHOT"
  | "UNKNOWN_CONTRACT"
  | "CONTRACT_MISMATCH"
  | "CONTRACT_NOT_LISTED"
  | "INVALID_QUOTE_PRICE"
  | "BID_ABOVE_ASK"
  | "OFF_TICK_QUOTE"
  | "DUPLICATE_EQUITY_BAR_ID"
  | "DUPLICATE_EQUITY_BAR_KEY"
  | "ADJUSTED_EQUITY_UNSUPPORTED"
  | "INVALID_EQUITY_PRICE"
  | "INVALID_OHLC_BOUNDS"
  | "INVALID_VOLUME"
  | "INVALID_BAR_TIME"
  | "INVALID_BAR_INTERVAL"
  | "OVERLAPPING_EQUITY_BAR";

export interface ValidationIssue {
  readonly code: ValidationIssueCode;
  readonly path: string;
  readonly message: string;
  readonly sourceRef?: string;
}

export type ValidationDiagnosticCode = "MISSING_EQUITY_BAR";

export interface ValidationDiagnostic {
  readonly code: ValidationDiagnosticCode;
  readonly path: string;
  readonly message: string;
  readonly sourceRef?: string;
}

export type DatasetValidationResult =
  | {
      readonly ok: true;
      readonly dataset: CanonicalDataset;
      readonly diagnostics: readonly ValidationDiagnostic[];
    }
  | {
      readonly ok: false;
      readonly issues: readonly ValidationIssue[];
      readonly diagnostics: readonly ValidationDiagnostic[];
    };

type UnknownRecord = Record<string, unknown>;

interface ParsedTimestamp {
  readonly epochMs: number;
  readonly localDate: string;
}

interface ParsedCalendarDay {
  readonly index: number;
  readonly value: ExchangeCalendarDay;
}

interface ParsedCalendarDeclaration {
  readonly date: string;
  readonly index: number;
  readonly sourceRef?: string;
  readonly status: "open" | "closed";
}

interface ParsedSnapshot {
  readonly timestamp: ParsedTimestamp;
  readonly value: OptionSnapshot;
}

interface ParsedBar {
  readonly closeEpochMs: number;
  readonly index: number;
  readonly openEpochMs: number;
  readonly streamKey: string;
  readonly value: EquityBar;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const IST_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?\+05:30$/;
const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 330 * 60_000;

function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function issue(
  issues: ValidationIssue[],
  code: ValidationIssueCode,
  path: string,
  message: string,
  sourceRef?: string,
): void {
  issues.push({
    code,
    path,
    message,
    ...(sourceRef === undefined ? {} : { sourceRef }),
  });
}

function requiredRecord(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): UnknownRecord | undefined {
  if (!isRecord(value)) {
    issue(issues, "REQUIRED", path, "Expected an object.");
    return undefined;
  }
  return value;
}

function requiredArray(
  record: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
): readonly unknown[] | undefined {
  const value = record[key];
  if (!Array.isArray(value)) {
    issue(issues, "REQUIRED", path, "Expected an array.");
    return undefined;
  }
  return value;
}

function requiredString(
  record: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
  code: ValidationIssueCode = "REQUIRED",
): string | undefined {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    issue(issues, code, path, "Expected a non-blank string.");
    return undefined;
  }
  return value;
}

function optionalString(
  record: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    issue(issues, "INVALID_VALUE", path, "Expected a non-blank string when supplied.");
    return undefined;
  }
  return value;
}

function dateOrdinal(value: unknown): number | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const epochMs = Date.UTC(year, month - 1, day);
  const parsed = new Date(epochMs);
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return undefined;
  }
  return Math.floor(epochMs / DAY_MS);
}

function ordinalDate(ordinal: number): string {
  return new Date(ordinal * DAY_MS).toISOString().slice(0, 10);
}

function parseTimestamp(value: unknown): ParsedTimestamp | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const match = IST_TIMESTAMP_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const millisecond = Number((match[7] ?? "").padEnd(3, "0"));
  const localDate = `${match[1]}-${match[2]}-${match[3]}`;
  if (dateOrdinal(localDate) === undefined || hour > 23 || minute > 59 || second > 59) {
    return undefined;
  }
  return {
    epochMs: Date.UTC(year, month - 1, day, hour, minute, second, millisecond) - IST_OFFSET_MS,
    localDate,
  };
}

function readDate(
  record: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
): { readonly ordinal: number; readonly value: string } | undefined {
  const value = requiredString(record, key, path, issues);
  if (value === undefined) {
    return undefined;
  }
  const ordinal = dateOrdinal(value);
  if (ordinal === undefined) {
    issue(issues, "INVALID_DATE", path, "Expected a real date in YYYY-MM-DD form.");
    return undefined;
  }
  return { ordinal, value };
}

function readTimestamp(
  record: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
): { readonly parsed: ParsedTimestamp; readonly value: string } | undefined {
  const value = requiredString(record, key, path, issues);
  if (value === undefined) {
    return undefined;
  }
  const parsed = parseTimestamp(value);
  if (parsed === undefined) {
    issue(
      issues,
      "INVALID_TIMESTAMP",
      path,
      "Expected an RFC 3339 timestamp with +05:30 and at most millisecond precision.",
    );
    return undefined;
  }
  return { parsed, value };
}

function parseCoverage(
  value: unknown,
  issues: ValidationIssue[],
):
  | {
      readonly fromOrdinal: number;
      readonly throughOrdinal: number;
      readonly value: DatasetCoverage;
    }
  | undefined {
  const record = requiredRecord(value, "$.coverage", issues);
  if (!record) {
    return undefined;
  }
  const from = readDate(record, "from", "$.coverage.from", issues);
  const through = readDate(record, "through", "$.coverage.through", issues);
  if (!from || !through) {
    return undefined;
  }
  if (from.ordinal > through.ordinal) {
    issue(issues, "INVALID_COVERAGE", "$.coverage", "Coverage start must not follow its end.");
    return undefined;
  }
  return {
    fromOrdinal: from.ordinal,
    throughOrdinal: through.ordinal,
    value: { from: from.value, through: through.value },
  };
}

function parseProvenance(value: unknown, issues: ValidationIssue[]): DatasetProvenance | undefined {
  const record = requiredRecord(value, "$.provenance", issues);
  if (!record) {
    return undefined;
  }
  const kind = requiredString(record, "kind", "$.provenance.kind", issues, "INVALID_PROVENANCE");
  const source = requiredString(
    record,
    "source",
    "$.provenance.source",
    issues,
    "INVALID_PROVENANCE",
  );
  const usageRights = requiredString(
    record,
    "usageRights",
    "$.provenance.usageRights",
    issues,
    "INVALID_PROVENANCE",
  );
  if (!kind || !source || !usageRights) {
    return undefined;
  }
  if (kind !== "synthetic" && kind !== "manual" && kind !== "imported") {
    issue(
      issues,
      "INVALID_PROVENANCE",
      "$.provenance.kind",
      "Expected synthetic, manual, or imported provenance.",
    );
    return undefined;
  }
  return { kind, source, usageRights };
}

function parseCalendar(
  values: readonly unknown[],
  declarations: ParsedCalendarDeclaration[],
  issues: ValidationIssue[],
): ParsedCalendarDay[] {
  const days: ParsedCalendarDay[] = [];
  const seenDates = new Set<string>();

  for (const [index, value] of values.entries()) {
    const path = `$.exchangeCalendar[${index}]`;
    const record = requiredRecord(value, path, issues);
    if (!record) {
      continue;
    }
    const date = readDate(record, "date", `${path}.date`, issues);
    const status = requiredString(record, "status", `${path}.status`, issues);
    const sourceRef = requiredString(record, "sourceRef", `${path}.sourceRef`, issues);
    if (date && seenDates.has(date.value)) {
      issue(
        issues,
        "DUPLICATE_CALENDAR_DATE",
        `${path}.date`,
        `Calendar date ${date.value} appears more than once.`,
        sourceRef,
      );
    } else if (date) {
      seenDates.add(date.value);
    }

    if (date && (status === "open" || status === "closed")) {
      declarations.push({
        date: date.value,
        index,
        status,
        ...(sourceRef === undefined ? {} : { sourceRef }),
      });
    }

    if (!date || !status || !sourceRef) {
      continue;
    }
    if (status === "open") {
      const sessionOpen = readTimestamp(record, "sessionOpen", `${path}.sessionOpen`, issues);
      const sessionClose = readTimestamp(record, "sessionClose", `${path}.sessionClose`, issues);
      if (!sessionOpen || !sessionClose) {
        continue;
      }
      if (
        sessionOpen.parsed.localDate !== date.value ||
        sessionClose.parsed.localDate !== date.value ||
        sessionOpen.parsed.epochMs >= sessionClose.parsed.epochMs
      ) {
        issue(
          issues,
          "INVALID_CALENDAR_SESSION",
          path,
          "An open session must increase within its declared local date.",
          sourceRef,
        );
        continue;
      }
      const day: OpenCalendarDay = {
        date: date.value,
        status: "open",
        sessionOpen: sessionOpen.value,
        sessionClose: sessionClose.value,
        sourceRef,
      };
      days.push({ index, value: day });
      continue;
    }
    if (status === "closed") {
      if (record.sessionOpen !== undefined || record.sessionClose !== undefined) {
        issue(
          issues,
          "INVALID_CALENDAR_SESSION",
          path,
          "A confirmed closure must not carry open-session timestamps.",
          sourceRef,
        );
      }
      const reason = optionalString(record, "reason", `${path}.reason`, issues);
      const day: ClosedCalendarDay = {
        date: date.value,
        status: "closed",
        sourceRef,
        ...(reason === undefined ? {} : { reason }),
      };
      days.push({ index, value: day });
      continue;
    }
    issue(issues, "INVALID_VALUE", `${path}.status`, "Expected open or closed.", sourceRef);
  }

  return days;
}

function validateCalendarCoverage(
  declarations: readonly ParsedCalendarDeclaration[],
  coverage: ReturnType<typeof parseCoverage>,
  issues: ValidationIssue[],
): void {
  if (!coverage) {
    return;
  }
  const knownOrdinals = new Set<number>();
  for (const declaration of declarations) {
    const ordinal = dateOrdinal(declaration.date);
    if (
      ordinal !== undefined &&
      (ordinal < coverage.fromOrdinal || ordinal > coverage.throughOrdinal)
    ) {
      issue(
        issues,
        "CALENDAR_OUTSIDE_COVERAGE",
        `$.exchangeCalendar[${declaration.index}].date`,
        `Calendar date ${declaration.date} falls outside declared coverage.`,
        declaration.sourceRef,
      );
    } else if (ordinal !== undefined) {
      knownOrdinals.add(ordinal);
    }
  }
  const sortedOrdinals = [...knownOrdinals].sort((left, right) => left - right);
  let missingFrom = coverage.fromOrdinal;
  const reportGap = (from: number, through: number) => {
    const fromDate = ordinalDate(from);
    const throughDate = ordinalDate(through);
    const description = from === through ? fromDate : `${fromDate} through ${throughDate}`;
    issue(
      issues,
      "CALENDAR_COVERAGE_GAP",
      "$.exchangeCalendar",
      `Declared coverage does not classify ${description}.`,
    );
  };
  for (const ordinal of sortedOrdinals) {
    if (ordinal > missingFrom) {
      reportGap(missingFrom, ordinal - 1);
    }
    if (ordinal >= missingFrom) {
      missingFrom = ordinal + 1;
    }
  }
  if (missingFrom <= coverage.throughOrdinal) {
    reportGap(missingFrom, coverage.throughOrdinal);
  }
}

function parseContracts(
  values: readonly unknown[],
  declaredCalendarStatuses: ReadonlyMap<string, "open" | "closed">,
  declaredIds: Set<string>,
  issues: ValidationIssue[],
): OptionContract[] {
  const contracts: OptionContract[] = [];
  const seenIds = new Set<string>();
  const seenIdentities = new Set<string>();

  for (const [index, value] of values.entries()) {
    const path = `$.optionContracts[${index}]`;
    const record = requiredRecord(value, path, issues);
    if (!record) {
      continue;
    }
    const contractId = requiredString(record, "contractId", `${path}.contractId`, issues);
    const exchange = requiredString(record, "exchange", `${path}.exchange`, issues);
    const underlying = requiredString(record, "underlying", `${path}.underlying`, issues);
    const expiryDate = readDate(record, "expiryDate", `${path}.expiryDate`, issues);
    const series = requiredString(record, "series", `${path}.series`, issues);
    const right = requiredString(record, "right", `${path}.right`, issues);
    const strike = requiredString(record, "strike", `${path}.strike`, issues);
    const tickSize = requiredString(record, "tickSize", `${path}.tickSize`, issues);
    const listedFrom = readDate(record, "listedFrom", `${path}.listedFrom`, issues);
    const listedThrough = readDate(record, "listedThrough", `${path}.listedThrough`, issues);
    const sourceRef = requiredString(record, "sourceRef", `${path}.sourceRef`, issues);
    const lotSize = record.lotSize;
    const strikeValue = parseInrDecimal(strike);
    const tickValue = parseInrDecimal(tickSize);

    if (contractId) {
      declaredIds.add(contractId);
    }

    if (contractId && seenIds.has(contractId)) {
      issue(
        issues,
        "DUPLICATE_CONTRACT_ID",
        `${path}.contractId`,
        `Contract ID ${contractId} appears more than once.`,
        sourceRef,
      );
    } else if (contractId) {
      seenIds.add(contractId);
    }
    if (exchange !== undefined && exchange !== "NSE") {
      issue(issues, "INVALID_VALUE", `${path}.exchange`, "Only NSE is supported in v1.", sourceRef);
    }
    if (series !== undefined && series !== "weekly" && series !== "monthly") {
      issue(issues, "INVALID_VALUE", `${path}.series`, "Expected weekly or monthly.", sourceRef);
    }
    if (right !== undefined && right !== "put" && right !== "call") {
      issue(issues, "INVALID_VALUE", `${path}.right`, "Expected put or call.", sourceRef);
    }
    if (strike !== undefined && (strikeValue === undefined || strikeValue <= 0n)) {
      issue(
        issues,
        "INVALID_CONTRACT_PRICE",
        `${path}.strike`,
        "Strike must be a positive INR decimal with at most two fractional digits.",
        sourceRef,
      );
    }
    if (tickSize !== undefined && (tickValue === undefined || tickValue <= 0n)) {
      issue(
        issues,
        "INVALID_CONTRACT_PRICE",
        `${path}.tickSize`,
        "Tick must be a positive INR decimal with at most two fractional digits.",
        sourceRef,
      );
    }
    if (typeof lotSize !== "number" || !Number.isSafeInteger(lotSize) || lotSize <= 0) {
      issue(
        issues,
        "INVALID_LOT_SIZE",
        `${path}.lotSize`,
        "Lot size must be a positive safe integer.",
        sourceRef,
      );
    }
    if (
      expiryDate &&
      listedFrom &&
      listedThrough &&
      (listedFrom.ordinal > listedThrough.ordinal ||
        expiryDate.ordinal < listedFrom.ordinal ||
        expiryDate.ordinal > listedThrough.ordinal)
    ) {
      issue(
        issues,
        "INVALID_CONTRACT_VALIDITY",
        path,
        "Contract expiry must fall inside its inclusive listing validity.",
        sourceRef,
      );
    }
    if (expiryDate && declaredCalendarStatuses.get(expiryDate.value) === "closed") {
      issue(
        issues,
        "EXPIRY_ON_CLOSED_SESSION",
        `${path}.expiryDate`,
        `Option expiry ${expiryDate.value} is a confirmed exchange closure.`,
        sourceRef,
      );
    }

    if (
      !contractId ||
      exchange !== "NSE" ||
      !underlying ||
      !expiryDate ||
      (series !== "weekly" && series !== "monthly") ||
      (right !== "put" && right !== "call") ||
      !strike ||
      strikeValue === undefined ||
      strikeValue <= 0n ||
      !tickSize ||
      tickValue === undefined ||
      tickValue <= 0n ||
      typeof lotSize !== "number" ||
      !Number.isSafeInteger(lotSize) ||
      lotSize <= 0 ||
      !listedFrom ||
      !listedThrough ||
      !sourceRef
    ) {
      continue;
    }

    const identity = [
      exchange,
      underlying,
      expiryDate.value,
      series,
      right,
      strikeValue.toString(),
    ].join("|");
    if (seenIdentities.has(identity)) {
      issue(
        issues,
        "DUPLICATE_CONTRACT_IDENTITY",
        path,
        "A contract with the same canonical identity already exists.",
        sourceRef,
      );
    } else {
      seenIdentities.add(identity);
    }

    contracts.push({
      contractId,
      exchange,
      underlying,
      expiryDate: expiryDate.value,
      series: series as OptionSeries,
      right: right as OptionRight,
      strike,
      lotSize,
      tickSize,
      listedFrom: listedFrom.value,
      listedThrough: listedThrough.value,
      sourceRef,
    });
  }

  return contracts;
}

function validateSessionTimestamp(
  timestamp: ParsedTimestamp,
  path: string,
  sourceRef: string | undefined,
  calendarByDate: ReadonlyMap<string, ExchangeCalendarDay>,
  declaredCalendarDates: ReadonlySet<string>,
  issues: ValidationIssue[],
): void {
  const calendarDay = calendarByDate.get(timestamp.localDate);
  if (!calendarDay) {
    if (declaredCalendarDates.has(timestamp.localDate)) {
      return;
    }
    issue(
      issues,
      "UNKNOWN_SESSION_DATE",
      path,
      `No calendar classification exists for ${timestamp.localDate}.`,
      sourceRef,
    );
    return;
  }
  if (calendarDay.status === "closed") {
    issue(
      issues,
      "OBSERVATION_ON_CLOSED_SESSION",
      path,
      `Observation falls on confirmed closure ${timestamp.localDate}.`,
      sourceRef,
    );
    return;
  }
  const sessionOpen = parseTimestamp(calendarDay.sessionOpen);
  const sessionClose = parseTimestamp(calendarDay.sessionClose);
  if (
    !sessionOpen ||
    !sessionClose ||
    timestamp.epochMs < sessionOpen.epochMs ||
    timestamp.epochMs > sessionClose.epochMs
  ) {
    issue(
      issues,
      "OBSERVATION_OUTSIDE_SESSION",
      path,
      "Observation falls outside the supplied open session.",
      sourceRef,
    );
  }
}

function parseSnapshots(
  values: readonly unknown[],
  calendarByDate: ReadonlyMap<string, ExchangeCalendarDay>,
  declaredCalendarDates: ReadonlySet<string>,
  declaredIds: Set<string>,
  issues: ValidationIssue[],
): ParsedSnapshot[] {
  const snapshots: ParsedSnapshot[] = [];
  const seenIds = new Set<string>();
  const seenObservations = new Set<string>();

  for (const [index, value] of values.entries()) {
    const path = `$.optionSnapshots[${index}]`;
    const record = requiredRecord(value, path, issues);
    if (!record) {
      continue;
    }
    const snapshotId = requiredString(record, "snapshotId", `${path}.snapshotId`, issues);
    const exchange = requiredString(record, "exchange", `${path}.exchange`, issues);
    const underlying = requiredString(record, "underlying", `${path}.underlying`, issues);
    const observedAt = readTimestamp(record, "observedAt", `${path}.observedAt`, issues);
    const underlyingSpot = optionalString(
      record,
      "underlyingSpot",
      `${path}.underlyingSpot`,
      issues,
    );
    const sourceRef = requiredString(record, "sourceRef", `${path}.sourceRef`, issues);

    if (snapshotId) {
      declaredIds.add(snapshotId);
    }

    if (snapshotId && seenIds.has(snapshotId)) {
      issue(
        issues,
        "DUPLICATE_SNAPSHOT_ID",
        `${path}.snapshotId`,
        `Snapshot ID ${snapshotId} appears more than once.`,
        sourceRef,
      );
    } else if (snapshotId) {
      seenIds.add(snapshotId);
    }
    if (exchange !== undefined && exchange !== "NSE") {
      issue(issues, "INVALID_VALUE", `${path}.exchange`, "Only NSE is supported in v1.", sourceRef);
    }
    if (underlyingSpot !== undefined) {
      const spot = parseInrDecimal(underlyingSpot);
      if (spot === undefined || spot <= 0n) {
        issue(
          issues,
          "INVALID_SNAPSHOT_SPOT",
          `${path}.underlyingSpot`,
          "Underlying spot must be a positive INR decimal.",
          sourceRef,
        );
      }
    }
    if (observedAt) {
      validateSessionTimestamp(
        observedAt.parsed,
        `${path}.observedAt`,
        sourceRef,
        calendarByDate,
        declaredCalendarDates,
        issues,
      );
    }

    if (exchange === "NSE" && underlying && observedAt) {
      const observationKey = JSON.stringify([exchange, underlying, observedAt.parsed.epochMs]);
      if (seenObservations.has(observationKey)) {
        issue(
          issues,
          "DUPLICATE_SNAPSHOT_OBSERVATION",
          path,
          "Only one snapshot may represent an exchange, underlying, and observation instant.",
          sourceRef,
        );
      } else {
        seenObservations.add(observationKey);
      }
    }

    if (!snapshotId || exchange !== "NSE" || !underlying || !observedAt || !sourceRef) {
      continue;
    }
    const snapshot: OptionSnapshot = {
      snapshotId,
      exchange,
      underlying,
      observedAt: observedAt.value,
      sourceRef,
      ...(underlyingSpot === undefined ? {} : { underlyingSpot }),
    };
    snapshots.push({ timestamp: observedAt.parsed, value: snapshot });
  }

  return snapshots;
}

function parseQuotes(
  values: readonly unknown[],
  snapshotsById: ReadonlyMap<string, ParsedSnapshot>,
  contractsById: ReadonlyMap<string, OptionContract>,
  declaredSnapshotIds: ReadonlySet<string>,
  declaredContractIds: ReadonlySet<string>,
  issues: ValidationIssue[],
): OptionQuote[] {
  const quotes: OptionQuote[] = [];
  const seenContractsBySnapshot = new Map<string, Set<string>>();

  for (const [index, value] of values.entries()) {
    const path = `$.optionQuotes[${index}]`;
    const record = requiredRecord(value, path, issues);
    if (!record) {
      continue;
    }
    const snapshotId = requiredString(record, "snapshotId", `${path}.snapshotId`, issues);
    const contractId = requiredString(record, "contractId", `${path}.contractId`, issues);
    const bid = requiredString(record, "bid", `${path}.bid`, issues);
    const ask = requiredString(record, "ask", `${path}.ask`, issues);
    const sourceRef = requiredString(record, "sourceRef", `${path}.sourceRef`, issues);
    const bidValue = parseInrDecimal(bid);
    const askValue = parseInrDecimal(ask);
    if (snapshotId && contractId) {
      const seenContracts = seenContractsBySnapshot.get(snapshotId) ?? new Set<string>();
      if (seenContracts.has(contractId)) {
        issue(
          issues,
          "DUPLICATE_QUOTE_KEY",
          path,
          "A quote already exists for this snapshot and contract.",
          sourceRef,
        );
      } else {
        seenContracts.add(contractId);
        seenContractsBySnapshot.set(snapshotId, seenContracts);
      }
    }
    if (bid !== undefined && (bidValue === undefined || bidValue <= 0n)) {
      issue(
        issues,
        "INVALID_QUOTE_PRICE",
        `${path}.bid`,
        "Bid must be a positive INR decimal.",
        sourceRef,
      );
    }
    if (ask !== undefined && (askValue === undefined || askValue <= 0n)) {
      issue(
        issues,
        "INVALID_QUOTE_PRICE",
        `${path}.ask`,
        "Ask must be a positive INR decimal.",
        sourceRef,
      );
    }
    if (bidValue !== undefined && askValue !== undefined && bidValue > askValue) {
      issue(issues, "BID_ABOVE_ASK", path, "Bid must not exceed ask.", sourceRef);
    }

    const snapshot = snapshotId ? snapshotsById.get(snapshotId) : undefined;
    const contract = contractId ? contractsById.get(contractId) : undefined;
    if (snapshotId && !snapshot && !declaredSnapshotIds.has(snapshotId)) {
      issue(
        issues,
        "UNKNOWN_SNAPSHOT",
        `${path}.snapshotId`,
        `Unknown snapshot ${snapshotId}.`,
        sourceRef,
      );
    }
    if (contractId && !contract && !declaredContractIds.has(contractId)) {
      issue(
        issues,
        "UNKNOWN_CONTRACT",
        `${path}.contractId`,
        `Unknown contract ${contractId}.`,
        sourceRef,
      );
    }
    if (snapshot && contract) {
      if (
        snapshot.value.exchange !== contract.exchange ||
        snapshot.value.underlying !== contract.underlying
      ) {
        issue(
          issues,
          "CONTRACT_MISMATCH",
          path,
          "Quote contract does not match the snapshot exchange and underlying.",
          sourceRef,
        );
      }
      if (
        snapshot.timestamp.localDate < contract.listedFrom ||
        snapshot.timestamp.localDate > contract.listedThrough ||
        snapshot.timestamp.localDate > contract.expiryDate
      ) {
        issue(
          issues,
          "CONTRACT_NOT_LISTED",
          path,
          "Quote falls outside the contract listing validity.",
          sourceRef,
        );
      }
      const tick = parseInrDecimal(contract.tickSize);
      if (
        tick !== undefined &&
        tick > 0n &&
        ((bidValue !== undefined && bidValue > 0n && bidValue % tick !== 0n) ||
          (askValue !== undefined && askValue > 0n && askValue % tick !== 0n))
      ) {
        issue(
          issues,
          "OFF_TICK_QUOTE",
          path,
          `Bid and ask must align to contract tick ${contract.tickSize}.`,
          sourceRef,
        );
      }
    }

    if (
      !snapshotId ||
      !contractId ||
      !bid ||
      bidValue === undefined ||
      bidValue <= 0n ||
      !ask ||
      askValue === undefined ||
      askValue <= 0n ||
      !sourceRef
    ) {
      continue;
    }
    quotes.push({ snapshotId, contractId, bid, ask, sourceRef });
  }

  return quotes;
}

function parseEquityBars(
  values: readonly unknown[],
  calendarByDate: ReadonlyMap<string, ExchangeCalendarDay>,
  declaredCalendarDates: ReadonlySet<string>,
  diagnostics: ValidationDiagnostic[],
  issues: ValidationIssue[],
): ParsedBar[] {
  const bars: ParsedBar[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();

  for (const [index, value] of values.entries()) {
    const path = `$.equityBars[${index}]`;
    const record = requiredRecord(value, path, issues);
    if (!record) {
      continue;
    }
    const barId = requiredString(record, "barId", `${path}.barId`, issues);
    const exchange = requiredString(record, "exchange", `${path}.exchange`, issues);
    const symbol = requiredString(record, "symbol", `${path}.symbol`, issues);
    const interval = requiredString(record, "interval", `${path}.interval`, issues);
    const sessionDate = readDate(record, "sessionDate", `${path}.sessionDate`, issues);
    const openTime = readTimestamp(record, "openTime", `${path}.openTime`, issues);
    const closeTime = readTimestamp(record, "closeTime", `${path}.closeTime`, issues);
    const priceBasis = requiredString(record, "priceBasis", `${path}.priceBasis`, issues);
    const open = requiredString(record, "open", `${path}.open`, issues);
    const high = requiredString(record, "high", `${path}.high`, issues);
    const low = requiredString(record, "low", `${path}.low`, issues);
    const close = requiredString(record, "close", `${path}.close`, issues);
    const volume = optionalString(record, "volume", `${path}.volume`, issues);
    const sourceRef = requiredString(record, "sourceRef", `${path}.sourceRef`, issues);
    const openValue = parseInrDecimal(open);
    const highValue = parseInrDecimal(high);
    const lowValue = parseInrDecimal(low);
    const closeValue = parseInrDecimal(close);

    if (barId && seenIds.has(barId)) {
      issue(
        issues,
        "DUPLICATE_EQUITY_BAR_ID",
        `${path}.barId`,
        `Equity bar ID ${barId} appears more than once.`,
        sourceRef,
      );
    } else if (barId) {
      seenIds.add(barId);
    }
    if (exchange !== undefined && exchange !== "NSE") {
      issue(issues, "INVALID_VALUE", `${path}.exchange`, "Only NSE is supported in v1.", sourceRef);
    }
    if (
      interval !== undefined &&
      !SUPPORTED_EQUITY_INTERVALS.includes(interval as EquityInterval)
    ) {
      issue(issues, "INVALID_VALUE", `${path}.interval`, "Expected 5m, 15m, 1h, or 1d.", sourceRef);
    }
    if (priceBasis !== undefined && priceBasis !== "raw") {
      issue(
        issues,
        "ADJUSTED_EQUITY_UNSUPPORTED",
        `${path}.priceBasis`,
        "V1 accepts only raw, unadjusted equity prices.",
        sourceRef,
      );
    }
    for (const [field, parsed] of [
      ["open", openValue],
      ["high", highValue],
      ["low", lowValue],
      ["close", closeValue],
    ] as const) {
      if (parsed === undefined || parsed <= 0n) {
        issue(
          issues,
          "INVALID_EQUITY_PRICE",
          `${path}.${field}`,
          "OHLC values must be positive INR decimals.",
          sourceRef,
        );
      }
    }
    if (
      openValue !== undefined &&
      highValue !== undefined &&
      lowValue !== undefined &&
      closeValue !== undefined &&
      (lowValue > highValue ||
        openValue < lowValue ||
        openValue > highValue ||
        closeValue < lowValue ||
        closeValue > highValue)
    ) {
      issue(
        issues,
        "INVALID_OHLC_BOUNDS",
        path,
        "Low and high must bound both open and close.",
        sourceRef,
      );
    }
    if (volume !== undefined && !isNonNegativeWholeNumber(volume)) {
      issue(
        issues,
        "INVALID_VOLUME",
        `${path}.volume`,
        "Volume must be a non-negative whole-number string.",
        sourceRef,
      );
    }

    if (openTime && closeTime && sessionDate) {
      if (
        openTime.parsed.localDate !== sessionDate.value ||
        closeTime.parsed.localDate !== sessionDate.value ||
        openTime.parsed.epochMs >= closeTime.parsed.epochMs
      ) {
        issue(
          issues,
          "INVALID_BAR_TIME",
          path,
          "Bar timestamps must increase within the declared session date.",
          sourceRef,
        );
      }
      const calendarDay = calendarByDate.get(sessionDate.value);
      if (!calendarDay) {
        if (!declaredCalendarDates.has(sessionDate.value)) {
          issue(
            issues,
            "UNKNOWN_SESSION_DATE",
            `${path}.sessionDate`,
            `No calendar classification exists for ${sessionDate.value}.`,
            sourceRef,
          );
        }
      } else if (calendarDay.status === "closed") {
        issue(
          issues,
          "OBSERVATION_ON_CLOSED_SESSION",
          `${path}.sessionDate`,
          `Bar falls on confirmed closure ${sessionDate.value}.`,
          sourceRef,
        );
      } else {
        const sessionOpen = parseTimestamp(calendarDay.sessionOpen);
        const sessionClose = parseTimestamp(calendarDay.sessionClose);
        if (
          !sessionOpen ||
          !sessionClose ||
          openTime.parsed.epochMs < sessionOpen.epochMs ||
          closeTime.parsed.epochMs > sessionClose.epochMs
        ) {
          issue(
            issues,
            "OBSERVATION_OUTSIDE_SESSION",
            path,
            "Bar falls outside the supplied open session.",
            sourceRef,
          );
        } else if (
          interval !== undefined &&
          SUPPORTED_EQUITY_INTERVALS.includes(interval as EquityInterval)
        ) {
          const openEpochMs = openTime.parsed.epochMs;
          const closeEpochMs = closeTime.parsed.epochMs;
          let matchesInterval = false;
          if (interval === "1d") {
            matchesInterval =
              openEpochMs === sessionOpen.epochMs && closeEpochMs === sessionClose.epochMs;
          } else {
            const durationMs =
              interval === "5m" ? 5 * 60_000 : interval === "15m" ? 15 * 60_000 : 60 * 60_000;
            const offsetMs = openEpochMs - sessionOpen.epochMs;
            const expectedClose = Math.min(openEpochMs + durationMs, sessionClose.epochMs);
            matchesInterval = offsetMs % durationMs === 0 && closeEpochMs === expectedClose;
          }
          if (!matchesInterval) {
            issue(
              issues,
              "INVALID_BAR_INTERVAL",
              path,
              "Bar timestamps do not match the declared interval and supplied session.",
              sourceRef,
            );
          }
        }
      }
    }

    const supportedInterval = SUPPORTED_EQUITY_INTERVALS.includes(interval as EquityInterval);
    const streamKey =
      exchange && symbol && interval ? `${exchange}|${symbol}|${interval}` : undefined;
    const barKey = streamKey && openTime ? `${streamKey}|${openTime.parsed.epochMs}` : undefined;
    if (barKey && seenKeys.has(barKey)) {
      issue(
        issues,
        "DUPLICATE_EQUITY_BAR_KEY",
        path,
        "An equity bar already exists for this stream and opening time.",
        sourceRef,
      );
    } else if (barKey) {
      seenKeys.add(barKey);
    }

    if (
      !barId ||
      exchange !== "NSE" ||
      !symbol ||
      !interval ||
      !supportedInterval ||
      !sessionDate ||
      !openTime ||
      !closeTime ||
      priceBasis !== "raw" ||
      !open ||
      openValue === undefined ||
      openValue <= 0n ||
      !high ||
      highValue === undefined ||
      highValue <= 0n ||
      !low ||
      lowValue === undefined ||
      lowValue <= 0n ||
      !close ||
      closeValue === undefined ||
      closeValue <= 0n ||
      !sourceRef ||
      !streamKey
    ) {
      continue;
    }

    const bar: EquityBar = {
      barId,
      exchange,
      symbol,
      interval: interval as EquityInterval,
      sessionDate: sessionDate.value,
      openTime: openTime.value,
      closeTime: closeTime.value,
      priceBasis: "raw",
      open,
      high,
      low,
      close,
      sourceRef,
      ...(volume === undefined ? {} : { volume }),
    };
    bars.push({
      closeEpochMs: closeTime.parsed.epochMs,
      index,
      openEpochMs: openTime.parsed.epochMs,
      streamKey,
      value: bar,
    });
  }

  const chronologicalBars = [...bars].sort(
    (left, right) =>
      compareText(left.streamKey, right.streamKey) ||
      left.openEpochMs - right.openEpochMs ||
      compareText(left.value.barId, right.value.barId),
  );
  for (let index = 1; index < chronologicalBars.length; index += 1) {
    const previous = chronologicalBars[index - 1];
    const current = chronologicalBars[index];
    if (
      previous &&
      current &&
      previous.streamKey === current.streamKey &&
      current.openEpochMs < previous.closeEpochMs
    ) {
      issue(
        issues,
        "OVERLAPPING_EQUITY_BAR",
        `$.equityBars[${current.index}]`,
        "Equity bars in one stream must not overlap.",
        current.value.sourceRef,
      );
    }
    if (
      previous &&
      current &&
      previous.streamKey === current.streamKey &&
      current.openEpochMs > previous.closeEpochMs
    ) {
      const expectedOpen =
        previous.value.sessionDate === current.value.sessionDate
          ? previous.value.closeTime
          : [...calendarByDate.values()]
              .filter(
                (day): day is OpenCalendarDay =>
                  day.status === "open" &&
                  day.date > previous.value.sessionDate &&
                  day.date <= current.value.sessionDate,
              )
              .sort((left, right) => compareText(left.date, right.date))[0]?.sessionOpen;
      const expectedTimestamp = expectedOpen ? parseTimestamp(expectedOpen) : undefined;
      if (expectedTimestamp && current.openEpochMs > expectedTimestamp.epochMs) {
        diagnostics.push({
          code: "MISSING_EQUITY_BAR",
          path: `$.equityBars[${current.index}].openTime`,
          message: `Expected the next ${current.value.interval} bar at ${expectedOpen}.`,
          sourceRef: current.value.sourceRef,
        });
      }
    }
  }

  return bars;
}

function normalizedIssues(issues: ValidationIssue[]): readonly ValidationIssue[] {
  return [...issues].sort(
    (left, right) =>
      compareText(left.path, right.path) ||
      compareText(left.code, right.code) ||
      compareText(left.message, right.message),
  );
}

function normalizedDiagnostics(
  diagnostics: ValidationDiagnostic[],
): readonly ValidationDiagnostic[] {
  return [...diagnostics].sort(
    (left, right) =>
      compareText(left.path, right.path) ||
      compareText(left.code, right.code) ||
      compareText(left.message, right.message),
  );
}

export function validateAndNormalizeDataset(input: unknown): DatasetValidationResult {
  const issues: ValidationIssue[] = [];
  const diagnostics: ValidationDiagnostic[] = [];
  const root = requiredRecord(input, "$", issues);
  if (!root) {
    return { ok: false, issues: normalizedIssues(issues), diagnostics: [] };
  }

  const schemaVersion = requiredString(root, "schemaVersion", "$.schemaVersion", issues);
  const datasetId = requiredString(root, "datasetId", "$.datasetId", issues);
  const contentDigest = requiredString(root, "contentDigest", "$.contentDigest", issues);
  const timestampZone = requiredString(root, "timestampZone", "$.timestampZone", issues);
  const coverage = parseCoverage(root.coverage, issues);
  const provenance = parseProvenance(root.provenance, issues);

  if (schemaVersion !== undefined && schemaVersion !== CANONICAL_DATASET_SCHEMA_VERSION) {
    issue(
      issues,
      "INVALID_VALUE",
      "$.schemaVersion",
      `Expected schema version ${CANONICAL_DATASET_SCHEMA_VERSION}.`,
    );
  }
  if (timestampZone !== undefined && timestampZone !== CANONICAL_TIMESTAMP_ZONE) {
    issue(
      issues,
      "UNSUPPORTED_TIMESTAMP_ZONE",
      "$.timestampZone",
      `Expected ${CANONICAL_TIMESTAMP_ZONE}.`,
    );
  }

  const calendarInput = requiredArray(root, "exchangeCalendar", "$.exchangeCalendar", issues);
  const contractInput = requiredArray(root, "optionContracts", "$.optionContracts", issues);
  const snapshotInput = requiredArray(root, "optionSnapshots", "$.optionSnapshots", issues);
  const quoteInput = requiredArray(root, "optionQuotes", "$.optionQuotes", issues);
  const equityInput = requiredArray(root, "equityBars", "$.equityBars", issues);

  const calendarDeclarations: ParsedCalendarDeclaration[] = [];
  const parsedCalendar = calendarInput
    ? parseCalendar(calendarInput, calendarDeclarations, issues)
    : [];
  validateCalendarCoverage(calendarDeclarations, coverage, issues);
  const calendar = parsedCalendar.map((day) => day.value);
  const calendarByDate = new Map(calendar.map((day) => [day.date, day]));
  const declaredCalendarDates = new Set(calendarDeclarations.map((day) => day.date));
  const declaredCalendarStatuses = new Map(
    calendarDeclarations.map((day) => [day.date, day.status] as const),
  );
  const declaredContractIds = new Set<string>();
  const contracts = contractInput
    ? parseContracts(contractInput, declaredCalendarStatuses, declaredContractIds, issues)
    : [];
  const contractsById = new Map(contracts.map((contract) => [contract.contractId, contract]));
  const declaredSnapshotIds = new Set<string>();
  const snapshots = snapshotInput
    ? parseSnapshots(
        snapshotInput,
        calendarByDate,
        declaredCalendarDates,
        declaredSnapshotIds,
        issues,
      )
    : [];
  const snapshotsById = new Map(snapshots.map((snapshot) => [snapshot.value.snapshotId, snapshot]));
  const quotes = quoteInput
    ? parseQuotes(
        quoteInput,
        snapshotsById,
        contractsById,
        declaredSnapshotIds,
        declaredContractIds,
        issues,
      )
    : [];
  const bars = equityInput
    ? parseEquityBars(equityInput, calendarByDate, declaredCalendarDates, diagnostics, issues)
    : [];

  if (issues.length > 0) {
    return {
      ok: false,
      issues: normalizedIssues(issues),
      diagnostics: normalizedDiagnostics(diagnostics),
    };
  }
  if (
    schemaVersion !== CANONICAL_DATASET_SCHEMA_VERSION ||
    !datasetId ||
    !contentDigest ||
    timestampZone !== CANONICAL_TIMESTAMP_ZONE ||
    !coverage ||
    !provenance
  ) {
    throw new Error("Canonical validation succeeded without required metadata.");
  }

  const sortedSnapshots = [...snapshots].sort(
    (left, right) =>
      left.timestamp.epochMs - right.timestamp.epochMs ||
      compareText(left.value.snapshotId, right.value.snapshotId),
  );
  const snapshotOrder = new Map(
    sortedSnapshots.map((snapshot, index) => [snapshot.value.snapshotId, index]),
  );
  const dataset: CanonicalDataset = {
    schemaVersion,
    datasetId,
    contentDigest,
    timestampZone,
    coverage: coverage.value,
    provenance,
    exchangeCalendar: [...calendar].sort((left, right) => compareText(left.date, right.date)),
    optionContracts: [...contracts].sort((left, right) =>
      compareText(left.contractId, right.contractId),
    ),
    optionSnapshots: sortedSnapshots.map((snapshot) => snapshot.value),
    optionQuotes: [...quotes].sort(
      (left, right) =>
        (snapshotOrder.get(left.snapshotId) ?? Number.MAX_SAFE_INTEGER) -
          (snapshotOrder.get(right.snapshotId) ?? Number.MAX_SAFE_INTEGER) ||
        compareText(left.contractId, right.contractId) ||
        compareText(left.sourceRef, right.sourceRef),
    ),
    equityBars: [...bars]
      .sort(
        (left, right) =>
          left.openEpochMs - right.openEpochMs ||
          compareText(left.streamKey, right.streamKey) ||
          compareText(left.value.barId, right.value.barId),
      )
      .map((bar) => bar.value),
  };

  return { ok: true, dataset, diagnostics: normalizedDiagnostics(diagnostics) };
}
