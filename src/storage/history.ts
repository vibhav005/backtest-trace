import { type RunRecordV1, validateRunRecord } from "./run-record";

export interface RunRecordStore {
  put(runId: string, value: unknown): Promise<void>;
  get(runId: string): Promise<unknown>;
  getAll(): Promise<readonly unknown[]>;
  delete(runId: string): Promise<void>;
  clear(): Promise<void>;
}

export interface RunHistory {
  save(record: RunRecordV1): Promise<void>;
  get(runId: string): Promise<RunRecordV1 | undefined>;
  list(): Promise<readonly RunRecordV1[]>;
  delete(runId: string): Promise<void>;
  clear(): Promise<void>;
}

export function createRunHistory(store: RunRecordStore): RunHistory {
  return {
    async save(record) {
      const valid = validateRunRecord(record);
      await store.put(valid.runId, valid);
    },
    async get(runId) {
      const value = await store.get(runId);
      return value === undefined ? undefined : validateRunRecord(value);
    },
    async list() {
      return (await store.getAll())
        .map(validateRunRecord)
        .sort(
          (left, right) =>
            right.savedAt.localeCompare(left.savedAt) || left.runId.localeCompare(right.runId),
        );
    },
    async delete(runId) {
      await store.delete(runId);
    },
    async clear() {
      await store.clear();
    },
  };
}
