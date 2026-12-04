import { type CreateRunRecordInput, createRunRecord, type RunRecordV1 } from "../storage";

export type RecordWorkerResponse =
  | { readonly type: "success"; readonly record: RunRecordV1 }
  | { readonly type: "failure"; readonly message: string };

self.onmessage = (event: MessageEvent<CreateRunRecordInput>) => {
  try {
    self.postMessage({
      type: "success",
      record: createRunRecord(event.data),
    } satisfies RecordWorkerResponse);
  } catch (error) {
    self.postMessage({
      type: "failure",
      message: error instanceof Error ? error.message : "The audit receipt could not be created.",
    } satisfies RecordWorkerResponse);
  }
};
