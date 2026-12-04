import { describe, expect, it } from "vitest";
import { createCoverageReport } from "../import";
import { exportAuditPackage, importAuditPackage } from "./audit-package";
import { createRunRecord } from "./run-record";
import { successfulRun } from "./test-support";

function syntheticRecord() {
  const { dataset, result } = successfulRun("run-iron-condor");
  return createRunRecord({
    runId: "portable-condor",
    savedAt: "2026-12-03T10:00:00.000Z",
    engineVersion: "0.1.0",
    dataset,
    coverage: createCoverageReport(dataset, []),
    configuration: {
      expiryDate: "2026-01-20",
      series: "weekly",
      profitTargetPercent: "50",
      stopLossPercent: "100",
    },
    strategy: "iron-condor",
    result,
  });
}

describe("portable audit packages", () => {
  it("exports deterministically and restores exact bigint values", () => {
    const record = syntheticRecord();
    const first = exportAuditPackage(record);
    const second = exportAuditPackage(record);
    expect(first).toBe(second);
    expect(first).toContain('"format":"backtest-trace/audit-package@1"');
    expect(first).toContain('"$bigint":"16000"');
    expect(importAuditPackage(first)).toEqual(record);
  });

  it("reconciles the exported synthetic receipt to its ledger", () => {
    const restored = importAuditPackage(exportAuditPackage(syntheticRecord()));
    const netCash = restored.fills.reduce((total, fill) => total + fill.netCashPaise, 0n);
    expect(restored.summary.netPnlPaise).toBe(netCash);
    expect(restored.fees.brokeragePaise).toBe(
      restored.fills.reduce((total, fill) => total + fill.brokeragePaise, 0n),
    );
  });

  it("fails clearly for invalid JSON, unsupported versions, and corrupt payloads", () => {
    expect(() => importAuditPackage("{")).toThrowError(
      expect.objectContaining({ code: "INVALID_JSON" }),
    );
    expect(() =>
      importAuditPackage('{"format":"backtest-trace/audit-package@99","record":{}}'),
    ).toThrowError(expect.objectContaining({ code: "UNSUPPORTED_VERSION" }));
    expect(() =>
      importAuditPackage('{"format":"backtest-trace/audit-package@1","record":{}}'),
    ).toThrowError(expect.objectContaining({ code: "CORRUPT_RECORD" }));
  });
});
