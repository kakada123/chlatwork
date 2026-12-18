import {
  VaultError,
  type EncryptedRecord,
} from "../crypto/crypto.types.ts";
import { decryptRecord, encryptRecord } from "../crypto/encryption.service.ts";
import type { VaultSession } from "../vault/vault.store.ts";
import {
  httpStatus,
  type RecordChanges,
  type StoredRecord,
  type VaultTransport,
} from "../vault/vault.types.ts";
import type { EnvelopeCache } from "./envelope-cache.ts";

/** Express accepts 100 KB of JSON; stay clearly below it whatever the record sizes are. */
const MAX_BATCH_BYTES = 80_000;
const MAX_BATCH_RECORDS = 50;
const CRYPTO_CHUNK = 250;

export type LocalRecord<T> = {
  id: string;
  recordType: string;
  revision: number;
  keyVersion: number;
  value: T;
};

export type LocalChanges<T> = {
  /** `baseRevision` is the revision the edit started from; 0 creates a record. */
  upserts: { id: string; recordType: string; baseRevision: number; value: T }[];
  deletes: { id: string; baseRevision: number }[];
};

const sameValue = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);

/**
 * Keeps one decrypted copy of the vault in memory and exchanges only ciphertext with the server.
 * Unchanged records are decrypted once per unlock; later pulls fetch and decrypt just the changes.
 */
