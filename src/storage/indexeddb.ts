import type { RunRecordStore } from "./history";

export const RUN_HISTORY_DATABASE = "backtest-trace";
export const RUN_HISTORY_DATABASE_VERSION = 1;
export const RUN_RECORD_STORE = "run-records";

export function upgradeRunHistoryDatabase(database: IDBDatabase, _oldVersion: number): void {
  if (!database.objectStoreNames.contains(RUN_RECORD_STORE)) {
    database.createObjectStore(RUN_RECORD_STORE, { keyPath: "runId" });
  }
}

function requestResult<T>(request: IDBRequest<T>, transaction?: IDBTransaction): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      if (!transaction) resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
    if (transaction) {
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction failed."));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction was aborted."));
    }
  });
}

export function openRunHistoryDatabase(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(RUN_HISTORY_DATABASE, RUN_HISTORY_DATABASE_VERSION);
    request.onupgradeneeded = (event) =>
      upgradeRunHistoryDatabase(request.result, event.oldVersion);
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error("Unable to open local run history."));
    request.onblocked = () => {
      // A blocked open can still succeed after the older tab closes.
    };
  });
}

export class IndexedDbRunRecordStore implements RunRecordStore {
  constructor(private readonly database: IDBDatabase) {}

  private store(mode: IDBTransactionMode): IDBObjectStore {
    return this.database.transaction(RUN_RECORD_STORE, mode).objectStore(RUN_RECORD_STORE);
  }

  async put(_runId: string, value: unknown): Promise<void> {
    const store = this.store("readwrite");
    await requestResult(store.put(value), store.transaction);
  }

  async get(runId: string): Promise<unknown> {
    return requestResult(this.store("readonly").get(runId));
  }

  async getAll(): Promise<readonly unknown[]> {
    return requestResult(this.store("readonly").getAll());
  }

  async delete(runId: string): Promise<void> {
    const store = this.store("readwrite");
    await requestResult(store.delete(runId), store.transaction);
  }

  async clear(): Promise<void> {
    const store = this.store("readwrite");
    await requestResult(store.clear(), store.transaction);
  }

  close(): void {
    this.database.close();
  }
}
