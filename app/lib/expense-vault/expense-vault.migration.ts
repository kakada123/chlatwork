import { VaultError } from "../encryption/crypto/crypto.types.ts";
import { createMemoryCache } from "../encryption/synchronization/envelope-cache.ts";
import { EncryptedSyncService } from "../encryption/synchronization/encrypted-sync.service.ts";
import type { VaultSession } from "../encryption/vault/vault.store.ts";
import type {
  ExistingVault,
  VaultTransport,
} from "../encryption/vault/vault.types.ts";
import { moneyNumberToCents } from "../expense-tracker.ts";
import {
  decodeExpensePayload,
  entryPayload,
  profilePayload,
  type EntryPayload,
  type ExpensePayload,
  type LegacyInputPayload,
} from "./expense-vault.codec.ts";

export type LegacyEntry = {
  id: string;
  position: number;
  type: "expense" | "income";
  date: string;
  category: string;
  customCategory?: string;
  note: string;
  showNote: boolean;
  amount: string;
  amountValue: string | null;
};
export type LegacySnapshot = {
  count: number;
  totalExpense: string;
  totalIncome: string;
  digest: string;
  profile: {
    currency: string;
    rangeMode: string;
    budgetPeriod: string;
    budgetAmount: string;
    raw: string;
  } | null;
};
export type LegacyPage = {
  snapshot?: LegacySnapshot;
  entries: LegacyEntry[];
  next: number | null;
};
export interface ExpenseMigrationTransport extends VaultTransport {
  getLegacy(after?: number): Promise<LegacyPage>;
  commitMigration(body: {
    vaultId: string;
    legacyDigest: string;
  }): Promise<ExistingVault>;
}

export type MigrationProgress = {
  stage: "reading" | "encrypting" | "verifying" | "finishing";
  done: number;
  total: number;
};

/** Worst case JSON escaping is six bytes per character, which stays under the record limit. */
const LEGACY_INPUT_CHUNK = 5_000;
const SAVE_STEP = 50;

const isAmount = (value: string) =>
  /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(value);

/** The stored decimal is what every total used, so it wins if the typed text ever disagrees. */
function legacyAmount({ amount, amountValue }: LegacyEntry) {
  if (amountValue === null) return "";
  return isAmount(amount) &&
    moneyNumberToCents(amount) === moneyNumberToCents(amountValue)
    ? amount
    : amountValue;
}

/**
 * Encrypts existing expenses on this device and lets the server delete its plaintext only after a
 * fresh download has been decrypted and compared. Every step can be repeated: an interrupted run
 * leaves the original rows untouched and the next one continues from the records already stored.
 */
