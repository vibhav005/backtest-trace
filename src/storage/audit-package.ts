import { RunRecordError, type RunRecordV1, validateRunRecord } from "./run-record";

export const AUDIT_PACKAGE_FORMAT = "backtest-trace/audit-package@1" as const;

export class AuditPackageError extends Error {
  constructor(
    readonly code: "CORRUPT_RECORD" | "INVALID_JSON" | "UNSUPPORTED_VERSION",
    message: string,
  ) {
    super(message);
    this.name = "AuditPackageError";
  }
}

function encode(value: unknown, ancestors: Set<object>): unknown {
  if (typeof value === "bigint") return { $bigint: value.toString(10) };
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value))
      throw new AuditPackageError("CORRUPT_RECORD", "Audit values must be finite.");
    return value;
  }
  if (typeof value !== "object")
    throw new AuditPackageError("CORRUPT_RECORD", "Audit value is not serializable.");
  if (ancestors.has(value))
    throw new AuditPackageError("CORRUPT_RECORD", "Audit value contains a cycle.");
  ancestors.add(value);
  const encoded = Array.isArray(value)
    ? value.map((item) => encode(item, ancestors))
    : Object.fromEntries(
        Object.entries(value)
          .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
          .map(([key, item]) => [key, encode(item, ancestors)]),
      );
  ancestors.delete(value);
  return encoded;
}

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (typeof value !== "object" || value === null) return value;
  const entries = Object.entries(value);
  if ("$bigint" in value) {
    if (
      entries.length !== 1 ||
      typeof (value as { $bigint?: unknown }).$bigint !== "string" ||
      !/^-?(?:0|[1-9]\d*)$/.test((value as { $bigint: string }).$bigint)
    ) {
      throw new AuditPackageError("CORRUPT_RECORD", "Invalid exact-integer encoding.");
    }
    return BigInt((value as { $bigint: string }).$bigint);
  }
  return Object.fromEntries(entries.map(([key, item]) => [key, decode(item)]));
}

export function exportAuditPackage(record: RunRecordV1): string {
  const valid = validateRunRecord(record);
  return JSON.stringify(encode({ format: AUDIT_PACKAGE_FORMAT, record: valid }, new Set()));
}

export function importAuditPackage(text: string): RunRecordV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new AuditPackageError("INVALID_JSON", "Audit package is not valid JSON.");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new AuditPackageError("CORRUPT_RECORD", "Audit package envelope is invalid.");
  }
  const envelope = parsed as Record<string, unknown>;
  if (envelope.format !== AUDIT_PACKAGE_FORMAT) {
    if (typeof envelope.format === "string")
      throw new AuditPackageError(
        "UNSUPPORTED_VERSION",
        `Unsupported audit package format: ${envelope.format}.`,
      );
    throw new AuditPackageError("CORRUPT_RECORD", "Audit package format is missing.");
  }
  try {
    return validateRunRecord(decode(envelope.record));
  } catch (error) {
    if (error instanceof AuditPackageError) throw error;
    if (error instanceof RunRecordError) throw new AuditPackageError(error.code, error.message);
    throw error;
  }
}
