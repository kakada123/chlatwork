import type { WrappedKey } from "../../app/lib/encryption/crypto/crypto.types.ts";
import type {
  ExistingVault,
  RecordWrite,
  RemoteVault,
  StoredRecord,
} from "../../app/lib/encryption/vault/vault.types.ts";
import type {
  ExpenseMigrationTransport,
  LegacyEntry,
  LegacySnapshot,
} from "../../app/lib/expense-vault/expense-vault.migration.ts";
import type {
  ExpenseTurnOffTransport,
  PlaintextExpenses,
} from "../../app/lib/expense-vault/expense-vault.turn-off.ts";

const fail = (statusCode: number) =>
  Object.assign(new Error(`HTTP ${statusCode}`), { statusCode });

/** In-memory copy of the API's revision, sequence, and migration rules. Holds only what it is sent. */
export class FakeVaultServer implements ExpenseMigrationTransport, ExpenseTurnOffTransport {
  readonly ownerId: string;
  vault: ExistingVault | null = null;
  records = new Map<string, StoredRecord>();
  seq = 0;
  pageSize = 200;
  legacy: LegacyEntry[] = [];
  legacyProfile: LegacySnapshot["profile"] = null;
  /** What the account holds as ordinary expenses after encryption was turned off. */
  plaintext: PlaintextExpenses | null = null;
  calls: { name: string; body?: unknown }[] = [];
  /** Throw before ("lost request") or after ("lost response") applying the named call. */
  failNext: { name: string; when: "before" | "after" } | null = null;

  constructor(ownerId: string) {
    this.ownerId = ownerId;
  }

  async #call<T>(name: string, body: unknown, work: () => T): Promise<T> {
    this.calls.push({ name, body: structuredClone(body) });
    const planned = this.failNext?.name === name ? this.failNext : null;
    if (planned) this.failNext = null;
    if (planned?.when === "before") throw new Error("network");
    const result = structuredClone(work());
    if (planned?.when === "after") throw new Error("network");
    return result;
  }

  #target(vaultId: string) {
    if (this.vault?.vaultId !== vaultId) throw fail(409);
  }

  getVault() {
    return this.#call<RemoteVault>("getVault", undefined, () =>
      this.vault ?? { status: "NONE", setupEnabled: true },
    );
  }
  createVault(body: { vaultId: string; keys: WrappedKey[] }) {
    return this.#call("createVault", body, () => {
      if (this.vault) throw fail(409);
      return (this.vault = { ...body, status: "MIGRATING", keyVersion: 1, revision: 1 });
    });
  }
  replaceKeys(body: { vaultId: string; expectedRevision: number; keyVersion: number; keys: WrappedKey[] }) {
    return this.#call("replaceKeys", body, () => {
      this.#target(body.vaultId);
      if (this.vault?.revision !== body.expectedRevision) throw fail(409);
      return (this.vault = {
        ...this.vault,
        keyVersion: body.keyVersion,
        revision: this.vault.revision + 1,
        keys: body.keys,
      });
    });
  }
  retireKeys(body: { vaultId: string; expectedRevision: number }) {
    return this.#call("retireKeys", body, () => {
      this.#target(body.vaultId);
      const vault = this.vault!;
      const old = [...this.records.values()].some(
        (record) => !record.deleted && record.keyVersion !== vault.keyVersion,
      );
      if (vault.revision !== body.expectedRevision || old) throw fail(409);
      return (this.vault = {
        ...vault,
        revision: vault.revision + 1,
        keys: vault.keys.filter((key) => key.keyVersion === vault.keyVersion),
      });
    });
  }
  getRecords(since: number) {
    return this.#call("getRecords", { since }, () => {
      const changed = [...this.records.values()]
        .filter((record) => record.changeSeq > since)
        .sort((left, right) => left.changeSeq - right.changeSeq);
      const records = changed.slice(0, this.pageSize);
      return {
        records,
        cursor: records.at(-1)?.changeSeq ?? since,
        hasMore: changed.length > records.length,
        lastSeq: this.seq,
        vaultId: this.vault!.vaultId,
      };
    });
  }
  saveRecords(changes: RecordWrite) {
    return this.#call("saveRecords", changes, () => {
      this.#target(changes.vaultId);
      if (changes.migrating !== (this.vault!.status === "MIGRATING")) throw fail(409);
      const previousSeq = this.seq;
      const next = new Map(this.records);
      let seq = this.seq;
      for (const record of changes.upserts) {
        const current = next.get(record.id);
        if (current?.nonce === record.nonce && current.revision === record.revision)
          continue;
        if (
          record.keyVersion !== this.vault!.keyVersion ||
          current?.deleted ||
          (current?.revision ?? 0) + 1 !== record.revision
        )
          throw fail(409);
        if (
          this.vault!.status === "MIGRATING" &&
          record.recordType === "entry" &&
          !this.legacy.some((entry) => entry.id === record.id)
        )
          throw fail(409);
        next.set(record.id, {
          ...record,
          ownerId: this.ownerId,
          deleted: false,
          changeSeq: ++seq,
        });
      }
      for (const { id, revision } of changes.deletes) {
        const current = next.get(id);
        if (!current || current.deleted) continue;
        if (current.revision + 1 !== revision) throw fail(409);
        next.set(id, {
          ...current,
          revision,
          nonce: null,
          ciphertext: null,
          deleted: true,
          changeSeq: ++seq,
        });
      }
      this.records = next;
      this.seq = seq;
      return { previousSeq, lastSeq: seq };
    });
  }
  getLegacy(after?: number) {
    return this.#call("getLegacy", { after }, () => {
      const rest = this.legacy.filter((entry) => after === undefined || entry.position > after);
      const entries = rest.slice(0, this.pageSize);
      const sum = (type: string) =>
        (
          this.legacy
            .filter((entry) => entry.type === type)
            .reduce((total, entry) => total + Math.round(Number(entry.amountValue ?? 0) * 100), 0) / 100
        ).toFixed(2);
      return {
        snapshot:
          after === undefined
            ? {
                count: this.legacy.length,
                totalExpense: sum("expense"),
                totalIncome: sum("income"),
                digest: "0".repeat(64),
                profile: this.legacyProfile,
              }
            : undefined,
        entries,
        next: rest.length > entries.length ? entries.at(-1)!.position : null,
      };
    });
  }
  commitMigration(body: { vaultId: string; legacyDigest: string }) {
    return this.#call("commitMigration", body, () => {
      this.#target(body.vaultId);
      if (this.legacy.some((entry) => !this.records.has(entry.id))) throw fail(409);
      this.legacy = [];
      this.legacyProfile = null;
      return (this.vault = { ...this.vault!, status: "ACTIVE" });
    });
  }
  restorePlaintext(body: PlaintextExpenses) {
    return this.#call<RemoteVault>("restorePlaintext", body, () => {
      this.#target(body.vaultId);
      const stored = [...this.records.values()].filter(
        (record) => record.recordType === "entry" && !record.deleted,
      );
      const sent = new Set(body.entries.map((entry) => entry.id));
      if (
        this.vault!.status !== "ACTIVE" ||
        body.lastSeq !== this.seq ||
        sent.size !== body.entries.length ||
        stored.length !== sent.size ||
        stored.some((record) => !sent.has(record.id))
      )
        throw fail(409);
      this.vault = null;
      this.records.clear();
      this.plaintext = body;
      return { status: "NONE", setupEnabled: true };
    });
  }
}