export class EncryptedSyncService<T> {
  readonly #session: VaultSession;
  readonly #transport: VaultTransport;
  readonly #cache: EnvelopeCache;
  readonly #records = new Map<string, LocalRecord<T>>();
  readonly #deleted = new Map<string, number>();
  readonly #decode: (value: unknown, recordType: string) => T;
  readonly #migrating: boolean;
  #cursor = 0;
  /** The newest change this device has seen, kept even when the local copy has to be rebuilt. */
  #floor = 0;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(options: {
    session: VaultSession;
    transport: VaultTransport;
    cache: EnvelopeCache;
    decode: (value: unknown, recordType: string) => T;
    migrating?: boolean;
  }) {
    this.#session = options.session;
    this.#transport = options.transport;
    this.#cache = options.cache;
    this.#decode = options.decode;
    this.#migrating = options.migrating ?? false;
    options.session.onLock(() => {
      this.#records.clear();
      this.#deleted.clear();
      this.#cursor = 0;
    });
  }

  get records(): ReadonlyMap<string, LocalRecord<T>> {
    if (this.#session.locked) throw new VaultError("LOCKED");
    return this.#records;
  }

  /** Warm start from this device's ciphertext, then fetch whatever changed since. */
  open() {
    return this.#serialize(async () => {
      const cached = await this.#cache.load();
      if (cached) {
        try {
          await this.#accept(cached.records);
          this.#cursor = cached.cursor;
        } catch {
          // Damaged, or written under a key that was replaced since. Download again, but still refuse
          // a server that is behind what this device already saw.
          await this.#resetLocalCopy();
          this.#floor = cached.cursor;
        }
      }
      await this.#pull();
    });
  }

  pull() {
    return this.#serialize(() => this.#pull());
  }

  /** Only after the user accepts older server data, for example following a database restore. */
  discardLocalCopy() {
    return this.#serialize(async () => {
      await this.#resetLocalCopy();
      this.#floor = 0;
      await this.#pull();
    });
  }

  save(changes: LocalChanges<T>) {
    return this.#serialize(async () => {
      const pending = {
        upserts: [...changes.upserts],
        deletes: [...changes.deletes],
      };
      while (pending.upserts.length || pending.deletes.length) {
        const { batch, upserts, deletes } = await this.#nextBatch(pending);
        await this.#send(batch, upserts, deletes);
      }
    });
  }

  /** Moves every record to the session's current key. Safe to interrupt and run again. */
  reencrypt(onProgress?: (done: number, total: number) => void) {
    return this.#serialize(async () => {
      await this.#pull();
      const outdated = () =>
        [...this.#records.values()].filter(
          (record) => record.keyVersion !== this.#session.keyVersion,
        );
      const total = outdated().length;
      let conflicts = 0;
      for (let queue = outdated(); queue.length; queue = outdated()) {
        onProgress?.(total - queue.length, total);
        const { batch, upserts, deletes } = await this.#nextBatch({
          upserts: queue.map((record) => ({
            id: record.id,
            recordType: record.recordType,
            baseRevision: record.revision,
            value: record.value,
          })),
          deletes: [],
        });
        try {
          await this.#send(batch, upserts, deletes);
          conflicts = 0;
        } catch (error) {
          // Another device edited the batch or is rotating too. Its changes were just pulled.
          const conflict =
            error instanceof VaultError && error.code === "CONFLICT";
          if (!conflict || (conflicts += 1) > 5) throw error;
        }
      }
      onProgress?.(total, total);
    });
  }

  /** One operation at a time keeps the cursor, the map, and revision numbers consistent. */
  #serialize<R>(work: () => Promise<R>): Promise<R> {
    const run = this.#queue.then(() => {
      if (this.#session.locked) throw new VaultError("LOCKED");
      return work();
    });
    this.#queue = run.catch(() => undefined);
    return run;
  }

  async #pull() {
    for (;;) {
      const page = await this.#transport.getRecords(this.#cursor);
      if (page.vaultId !== this.#session.context.vaultId)
        throw new VaultError("KEYS_CHANGED");
      // A server that lost changes this device already holds is either restored or lying.
      if (page.lastSeq < Math.max(this.#cursor, this.#floor)) throw new VaultError("ROLLBACK");
      await this.#accept(page.records);
      if (page.cursor !== this.#cursor) {
        this.#cursor = page.cursor;
        await this.#cache.save(page.records, page.cursor);
      }
      if (!page.hasMore) return;
    }
  }

  /** Decrypts a whole page before applying any of it, so a bad record cannot leave half a state. */
  async #accept(records: StoredRecord[]) {
    const opened: (LocalRecord<T> | StoredRecord)[] = [];
    for (let index = 0; index < records.length; index += CRYPTO_CHUNK)
      opened.push(
        ...(await Promise.all(
          records
            .slice(index, index + CRYPTO_CHUNK)
            .map((record) => (record.deleted ? record : this.#open(record))),
        )),
      );
    if (this.#session.locked) throw new VaultError("LOCKED");
    for (const record of opened) {
      const known =
        this.#records.get(record.id)?.revision ??
        this.#deleted.get(record.id) ??
        0;
      if (record.revision < known) throw new VaultError("ROLLBACK");
    }
    for (const record of opened) {
      if ("value" in record) {
        this.#records.set(record.id, record);
        continue;
      }
      this.#records.delete(record.id);
      this.#deleted.set(record.id, record.revision);
    }
  }

  async #open(record: StoredRecord): Promise<LocalRecord<T>> {
    const { context } = this.#session;
    if (
      record.ownerId !== context.ownerId ||
      record.nonce === null ||
      record.ciphertext === null
    )
      throw new VaultError("TAMPERED");
    const value = await decryptRecord(
      context,
      this.#session.key(record.keyVersion),
      record as EncryptedRecord,
    );
    return {
      id: record.id,
      recordType: record.recordType,
      revision: record.revision,
      keyVersion: record.keyVersion,
      value: this.#decode(value, record.recordType),
    };
  }

  async #nextBatch(pending: LocalChanges<T>) {
    const batch: RecordChanges = { upserts: [], deletes: [] };
    const upserts: LocalChanges<T>["upserts"] = [];
    let bytes = 0;
    while (pending.upserts.length && upserts.length < MAX_BATCH_RECORDS) {
      const change = pending.upserts[0]!;
      const encrypted = await encryptRecord(
        this.#session.context,
        this.#session.key(this.#session.keyVersion),
        {
          id: change.id,
          recordType: change.recordType,
          revision: change.baseRevision + 1,
          keyVersion: this.#session.keyVersion,
        },
        change.value,
      );
      const size = encrypted.ciphertext.length + 300;
      if (upserts.length && bytes + size > MAX_BATCH_BYTES) break;
      bytes += size;
      batch.upserts.push(encrypted);
      upserts.push(change);
      pending.upserts.shift();
    }
    const deletes = pending.upserts.length
      ? []
      : pending.deletes.splice(0, MAX_BATCH_RECORDS);
    batch.deletes = deletes.map(({ id, baseRevision }) => ({
      id,
      revision: baseRevision + 1,
    }));
    return { batch, upserts, deletes };
  }

  async #send(
    batch: RecordChanges,
    upserts: LocalChanges<T>["upserts"],
    deletes: LocalChanges<T>["deletes"],
  ) {
    let result: { previousSeq: number; lastSeq: number };
    try {
      result = await this.#transport.saveRecords({
        ...batch,
        vaultId: this.#session.context.vaultId,
        migrating: this.#migrating,
      });
    } catch (error) {
      const status = httpStatus(error);
      if (status !== undefined && status !== 409 && status < 500) throw error;
      // The write may have landed even though its response did not. Ask the server, never guess.
      await this.#pull();
      const applied =
        upserts.every(({ id, value }) => {
          const current = this.#records.get(id);
          // Re-encryption keeps the value, so only the key version proves that it was stored.
          return (
            current?.keyVersion === this.#session.keyVersion &&
            sameValue(current.value, value)
          );
        }) && deletes.every(({ id }) => !this.#records.has(id));
      if (applied) return;
      if (status !== 409) throw error;
      const vault = await this.#transport.getVault();
      throw new VaultError(
        vault.status !== "NONE" && vault.keyVersion !== this.#session.keyVersion
          ? "KEYS_CHANGED"
          : "CONFLICT",
      );
    }
    if (this.#session.locked) throw new VaultError("LOCKED");
    upserts.forEach(({ id, recordType, value }, index) =>
      this.#records.set(id, {
        id,
        recordType,
        revision: batch.upserts[index]!.revision,
        keyVersion: batch.upserts[index]!.keyVersion,
        value,
      }),
    );
    for (const { id, revision } of batch.deletes) {
      this.#records.delete(id);
      this.#deleted.set(id, revision);
    }
    if (result.previousSeq !== this.#cursor) {
      // Another device wrote since our last pull; skipping ahead would lose its changes.
      await this.#pull();
      return;
    }
    this.#cursor = result.lastSeq;
    const ownerId = this.#session.context.ownerId;
    const stored = { ownerId, changeSeq: result.lastSeq };
    await this.#cache.save(
      [
        ...batch.upserts.map((record) => ({
          ...record,
          ...stored,
          deleted: false,
        })),
        ...deletes.map(({ id, baseRevision }) => ({
          id,
          recordType: "deleted",
          revision: baseRevision + 1,
          encryptionVersion: 1,
          keyVersion: this.#session.keyVersion,
          algorithm: "",
          nonce: null,
          ciphertext: null,
          ...stored,
          deleted: true,
        })),
      ],
      result.lastSeq,
    );
  }

  async #resetLocalCopy() {
    this.#records.clear();
    this.#deleted.clear();
    this.#cursor = 0;
    await this.#cache.clear();
  }
}
