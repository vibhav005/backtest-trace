import { describe, expect, it, vi } from "vitest";
import { openRunHistoryDatabase, RUN_RECORD_STORE, upgradeRunHistoryDatabase } from "./indexeddb";

describe("IndexedDB schema migration", () => {
  it("creates the v1 run-record store on a fresh database", () => {
    const createObjectStore = vi.fn();
    upgradeRunHistoryDatabase(
      { objectStoreNames: { contains: () => false }, createObjectStore } as unknown as IDBDatabase,
      0,
    );
    expect(createObjectStore).toHaveBeenCalledWith(RUN_RECORD_STORE, { keyPath: "runId" });
  });

  it("does not recreate an existing store during an upgrade", () => {
    const createObjectStore = vi.fn();
    upgradeRunHistoryDatabase(
      { objectStoreNames: { contains: () => true }, createObjectStore } as unknown as IDBDatabase,
      1,
    );
    expect(createObjectStore).not.toHaveBeenCalled();
  });

  it("keeps a blocked open pending and closes the connection on version changes", async () => {
    const close = vi.fn();
    const database = { close, onversionchange: null } as unknown as IDBDatabase;
    const request = { result: database, error: null } as unknown as IDBOpenDBRequest;
    const factory = { open: () => request } as unknown as IDBFactory;
    const opened = openRunHistoryDatabase(factory);
    request.onblocked?.(new Event("blocked") as IDBVersionChangeEvent);
    let settled = false;
    void opened.finally(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    request.onsuccess?.(new Event("success"));
    await expect(opened).resolves.toBe(database);
    database.onversionchange?.(new Event("versionchange") as IDBVersionChangeEvent);
    expect(close).toHaveBeenCalledOnce();
  });
});
