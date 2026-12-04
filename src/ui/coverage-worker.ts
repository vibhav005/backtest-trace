import type { CanonicalDataset } from "../domain";
import { hasOptionCoverage } from "./investigation";

interface CoverageRequest {
  readonly requestId: string;
  readonly dataset: CanonicalDataset;
  readonly series: "weekly" | "monthly";
  readonly expiryDate: string;
}

export interface CoverageResponse {
  readonly requestId: string;
  readonly entryReady: boolean;
}

self.onmessage = (event: MessageEvent<CoverageRequest>) => {
  self.postMessage({
    requestId: event.data.requestId,
    entryReady: hasOptionCoverage(event.data.dataset, event.data.series, event.data.expiryDate),
  } satisfies CoverageResponse);
};