export async function migrateExpenses(options: {
  session: VaultSession;
  transport: ExpenseMigrationTransport;
  onProgress?: (progress: MigrationProgress) => void;
}): Promise<ExistingVault> {
  const { session, transport } = options;
  const report = (
    stage: MigrationProgress["stage"],
    done: number,
    total: number,
  ) => options.onProgress?.({ stage, done, total });
  const createSync = () =>
    new EncryptedSyncService<ExpensePayload>({
      session,
      transport,
      cache: createMemoryCache(),
      decode: decodeExpensePayload,
      migrating: true,
    });

  report("reading", 0, 0);
  const { snapshot, entries } = await readLegacy(transport, (done, total) =>
    report("reading", done, total),
  );
  const expected = new Map<string, { recordType: string; value: ExpensePayload }>();
  for (const entry of entries) {
    const value = entryPayload({ ...entry, amount: legacyAmount(entry) });
    if (!value) throw new VaultError("VERIFICATION_FAILED");
    expected.set(entry.id, { recordType: "entry", value });
  }
  const profile = snapshot.profile;
  const profileValue = profilePayload({
    currency: profile?.currency === "KHR" ? "KHR" : "USD",
    rangeMode: profile?.rangeMode ?? "month",
    budgetPeriod: profile?.budgetPeriod === "weekly" ? "weekly" : "monthly",
    budgetAmount: profile?.budgetAmount ?? "",
  });
  if (!profileValue) throw new VaultError("VERIFICATION_FAILED");
  expected.set(session.context.ownerId, {
    recordType: "profile",
    value: profileValue,
  });

  const sync = createSync();
  await sync.open();
  // Chunks have random IDs, so a retry finds the ones it already stored by their decrypted index.
  const storedChunks = new Map(
    [...sync.records.values()]
      .filter((record) => record.recordType === "legacy-input")
      .map((record) => [(record.value as LegacyInputPayload).index, record.id]),
  );
  const raw = profile?.raw ?? "";
  const chunks = Math.ceil(raw.length / LEGACY_INPUT_CHUNK);
  for (let index = 0; index < chunks; index += 1)
    expected.set(storedChunks.get(index) ?? crypto.randomUUID(), {
      recordType: "legacy-input",
      value: {
        v: 1,
        index,
        total: chunks,
        text: raw.slice(
          index * LEGACY_INPUT_CHUNK,
          (index + 1) * LEGACY_INPUT_CHUNK,
        ),
      },
    });

  const same = (id: string, value: ExpensePayload) =>
    JSON.stringify(sync.records.get(id)?.value) === JSON.stringify(value);
  const pending = [...expected].filter(([id, { value }]) => !same(id, value));
  const total = expected.size;
  for (let index = 0; index < pending.length; index += SAVE_STEP) {
    report("encrypting", total - pending.length + index, total);
    await sync.save({
      upserts: pending
        .slice(index, index + SAVE_STEP)
        .map(([id, { recordType, value }]) => ({
          id,
          recordType,
          baseRevision: sync.records.get(id)?.revision ?? 0,
          value,
        })),
      deletes: [],
    });
  }
  const extra = [...sync.records.values()].filter(({ id }) => !expected.has(id));
  if (extra.length)
    await sync.save({
      upserts: [],
      deletes: extra.map(({ id, revision }) => ({ id, baseRevision: revision })),
    });

  // Start again from nothing: only what the server really stored may justify deleting plaintext.
  report("verifying", 0, total);
  const stored = createSync();
  await stored.open();
  assertIdentical(stored.records, expected, snapshot);
  report("finishing", total, total);
  return transport.commitMigration({
    vaultId: session.context.vaultId,
    legacyDigest: snapshot.digest,
  });
}

async function readLegacy(
  transport: ExpenseMigrationTransport,
  onProgress: (done: number, total: number) => void,
) {
  const first = await transport.getLegacy();
  const { snapshot } = first;
  if (!snapshot) throw new VaultError("VERIFICATION_FAILED");
  const entries = [...first.entries];
  for (let next = first.next; next !== null; ) {
    onProgress(entries.length, snapshot.count);
    const page = await transport.getLegacy(next);
    entries.push(...page.entries);
    next = page.next;
  }
  if (entries.length !== snapshot.count)
    throw new VaultError("VERIFICATION_FAILED");
  return { snapshot, entries };
}

function assertIdentical(
  stored: ReadonlyMap<string, { recordType: string; value: ExpensePayload }>,
  expected: ReadonlyMap<string, { recordType: string; value: ExpensePayload }>,
  snapshot: LegacySnapshot,
) {
  let count = 0;
  let expense = 0n;
  let income = 0n;
  for (const [id, record] of stored) {
    const original = expected.get(id);
    if (
      original?.recordType !== record.recordType ||
      JSON.stringify(original.value) !== JSON.stringify(record.value)
    )
      throw new VaultError("VERIFICATION_FAILED");
    if (record.recordType !== "entry") continue;
    count += 1;
    const entry = record.value as EntryPayload;
    if (entry.type === "income") income += moneyNumberToCents(entry.amount);
    else expense += moneyNumberToCents(entry.amount);
  }
  if (
    stored.size !== expected.size ||
    count !== snapshot.count ||
    expense !== moneyNumberToCents(snapshot.totalExpense) ||
    income !== moneyNumberToCents(snapshot.totalIncome)
  )
    throw new VaultError("VERIFICATION_FAILED");
}
