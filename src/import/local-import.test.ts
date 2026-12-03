import { afterEach, describe, expect, it, vi } from "vitest";
import { createSyntheticCanonicalDataset } from "../fixtures";
import { CANONICAL_JSON_IMPORT_V1, importCanonicalJson } from "./local-import";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("versioned local canonical import", () => {
  it("rejects malformed direct API requests without throwing", () => {
    expect(importCanonicalJson(null as never)).toEqual({
      ok: false,
      code: "INVALID_REQUEST",
      message: "Malformed local import request.",
    });
  });

  it("normalizes canonical JSON and reports deterministic coverage", () => {
    const source = createSyntheticCanonicalDataset();
    const reversed = {
      ...source,
      exchangeCalendar: [...source.exchangeCalendar].reverse(),
      equityBars: [...source.equityBars].reverse(),
    };

    const first = importCanonicalJson({
      format: CANONICAL_JSON_IMPORT_V1,
      text: JSON.stringify(reversed),
    });
    const second = importCanonicalJson({
      format: CANONICAL_JSON_IMPORT_V1,
      text: JSON.stringify(reversed),
    });

    expect(first).toEqual(second);
    expect(first).toMatchObject({
      ok: true,
      report: {
        schemaVersion: "1",
        datasetId: "synthetic-canonical-v1",
        coverage: { from: "2026-01-05", through: "2026-01-06" },
        provenanceKind: "synthetic",
        counts: {
          calendarDays: 2,
          openSessions: 1,
          closedSessions: 1,
          optionContracts: 2,
          optionSnapshots: 1,
          optionQuotes: 2,
          equityBars: 2,
          equityStreams: 1,
        },
        diagnostics: [],
      },
    });
    if (!first.ok) throw new Error("Expected import success.");
    expect(first.dataset.exchangeCalendar.map((day) => day.date)).toEqual([
      "2026-01-05",
      "2026-01-06",
    ]);
    expect(first.dataset.equityBars.map((bar) => bar.barId)).toEqual([
      "RELIANCE-5m-20260105-0915",
      "RELIANCE-5m-20260105-0920",
    ]);
  });

  it("returns a stable parse failure without throwing or echoing private text", () => {
    const privateText = '{"account":"PRIVATE-ACCOUNT",';
    const result = importCanonicalJson({
      format: CANONICAL_JSON_IMPORT_V1,
      text: privateText,
    });

    expect(result).toEqual({
      ok: false,
      code: "INVALID_JSON",
      message: "The selected file is not valid JSON.",
    });
    expect(JSON.stringify(result)).not.toContain("PRIVATE-ACCOUNT");
  });

  it("surfaces structural issues before producing a dataset or report", () => {
    const source = createSyntheticCanonicalDataset();
    const result = importCanonicalJson({
      format: CANONICAL_JSON_IMPORT_V1,
      text: JSON.stringify({ ...source, optionQuotes: undefined }),
    });

    expect(result).toMatchObject({
      ok: false,
      code: "INVALID_DATASET",
      issues: [{ code: "REQUIRED", path: "$.optionQuotes" }],
    });
    expect(result).not.toHaveProperty("dataset");
    expect(result).not.toHaveProperty("report");
  });

  it("rejects unknown import format versions deterministically", () => {
    expect(
      importCanonicalJson({
        format: "backtest-trace/canonical-json@2" as typeof CANONICAL_JSON_IMPORT_V1,
        text: "{}",
      }),
    ).toEqual({
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      message: "Unsupported local import format.",
    });
  });

  it("never invokes a network API", () => {
    const fetchProbe = vi.fn();
    vi.stubGlobal("fetch", fetchProbe);

    importCanonicalJson({
      format: CANONICAL_JSON_IMPORT_V1,
      text: JSON.stringify(createSyntheticCanonicalDataset()),
    });

    expect(fetchProbe).not.toHaveBeenCalled();
  });
});
