import { expect, it } from "vitest";

import { validateAndNormalizeDataset } from "../import";
import { createSyntheticDteCalendarOracle } from "./dte-calendar";

it("keeps the DTE calendar oracle valid under the canonical data contract", () => {
  const result = validateAndNormalizeDataset(createSyntheticDteCalendarOracle());

  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(`Expected a valid DTE oracle, received: ${JSON.stringify(result.issues)}`);
  }
  expect(result.diagnostics).toEqual([]);
});
