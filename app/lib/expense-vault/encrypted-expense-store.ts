import { VaultError } from "../encryption/crypto/crypto.types.ts";
import type {
  EncryptedSyncService,
  LocalRecord,
} from "../encryption/synchronization/encrypted-sync.service.ts";
import type { ExpenseCurrency, ExpenseRow } from "../expense-tracker.ts";
import { summarizeEntries } from "./expense-local-summary.ts";
import type {
  ExpenseChanges,
  ExpenseProfileInput,
  ExpenseRange,
  ExpenseStore,
} from "./expense-store.ts";
import {
  entryPayload,
  profilePayload,
  type EntryPayload,
  type ExpensePayload,
  type ProfilePayload,
} from "./expense-vault.codec.ts";

type QuickEntrySettings = { enabled: boolean };
/** The shortcut switch and display currency stay readable: they are preferences, not records. */
export type ExpensePreferences = {
  load(): Promise<QuickEntrySettings>;
  saveCurrency(currency: ExpenseCurrency): Promise<unknown>;
};

const conflict = () =>
  Object.assign(new VaultError("CONFLICT"), { statusCode: 409 });
const invalid = () =>
  Object.assign(new Error("Invalid expense entry"), { statusCode: 400 });

/** The dashboard treats `updatedAt` as an opaque version, so it carries the encrypted revision. */
const versionToken = (revision: number) => `rev:${revision}`;
const baseRevision = (token: string) => Number(/^rev:(\d+)$/.exec(token)?.[1]);

/** Runs every expense query on this device. The server only ever sees ciphertext change sets. */
export class EncryptedExpenseStore implements ExpenseStore {
  readonly #sync: EncryptedSyncService<ExpensePayload>;
  readonly #ownerId: string;
  readonly #preferences: ExpensePreferences;

  constructor(
    sync: EncryptedSyncService<ExpensePayload>,
    ownerId: string,
    preferences: ExpensePreferences,
  ) {
    this.#sync = sync;
    this.#ownerId = ownerId;
    this.#preferences = preferences;
  }

  async getProfile() {
    const profile = this.#profile()?.value as ProfilePayload | undefined;
    const { enabled } = await this.#preferences.load();
    return {
      currency: profile?.currency ?? "USD",
      rangeMode: profile?.rangeMode ?? "month",
      budget: {
        period: profile?.budgetPeriod ?? "monthly",
        amount: profile?.budgetAmount ?? "",
      },
      quickExpenseEnabled: enabled,
      rows: [],
    };
  }

  async saveProfile(input: ExpenseProfileInput) {
    const current = this.#profile();
    const before = current?.value as ProfilePayload | undefined;
    const value = profilePayload({
      ...input,
      rangeMode: before?.rangeMode ?? "month",
    });
    if (!value) throw invalid();
    if (JSON.stringify(before) !== JSON.stringify(value))
      await this.#write({
        upserts: [
          {
            id: this.#ownerId,
            recordType: "profile",
            baseRevision: current?.revision ?? 0,
            value,
          },
        ],
        deletes: [],
      });
    if (before?.currency !== value.currency)
      // Only a display hint for the Telegram bot; the encrypted profile is already saved.
      await this.#preferences.saveCurrency(value.currency).catch(() => undefined);
    return { saved: true };
  }

  async getSummary(range: ExpenseRange) {
    await this.#sync.pull();
    return summarizeEntries(this.#entries().map(({ value }) => value), range);
  }

  async getEntries(range: ExpenseRange) {
    await this.#sync.pull();
    return this.#entries()
      .filter(({ value }) => value.date >= range.from && value.date <= range.to)
      .map(toRow);
  }

  getAllEntries() {
    return this.#entries().map(toRow);
  }

  async saveEntries(changes: ExpenseChanges) {
    const records = this.#sync.records;
    let position = Math.max(
      -1,
      ...this.#entries().slice(-1).map(({ value }) => value.position),
    );
    const upserts = [];
    for (const { id, updatedAt, ...data } of changes.upserts) {
      const current = records.get(id) as LocalRecord<EntryPayload> | undefined;
      const value = entryPayload({
        ...data,
        position: current?.value.position ?? (position += 1),
      });
      if (!value) throw invalid();
      // A retry after a lost response finds its own write already applied.
      if (current && JSON.stringify(current.value) === JSON.stringify(value))
        continue;
      if (updatedAt ? current?.revision !== baseRevision(updatedAt) : current)
        throw conflict();
      upserts.push({
        id,
        recordType: "entry",
        baseRevision: current?.revision ?? 0,
        value,
      });
    }
    const deletes = [];
    for (const { id, updatedAt } of changes.deleted) {
      const current = records.get(id);
      if (!current) continue;
      if (current.revision !== baseRevision(updatedAt)) throw conflict();
      deletes.push({ id, baseRevision: current.revision });
    }
    if (upserts.length || deletes.length) await this.#write({ upserts, deletes });
    return {
      rows: changes.upserts.map(({ id }) => {
        const saved = this.#sync.records.get(id);
        if (!saved) throw conflict();
        return toRow(saved as LocalRecord<EntryPayload>);
      }),
    };
  }

  #profile() {
    return this.#sync.records.get(this.#ownerId);
  }

  #entries() {
    return [...this.#sync.records.values()]
      .filter(
        (record): record is LocalRecord<EntryPayload> =>
          record.recordType === "entry",
      )
      .sort(
        (left, right) =>
          left.value.position - right.value.position ||
          left.id.localeCompare(right.id),
      );
  }

  async #write(changes: Parameters<EncryptedSyncService<ExpensePayload>["save"]>[0]) {
    try {
      await this.#sync.save(changes);
    } catch (error) {
      throw error instanceof VaultError && error.code === "CONFLICT"
        ? conflict()
        : error;
    }
  }
}

function toRow({ id, revision, value }: LocalRecord<EntryPayload>): ExpenseRow {
  return {
    id,
    updatedAt: versionToken(revision),
    type: value.type,
    date: value.date,
    category: value.category,
    customCategory: value.customCategory,
    note: value.note,
    showNote: value.showNote,
    amount: value.amount,
  };
}
