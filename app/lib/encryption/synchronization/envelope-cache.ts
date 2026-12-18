import type { StoredRecord } from "../vault/vault.types.ts";

export type CachedVault = { records: StoredRecord[]; cursor: number };

/** Holds only what the server already has: ciphertext and metadata, never decrypted values. */
export interface EnvelopeCache {
  load(): Promise<CachedVault | null>;
  save(records: StoredRecord[], cursor: number): Promise<void>;
  clear(): Promise<void>;
}

const DATABASE = "chlatwork-vault-cache";
const RECORDS = "records";
const CURSORS = "cursors";

const settled = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const completed = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });

async function openDatabase() {
  const request = indexedDB.open(DATABASE, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(RECORDS, { keyPath: ["scope", "id"] });
    request.result.createObjectStore(CURSORS, { keyPath: "scope" });
  };
  return settled(request);
}

/** The cache only saves downloads. Private browsing or a full disk must never block the vault. */
export function createIndexedDbCache(scope: string): EnvelopeCache {
  const range = () => IDBKeyRange.bound([scope], [scope, []]);
  async function run<T>(
    mode: IDBTransactionMode,
    work: (transaction: IDBTransaction) => Promise<T> | T,
  ): Promise<T | null> {
    if (typeof indexedDB === "undefined") return null;
    try {
      const database = await openDatabase();
      try {
        const transaction = database.transaction([RECORDS, CURSORS], mode);
        const done = completed(transaction);
        const result = await work(transaction);
        await done;
        return result;
      } finally {
        database.close();
      }
    } catch {
      return null;
    }
  }
  return {
    load: () =>
      run("readonly", async (transaction) => {
        const [cursor, records] = await Promise.all([
          settled(transaction.objectStore(CURSORS).get(scope)),
          settled(transaction.objectStore(RECORDS).getAll(range())),
        ]);
        return cursor
          ? {
              cursor: cursor.cursor as number,
              records: records.map(({ scope: _, ...record }) => record),
            }
          : null;
      }),
    save: async (records, cursor) => {
      // Records and cursor commit together, so a crash cannot skip changes it never stored.
      await run("readwrite", (transaction) => {
        const store = transaction.objectStore(RECORDS);
        for (const record of records) store.put({ ...record, scope });
        transaction.objectStore(CURSORS).put({ scope, cursor });
      });
    },
    clear: async () => {
      await run("readwrite", (transaction) => {
        transaction.objectStore(RECORDS).delete(range());
        transaction.objectStore(CURSORS).delete(scope);
      });
    },
  };
}

export function createMemoryCache(): EnvelopeCache & { contents: CachedVault | null } {
  const cache = {
    contents: null as CachedVault | null,
    load: async () => structuredClone(cache.contents),
    save: async (records: StoredRecord[], cursor: number) => {
      const merged = new Map(
        cache.contents?.records.map((record) => [record.id, record]),
      );
      for (const record of records) merged.set(record.id, structuredClone(record));
      cache.contents = { records: [...merged.values()], cursor };
    },
    clear: async () => {
      cache.contents = null;
    },
  };
  return cache;
}
