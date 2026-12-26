import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { VaultError, type VaultErrorCode } from "../app/lib/encryption/crypto/crypto.types.ts";
import { DeviceSession } from "../app/lib/encryption/vault/device-session.ts";
import { createMemoryCache } from "../app/lib/encryption/synchronization/envelope-cache.ts";
import { EncryptedSyncService } from "../app/lib/encryption/synchronization/encrypted-sync.service.ts";
import { hasPassphrase, passkeyOf, VaultService } from "../app/lib/encryption/vault/vault.service.ts";
import { DEFAULT_AUTO_LOCK_MINUTES, lockOptions, lockPreference, TRUSTED_DEFAULT_MINUTES, UNTRUSTED_MAX_MINUTES } from "../app/lib/encryption/vault/vault-lock.service.ts";
import type { VaultSession } from "../app/lib/encryption/vault/vault.store.ts";
import { contradictsPin, readPin, writePin } from "../app/lib/encryption/vault/vault-pin.ts";
import type { ExistingVault } from "../app/lib/encryption/vault/vault.types.ts";
import { EncryptedExpenseStore } from "../app/lib/expense-vault/encrypted-expense-store.ts";
import { summarizeEntries } from "../app/lib/expense-vault/expense-local-summary.ts";
import { decodeExpensePayload, entryPayload, type EntryPayload, type ExpensePayload } from "../app/lib/expense-vault/expense-vault.codec.ts";
import { migrateExpenses, type LegacyEntry } from "../app/lib/expense-vault/expense-vault.migration.ts";
import { restorePlaintext } from "../app/lib/expense-vault/expense-vault.turn-off.ts";
import { FakeVaultServer } from "./helpers/fake-vault-server.ts";

const FAST = { memoryKib: 19_456, iterations: 2, parallelism: 1 };
const PASSPHRASE = "correct horse battery";
const OWNER = "00000000-0000-4000-8000-00000000000a";
const RANGE = { from: "2026-10-01", to: "2026-10-31" };
const rejects = (work: Promise<unknown>, code: VaultErrorCode) =>
  assert.rejects(work, (error) => error instanceof VaultError && error.code === code);
const uuid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const row = (id: string, change = {}) => ({
  id, type: "expense" as const, date: "2026-10-05", category: "Food", customCategory: undefined,
  note: "secret-lunch-note", showNote: true, amount: "12.34", ...change,
});
const legacyRow = (index: number, change: Partial<LegacyEntry> = {}): LegacyEntry => ({
  id: uuid(index), position: index, type: index % 5 ? "expense" : "income", date: "2026-10-05",
  category: index % 5 ? "Food" : "Salary", note: `legacy-note-${index}`, showNote: false,
  amount: `${index}.5`, amountValue: `${index}.50`, ...change,
});
const service = (server: FakeVaultServer, ownerId = OWNER) =>
  new VaultService(server, { namespace: "expenses", ownerId }, FAST);
const preferences = { load: async () => ({ enabled: true }), saveCurrency: async () => undefined };

async function device(server: FakeVaultServer, session: VaultSession, cache = createMemoryCache()) {
  const sync = new EncryptedSyncService<ExpensePayload>({ session, transport: server, cache, decode: decodeExpensePayload });
  await sync.open();
  return { sync, cache, session, store: new EncryptedExpenseStore(sync, OWNER, preferences) };
}
async function activeVault() {
  const server = new FakeVaultServer(OWNER);
  const prepared = await service(server).prepareCreate(PASSPHRASE);
  assert.equal(server.vault, null, "nothing is uploaded before the recovery key is confirmed");
  const { session } = await prepared.commit();
  await migrateExpenses({ session, transport: server });
  return { server, session, recoveryKey: prepared.recoveryKey };
}
const unlock = async (server: FakeVaultServer, value = PASSPHRASE, kind: "PASSPHRASE" | "RECOVERY" = "PASSPHRASE") =>
  service(server).unlock(server.vault as ExistingVault, { kind, value });

test("expense and income can be added, edited, filtered, summarized, and deleted", async () => {
  const { server, session } = await activeVault();
  const { store } = await device(server, session);
  const added = await store.saveEntries({
    upserts: [row(uuid(1)), row(uuid(2), { type: "income", category: "Salary", amount: "700" }), row(uuid(3), { date: "2026-11-01" })],
    deleted: [],
  });
  assert.deepEqual(added.rows.map((item) => item.updatedAt), ["rev:1", "rev:1", "rev:1"]);
  assert.deepEqual((await store.getEntries(RANGE)).map((item) => item.id), [uuid(1), uuid(2)]);
  const edited = await store.saveEntries({ upserts: [{ ...row(uuid(1), { amount: "20" }), updatedAt: "rev:1" }], deleted: [] });
  assert.equal(edited.rows[0]!.updatedAt, "rev:2");
  const summary = await store.getSummary(RANGE);
  assert.equal(summary.totalSpent, 20);
  assert.equal(summary.totalIncome, 700);
  assert.equal(summary.itemsCount, 2);
  await store.saveEntries({ upserts: [], deleted: [{ id: uuid(1), updatedAt: "rev:2" }] });
  assert.equal((await store.getSummary(RANGE)).totalSpent, 0);
  assert.equal(server.records.get(uuid(1))!.ciphertext, null);
});

test("everything the server receives or stores is free of plaintext and secrets", async () => {
  const { server, session, recoveryKey } = await activeVault();
  const { store, cache } = await device(server, session);
  await store.saveProfile({ currency: "KHR", budgetPeriod: "weekly", budgetAmount: "98765" });
  await store.saveEntries({ upserts: [row(uuid(1), { category: "__custom__", customCategory: "secret-category" })], deleted: [] });
  const exposed = JSON.stringify([server.calls, [...server.records], server.vault, cache.contents]);
  for (const value of ["secret-lunch-note", "secret-category", "12.34", "98765", "weekly", "2026-10-05", PASSPHRASE, recoveryKey, recoveryKey.replaceAll("-", "")])
    assert.ok(!exposed.includes(value), `leaked ${value}`);
});

test("an incorrect expense is refused locally, since the server can no longer check it", async () => {
  const { server, session } = await activeVault();
  const { store } = await device(server, session);
  const before = server.calls.length;
  for (const change of [{ amount: "1e5" }, { amount: "-5" }, { date: "2026-02-30" }, { note: "x".repeat(501) }])
    await assert.rejects(store.saveEntries({ upserts: [row(uuid(1), change)], deleted: [] }), { statusCode: 400 });
  assert.equal(server.calls.length, before);
});

test("budget and currency sync to a second device that unlocks with the passphrase", async () => {
  const { server, session } = await activeVault();
  const first = await device(server, session);
  const second = await device(server, await unlock(server));
  await first.store.saveProfile({ currency: "KHR", budgetPeriod: "weekly", budgetAmount: "500" });
  await first.store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  assert.equal((await second.store.getEntries(RANGE))[0]!.amount, "12.34");
  const profile = await second.store.getProfile();
  assert.deepEqual([profile.currency, profile.budget], ["KHR", { period: "weekly", amount: "500" }]);
  assert.equal(profile.quickExpenseEnabled, true);
});

test("concurrent edits conflict instead of overwriting each other", async () => {
  const { server, session } = await activeVault();
  const first = await device(server, session);
  await first.store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  const second = await device(server, await unlock(server));
  await second.store.saveEntries({ upserts: [{ ...row(uuid(1), { amount: "1" }), updatedAt: "rev:1" }], deleted: [] });
  await assert.rejects(
    first.store.saveEntries({ upserts: [{ ...row(uuid(1), { amount: "2" }), updatedAt: "rev:1" }], deleted: [] }),
    { statusCode: 409 },
  );
  await assert.rejects(first.store.saveEntries({ upserts: [], deleted: [{ id: uuid(1), updatedAt: "rev:1" }] }), { statusCode: 409 });
  assert.equal((await first.store.getEntries(RANGE))[0]!.amount, "1");
});

test("a save from another device between two saves is not skipped", async () => {
  const { server, session } = await activeVault();
  const first = await device(server, session);
  const second = await device(server, await unlock(server));
  await second.store.saveEntries({ upserts: [row(uuid(2))], deleted: [] });
  await first.store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  assert.equal(first.store.getAllEntries().length, 2);
});

test("lost requests and lost responses never duplicate or lose an entry", async () => {
  for (const when of ["before", "after"] as const) {
    const { server, session } = await activeVault();
    const { store } = await device(server, session);
    server.failNext = { name: "saveRecords", when };
    const save = () => store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
    if (when === "before") await assert.rejects(save());
    const result = await save();
    assert.equal(result.rows[0]!.updatedAt, "rev:1");
    assert.equal(store.getAllEntries().length, 1);
  }
});

test("reopening uses the ciphertext cache and downloads only changes", async () => {
  const { server, session } = await activeVault();
  const first = await device(server, session);
  await first.store.saveEntries({ upserts: [row(uuid(1)), row(uuid(2))], deleted: [] });
  await first.store.saveEntries({ upserts: [], deleted: [{ id: uuid(2), updatedAt: "rev:1" }] });
  server.calls.length = 0;
  const reopened = await device(server, await unlock(server), first.cache);
  assert.deepEqual(server.calls, [{ name: "getRecords", body: { since: server.seq } }]);
  assert.deepEqual(reopened.store.getAllEntries().map((item) => item.id), [uuid(1)]);
});

test("a damaged or foreign cache is replaced by the server copy", async () => {
  const { server, session } = await activeVault();
  const { store, cache } = await device(server, session);
  await store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  cache.contents!.records[0]!.ciphertext = "AAAA";
  const reopened = await device(server, await unlock(server), cache);
  assert.equal(reopened.store.getAllEntries().length, 1);
});

test("stale, replayed, substituted, and cross-account records are rejected", async () => {
  const { server, session } = await activeVault();
  const { store, sync } = await device(server, session);
  await store.saveEntries({ upserts: [row(uuid(1)), row(uuid(2), { amount: "99" })], deleted: [] });
  const old = structuredClone(server.records.get(uuid(1))!);
  await store.saveEntries({ upserts: [{ ...row(uuid(1), { amount: "1" }), updatedAt: "rev:1" }], deleted: [] });
  // The server replays the first version of a record.
  server.records.set(uuid(1), { ...old, changeSeq: ++server.seq });
  await rejects(sync.pull(), "ROLLBACK");
  // It relabels the old ciphertext as the newest revision.
  server.records.set(uuid(1), { ...old, revision: 3, changeSeq: server.seq });
  await rejects(sync.pull(), "TAMPERED");
  // It swaps another record's ciphertext in.
  const other = server.records.get(uuid(2))!;
  server.records.set(uuid(1), { ...other, id: uuid(1), revision: 3, changeSeq: server.seq });
  await rejects(sync.pull(), "TAMPERED");
  // It claims the record belongs to someone else, or restores an older database.
  server.records.set(uuid(1), { ...old, ownerId: uuid(999), revision: 3, changeSeq: server.seq });
  await rejects(sync.pull(), "TAMPERED");
  server.seq = 1;
  await rejects(sync.pull(), "ROLLBACK");
  // Nothing from the rejected pages reached the visible data.
  assert.deepEqual(store.getAllEntries().map((item) => item.amount), ["1", "99"]);
});

test("user B cannot open user A's records or keys", async () => {
  const { server } = await activeVault();
  await rejects(
    service(server, uuid(999)).unlock(server.vault as ExistingVault, { kind: "PASSPHRASE", value: PASSPHRASE }),
    "WRONG_PASSPHRASE",
  );
});

test("locking drops decrypted records and blocks every read and write", async () => {
  const { server, session } = await activeVault();
  const { store, sync } = await device(server, session);
  await store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  session.lock();
  assert.throws(() => sync.records, { code: "LOCKED" });
  assert.throws(() => session.key(1), { code: "LOCKED" });
  await rejects(store.getEntries(RANGE), "LOCKED");
  await rejects(store.saveEntries({ upserts: [row(uuid(2))], deleted: [] }), "LOCKED");
});

test("a lock during a download cannot put decrypted data back in memory", async () => {
  const { server, session } = await activeVault();
  const { store, sync } = await device(server, session);
  await store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  const late = new EncryptedSyncService<ExpensePayload>({
    session, transport: server, cache: createMemoryCache(), decode: decodeExpensePayload,
  });
  const opening = late.open();
  session.lock();
  await rejects(opening, "LOCKED");
  assert.throws(() => sync.records);
});

test("passphrase change works by recovery key and leaves records untouched", async () => {
  const { server, session, recoveryKey } = await activeVault();
  await (await device(server, session)).store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  const before = JSON.stringify([...server.records]);
  await service(server).changePassphrase({ kind: "RECOVERY", value: recoveryKey }, "a brand new passphrase");
  assert.equal(JSON.stringify([...server.records]), before);
  await rejects(unlock(server), "WRONG_PASSPHRASE");
  const reopened = await device(server, await unlock(server, "a brand new passphrase"));
  assert.equal(reopened.store.getAllEntries().length, 1);
  await unlock(server, recoveryKey, "RECOVERY");
  await rejects(service(server).changePassphrase({ kind: "PASSPHRASE", value: "not the passphrase" }, "another good one"), "WRONG_PASSPHRASE");
});

test("a new recovery key replaces the old one only after it is confirmed", async () => {
  const { server, recoveryKey } = await activeVault();
  const prepared = await service(server).prepareRecoveryKey(PASSPHRASE);
  await unlock(server, recoveryKey, "RECOVERY");
  server.failNext = { name: "replaceKeys", when: "after" };
  await prepared.commit();
  await rejects(unlock(server, recoveryKey, "RECOVERY"), "WRONG_RECOVERY_KEY");
  await unlock(server, prepared.recoveryKey, "RECOVERY");
  await unlock(server);
});

test("a key change based on stale information is refused", async () => {
  const { server, recoveryKey } = await activeVault();
  const prepared = await service(server).prepareRecoveryKey(PASSPHRASE);
  await service(server).changePassphrase({ kind: "PASSPHRASE", value: PASSPHRASE }, "changed elsewhere first");
  await rejects(prepared.commit(), "CONFLICT");
  await unlock(server, recoveryKey, "RECOVERY");
});

test("rotation re-encrypts everything, survives interruption, and retires the old key", async () => {
  const { server, session, recoveryKey } = await activeVault();
  const first = await device(server, session);
  await first.store.saveEntries({ upserts: Array.from({ length: 120 }, (_, index) => row(uuid(index + 1))), deleted: [] });
  const prepared = await service(server).prepareRotation(PASSPHRASE);
  const rotated = await device(server, (await prepared.commit()).session);
  server.failNext = { name: "saveRecords", when: "before" };
  await assert.rejects(rotated.sync.reencrypt());
  await assert.rejects(service(server).retire(rotated.session));
  // A later unlock sees both keys and finishes the job.
  const resumed = await device(server, await unlock(server));
  assert.equal(resumed.session.rotating, true);
  // Another device edits one record mid-rotation.
  const conflicting = rotated.store.saveEntries({ upserts: [{ ...row(uuid(5), { amount: "77" }), updatedAt: "rev:1" }], deleted: [] });
  await Promise.all([resumed.sync.reencrypt(), conflicting]);
  await resumed.sync.reencrypt();
  await service(server).retire(resumed.session);
  assert.equal(resumed.session.rotating, false);
  assert.ok([...server.records.values()].every((record) => record.keyVersion === 2));
  assert.equal(server.vault!.status !== "NONE" && server.vault!.keys.length, 2);
  // The device still holding only the retired key must unlock again, not show or write anything.
  await rejects(first.sync.pull(), "KEYS_CHANGED");
  await rejects(unlock(server, recoveryKey, "RECOVERY"), "WRONG_RECOVERY_KEY");
  const reopened = await device(server, await unlock(server, prepared.recoveryKey, "RECOVERY"));
  const entries = reopened.store.getAllEntries();
  assert.equal(entries.length, 120);
  assert.equal(entries.find((item) => item.id === uuid(5))!.amount, "77");
});

test("turning encryption off hands back every entry, the budget, and old pasted text, in order", async () => {
  const server = legacyServer(130);
  const { raw } = server.legacyProfile!;
  const prepared = await service(server).prepareCreate(PASSPHRASE);
  const { session } = await prepared.commit();
  await migrateExpenses({ session, transport: server });
  const { store } = await device(server, session);
  const [first, second] = store.getAllEntries();
  await store.saveEntries({
    upserts: [row(first!.id, { amount: "77", updatedAt: first!.updatedAt }), row(uuid(900), { note: "added-later" })],
    deleted: [{ id: second!.id, updatedAt: second!.updatedAt }],
  });
  const expected = store.getAllEntries();

  // An interrupted attempt changes nothing: still encrypted, and no plaintext anywhere.
  server.failNext = { name: "restorePlaintext", when: "before" };
  await assert.rejects(restorePlaintext({ session, transport: server }));
  assert.equal(server.vault!.status, "ACTIVE");
  assert.equal(server.plaintext, null);

  // With a session of its own, as the settings screen does after asking who is there.
  const proven = await unlock(server, prepared.recoveryKey, "RECOVERY");
  assert.deepEqual(await restorePlaintext({ session: proven, transport: server }), { status: "NONE", setupEnabled: true });
  assert.equal(server.vault, null);
  assert.equal(server.records.size, 0);
  const { entries, profile } = server.plaintext!;
  assert.equal(entries.length, 130);
  assert.deepEqual(
    entries.map(({ id, type, date, category, note, showNote, amount }) => ({ id, type, date, category, note, showNote, amount })),
    expected.map(({ id, type, date, category, note, showNote, amount }) => ({ id, type, date, category, note, showNote, amount })),
  );
  assert.equal(entries[0]!.amount, "77");
  assert.equal(entries.at(-1)!.note, "added-later");
  assert.ok(entries.every((entry) => !("position" in entry) && !("v" in entry)));
  assert.deepEqual(profile, { currency: "KHR", rangeMode: "month", budgetPeriod: "weekly", budgetAmount: "500", raw });
});

test("turning encryption off is refused when another device changed an entry meanwhile", async () => {
  const { server, session } = await activeVault();
  const other = await device(server, await unlock(server));
  await other.store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  const racing = Object.create(server) as FakeVaultServer;
  racing.restorePlaintext = async (body) => {
    await other.store.saveEntries({ upserts: [row(uuid(2))], deleted: [] });
    return server.restorePlaintext(body);
  };
  for (const name of ["getVault", "getRecords", "saveRecords"] as const)
    racing[name] = server[name].bind(server) as never;
  await rejects(restorePlaintext({ session, transport: racing }), "CONFLICT");
  assert.equal(server.vault!.status, "ACTIVE");
  assert.equal(server.plaintext, null);
  // Nothing was lost, and a second attempt includes the new entry.
  await restorePlaintext({ session, transport: server });
  assert.deepEqual(server.plaintext!.entries.map((entry) => entry.id), [uuid(1), uuid(2)]);
});

test("a vault too large for one request is refused before anything is sent", async () => {
  const { server, session } = await activeVault();
  const { sync } = await device(server, session);
  const text = "x".repeat(5_000);
  for (let start = 0; start < 800; start += 100)
    await sync.save({
      upserts: Array.from({ length: 100 }, (_, offset) => ({
        id: uuid(10_000 + start + offset), recordType: "legacy-input", baseRevision: 0,
        value: { v: 1 as const, index: start + offset, total: 800, text },
      })),
      deletes: [],
    });
  await rejects(restorePlaintext({ session, transport: server }), "VAULT_TOO_LARGE");
  assert.ok(!server.calls.some((call) => call.name === "restorePlaintext"));
  assert.equal(server.vault!.status, "ACTIVE");
});

test("turning protection off is offered in settings, behind proof of ownership", async () => {
  const settings = await readFile(new URL("../app/components/expense-vault/VaultSettingsDialog.vue", import.meta.url), "utf8");
  assert.match(settings, /data-vault-turn-off/);
  assert.match(settings, /await vault\.turnOff\(await proof\(\)\)/);
  const vault = await readFile(new URL("../app/composables/useExpenseVault.ts", import.meta.url), "utf8");
  // The proof opens its own session, and the local traces go only after the server agreed.
  assert.match(vault, /service\(\)\.unlock\(current\.value, proof\)[\s\S]*restorePlaintext\(\{ session: proven, transport \}\)[\s\S]*await forgetVault\(\);\s*adopt\(remote\)/);
});

function legacyServer(count: number) {
  const server = new FakeVaultServer(OWNER);
  server.pageSize = 40;
  server.legacy = Array.from({ length: count }, (_, index) => legacyRow(index + 1));
  server.legacyProfile = { currency: "KHR", rangeMode: "month", budgetPeriod: "weekly", budgetAmount: "500", raw: "pasted ✅ text,\n".repeat(900) };
  return server;
}

test("migration preserves every entry, total, budget, and old pasted text", async () => {
  const server = legacyServer(130);
  server.legacy.push(
    legacyRow(500, { amount: "", amountValue: null, date: "" }),
    // Text that disagrees with the stored decimal must not change totals.
    legacyRow(501, { amount: "9", amountValue: "8.00" }),
  );
  const { raw } = server.legacyProfile!;
  const { session } = await (await service(server).prepareCreate(PASSPHRASE)).commit();
  const stages = new Set<string>();
  const vault = await migrateExpenses({ session, transport: server, onProgress: ({ stage }) => stages.add(stage) });
  assert.equal(vault.status, "ACTIVE");
  assert.deepEqual([...stages], ["reading", "encrypting", "verifying", "finishing"]);
  const { store, sync } = await device(server, session);
  const entries = store.getAllEntries();
  assert.equal(entries.length, 132);
  assert.deepEqual(entries.slice(0, 2).map((item) => item.note), ["legacy-note-1", "legacy-note-2"]);
  assert.equal(entries.at(-1)!.amount, "8.00");
  assert.equal((await store.getProfile()).budget.amount, "500");
  const text = [...sync.records.values()]
    .filter((record) => record.recordType === "legacy-input")
    .map((record) => record.value as { index: number; text: string })
    .sort((left, right) => left.index - right.index)
    .map((chunk) => chunk.text)
    .join("");
  assert.equal(text, raw);
});

test("an interrupted migration keeps the originals and resumes without duplicates", async () => {
  const server = legacyServer(120);
  const { session } = await (await service(server).prepareCreate(PASSPHRASE)).commit();
  for (const failure of [
    { name: "getLegacy", when: "before" }, { name: "saveRecords", when: "before" },
    { name: "getRecords", when: "before" }, { name: "commitMigration", when: "before" },
  ] as const) {
    server.failNext = failure;
    await assert.rejects(migrateExpenses({ session, transport: server }));
    assert.equal(server.legacy.length, 120);
    assert.equal((server.vault as ExistingVault).status, "MIGRATING");
  }
  // A reload loses the session; the next unlock continues.
  await migrateExpenses({ session: await unlock(server), transport: server });
  const live = [...server.records.values()].filter((record) => !record.deleted);
  assert.equal(live.filter((record) => record.recordType === "entry").length, 120);
  assert.equal(live.filter((record) => record.recordType === "profile").length, 1);
  assert.equal(live.filter((record) => record.recordType === "legacy-input").length, 3);
});

test("migration never commits when the stored ciphertext does not verify", async () => {
  const corrupt: ((server: FakeVaultServer) => void)[] = [
    (server) => server.records.delete(uuid(3)),
    (server) => Object.assign(server.records.get(uuid(3))!, { ciphertext: "A".repeat(368) }),
  ];
  for (const damage of corrupt) {
    const server = legacyServer(20);
    const { session } = await (await service(server).prepareCreate(PASSPHRASE)).commit();
    await assert.rejects(
      migrateExpenses({
        session, transport: server,
        onProgress: ({ stage }) => stage === "verifying" && damage(server),
      }),
      VaultError,
    );
    assert.ok(!server.calls.some((call) => call.name === "commitMigration"));
    assert.equal(server.legacy.length, 20);
  }
  const server = legacyServer(5);
  server.legacy[0]!.amountValue = "1000.00";
  server.legacy[0]!.amount = "1000";
  const original = server.getLegacy.bind(server);
  // Totals reported by the server disagree with its own rows.
  server.getLegacy = async (after) => {
    const page = await original(after);
    if (page.snapshot) page.snapshot.totalExpense = "1.00";
    return page;
  };
  const { session } = await (await service(server).prepareCreate(PASSPHRASE)).commit();
  await rejects(migrateExpenses({ session, transport: server }), "VERIFICATION_FAILED");
});

test("a tab still holding an erased vault cannot write into the one that replaced it", async () => {
  const { server, session } = await activeVault();
  const stale = await device(server, session);
  server.vault = null;
  server.records.clear();
  const created = await (await service(server).prepareCreate(PASSPHRASE)).commit();
  await migrateExpenses({ session: created.session, transport: server });
  const before = JSON.stringify([...server.records]);
  await rejects(stale.store.saveEntries({ upserts: [row(uuid(1))], deleted: [] }), "KEYS_CHANGED");
  await rejects(stale.sync.pull(), "KEYS_CHANGED");
  assert.equal(JSON.stringify([...server.records]), before);
  assert.equal((await device(server, await unlock(server))).store.getAllEntries().length, 0);
});

test("a device cannot migrate into, or commit, a vault created after its own was cancelled", async () => {
  const server = legacyServer(10);
  const suspended = (await (await service(server).prepareCreate(PASSPHRASE)).commit()).session;
  server.vault = null;
  await (await service(server).prepareCreate("a different passphrase")).commit();
  await assert.rejects(migrateExpenses({ session: suspended, transport: server }));
  assert.equal(server.legacy.length, 10);
  assert.equal(server.records.size, 0);
});

test("a second device finishing a migration late cannot undo newer entries", async () => {
  const server = legacyServer(120);
  const { session: laptop } = await (await service(server).prepareCreate(PASSPHRASE)).commit();
  const phone = await unlock(server);
  let uploads = 0;
  // Before the phone's second upload, the laptop finishes and its user edits and adds an entry.
  const phoneConnection = new Proxy(server, {
    get(target, name) {
      if (name !== "saveRecords") {
        const value = Reflect.get(target, name, target);
        return typeof value === "function" ? value.bind(target) : value;
      }
      return async (changes: Parameters<FakeVaultServer["saveRecords"]>[0]) => {
        if ((uploads += 1) === 2) {
          await migrateExpenses({ session: laptop, transport: server });
          const { store } = await device(server, laptop);
          await store.saveEntries({
            upserts: [{ ...store.getAllEntries()[0]!, amount: "77" }, row(uuid(900))], deleted: [],
          });
        }
        return server.saveRecords(changes);
      };
    },
  });
  await assert.rejects(migrateExpenses({ session: phone, transport: phoneConnection }));
  assert.ok(uploads >= 2);
  const entries = (await device(server, await unlock(server))).store.getAllEntries();
  assert.equal(entries.length, 121);
  assert.equal(entries[0]!.amount, "77");
  assert.ok(entries.some(({ id }) => id === uuid(900)));
});

test("a device remembers its vault and questions a server that contradicts it", () => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    },
  });
  try {
    const remote = { vaultId: uuid(1), status: "ACTIVE" as const, keyVersion: 2, revision: 5, keys: [] };
    const none = { status: "NONE" as const, setupEnabled: true };
    assert.equal(contradictsPin(readPin("expenses", OWNER), none), false, "a new device has nothing to compare");
    writePin("expenses", OWNER, { vaultId: uuid(1), keyVersion: 2 });
    const pin = readPin("expenses", OWNER);
    assert.equal(readPin("expenses", uuid(999)), null);
    assert.equal(contradictsPin(pin, remote), false);
    assert.equal(contradictsPin(pin, { ...remote, keyVersion: 3 }), false, "another device may rotate");
    for (const changed of [
      none, { ...remote, vaultId: uuid(2) }, { ...remote, status: "MIGRATING" as const }, { ...remote, keyVersion: 1 },
    ]) assert.equal(contradictsPin(pin, changed), true);
    writePin("expenses", OWNER, null);
    assert.equal(readPin("expenses", OWNER), null);
  } finally {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("a restored server is noticed even when the local copy can no longer be read", async () => {
  const { server, session } = await activeVault();
  const first = await device(server, session);
  await first.store.saveEntries({ upserts: [row(uuid(1)), row(uuid(2))], deleted: [] });
  const older = { records: structuredClone(server.records), seq: server.seq };
  await first.store.saveEntries({ upserts: [row(uuid(3))], deleted: [] });
  Object.assign(first.cache.contents!.records[0]!, { ciphertext: "A".repeat(368) });
  // Damage alone is repaired by downloading again.
  assert.equal((await device(server, session, first.cache)).store.getAllEntries().length, 3);
  Object.assign(first.cache.contents!.records[0]!, { ciphertext: "A".repeat(368) });
  Object.assign(server, older);
  await rejects(device(server, session, first.cache), "ROLLBACK");
});

test("a passkey survives a new passphrase and recovery key, and ends with rotation or removal", async () => {
  const { server } = await activeVault();
  // Stands in for the device: the same salt always gives the same secret.
  const secretFor = (salt: Uint8Array) => Uint8Array.from({ length: 32 }, (_, index) => salt[index % 16]! ^ index);
  const register = async (_vault: string, salt: Uint8Array) => ({ credentialId: "AAAAAAAAAAAAAAAAAAAAAAAAAAA=", secret: secretFor(salt) });
  let asked = false;
  await rejects(service(server).addPasskey("not the passphrase", async (...input) => { asked = true; return register(...input); }), "WRONG_PASSPHRASE");
  assert.equal(asked, false, "no passkey is created for a wrong passphrase");
  await service(server).addPasskey(PASSPHRASE, register);
  const open = () => {
    const vault = server.vault as ExistingVault;
    return service(server).unlock(vault, { kind: "PASSKEY", value: secretFor(passkeyOf(vault)!.salt) });
  };
  await open();
  await service(server).changePassphrase({ kind: "PASSPHRASE", value: PASSPHRASE }, "a brand new passphrase");
  await (await service(server).prepareRecoveryKey("a brand new passphrase")).commit();
  const { store } = await device(server, await open());
  await store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  await service(server).removePasskey();
  assert.equal(passkeyOf(server.vault as ExistingVault), null);
  await unlock(server, "a brand new passphrase");
  await service(server).addPasskey("a brand new passphrase", register);
  await (await service(server).prepareRotation("a brand new passphrase")).commit();
  assert.equal(passkeyOf(server.vault as ExistingVault), null);
});

// Stands in for the device: the same salt always gives the same secret.
const passkeySecret = (salt: Uint8Array) => Uint8Array.from({ length: 32 }, (_, index) => salt[index % 16]! ^ (index + 7));
const CREDENTIAL = "BBBBBBBBBBBBBBBBBBBBBBBBBBB=";
function passkeyDevice() {
  const state = { prompts: 0 };
  const register = async (_vault: string, salt: Uint8Array) => {
    state.prompts += 1;
    return { credentialId: CREDENTIAL, secret: passkeySecret(salt) };
  };
  return { state, register };
}
const passkeyProof = (server: FakeVaultServer) =>
  ({ kind: "PASSKEY", value: passkeySecret(passkeyOf(server.vault as ExistingVault)!.salt) }) as const;
const kinds = (server: FakeVaultServer) =>
  [...new Set((server.vault as ExistingVault).keys.map((key) => key.kind))].sort();

test("a vault can be set up with a passkey alone, and no password ever exists", async () => {
  const server = new FakeVaultServer(OWNER);
  const { state, register } = passkeyDevice();
  const prepared = await service(server).prepareCreate(register);
  assert.equal(state.prompts, 0, "the device is not asked before the recovery key was saved");
  assert.equal(server.vault, null);
  server.failNext = { name: "createVault", when: "before" };
  await assert.rejects(prepared.commit());
  const { session } = await prepared.commit();
  assert.equal(state.prompts, 1, "a retry after a lost connection does not ask for the passkey again");
  await migrateExpenses({ session, transport: server });
  assert.deepEqual(kinds(server), ["PASSKEY", "RECOVERY"]);
  assert.equal(hasPassphrase(server.vault as ExistingVault), false);

  const { store } = await device(server, session);
  await store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });
  const byPasskey = await device(server, await service(server).unlock(server.vault as ExistingVault, passkeyProof(server)));
  assert.equal((await byPasskey.store.getEntries(RANGE)).length, 1);
  const byRecovery = await device(server, await unlock(server, prepared.recoveryKey, "RECOVERY"));
  assert.equal((await byRecovery.store.getEntries(RANGE)).length, 1);
  await rejects(unlock(server, PASSPHRASE), "TAMPERED");

  await rejects(service(server).removePasskey(), "CONFLICT");
  assert.deepEqual(kinds(server), ["PASSKEY", "RECOVERY"], "the only daily way in cannot be removed");
});

test("a passkey-only vault can get a new recovery key, a password, and new keys by passkey", async () => {
  const server = new FakeVaultServer(OWNER);
  const { register } = passkeyDevice();
  const prepared = await service(server).prepareCreate(register);
  const { session } = await prepared.commit();
  await migrateExpenses({ session, transport: server });
  const first = await device(server, session);
  await first.store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });

  const replaced = await service(server).prepareRecoveryKey(passkeyProof(server));
  await replaced.commit();
  await rejects(unlock(server, prepared.recoveryKey, "RECOVERY"), "WRONG_RECOVERY_KEY");
  await unlock(server, replaced.recoveryKey, "RECOVERY");

  await service(server).changePassphrase(passkeyProof(server), PASSPHRASE);
  assert.deepEqual(kinds(server), ["PASSKEY", "PASSPHRASE", "RECOVERY"]);
  await unlock(server);

  const rotation = await service(server).prepareRotation(passkeyProof(server));
  const rotated = await rotation.commit();
  assert.deepEqual(kinds(server), ["PASSKEY", "RECOVERY"], "only the proven way in survives a rotation");
  const current = await device(server, rotated.session);
  await current.sync.reencrypt(() => undefined);
  await service(server).retire(rotated.session);
  const reopened = await device(server, await service(server).unlock(server.vault as ExistingVault, passkeyProof(server)));
  assert.equal((await reopened.store.getEntries(RANGE)).length, 1);
  assert.equal((server.vault as ExistingVault).keyVersion, 2);
  await rejects(service(server).prepareRotation({ kind: "RECOVERY", value: rotation.recoveryKey }), "CONFLICT");
});

test("after a typed unlock a passkey is added with one tap, and the offer can be thrown away", async () => {
  const { server, recoveryKey } = await activeVault();
  const { state, register } = passkeyDevice();
  const browser = new VaultService(server, { namespace: "expenses", ownerId: OWNER }, FAST, new Uint8Array(32).fill(5));
  await rejects(browser.unlockOfferingPasskey(server.vault as ExistingVault, { kind: "PASSPHRASE", value: "not the passphrase" }), "WRONG_PASSPHRASE");

  const declined = await browser.unlockOfferingPasskey(server.vault as ExistingVault, { kind: "PASSPHRASE", value: PASSPHRASE });
  assert.equal(declined.session.key(1).extractable, false, "the open session never holds exportable keys");
  declined.discard();
  await rejects(declined.accept(register), "LOCKED");
  assert.equal(state.prompts, 0);
  assert.equal(passkeyOf(server.vault as ExistingVault), null);

  const offered = await browser.unlockOfferingPasskey(server.vault as ExistingVault, { kind: "RECOVERY", value: recoveryKey });
  await offered.accept(register);
  offered.discard();
  assert.deepEqual(kinds(server), ["PASSKEY", "PASSPHRASE", "RECOVERY"]);
  await service(server).unlock(server.vault as ExistingVault, passkeyProof(server));

  // The keys were replaced on another device while the offer was waiting.
  const stale = await browser.unlockOfferingPasskey(server.vault as ExistingVault, { kind: "PASSPHRASE", value: PASSPHRASE });
  const rotated = await (await service(server).prepareRotation(PASSPHRASE)).commit();
  await (await device(server, rotated.session)).sync.reencrypt(() => undefined);
  await service(server).retire(rotated.session);
  await rejects(stale.accept(register), "KEYS_CHANGED");
  assert.equal(passkeyOf(server.vault as ExistingVault), null);
});

test("trust and duration never contradict each other", () => {
  assert.deepEqual(lockPreference(false, 15), { trusted: false, minutes: 15 });
  assert.deepEqual(lockPreference(false, 10_080), { trusted: false, minutes: DEFAULT_AUTO_LOCK_MINUTES }, "an untrusted device cannot stay open for days");
  assert.deepEqual(lockPreference(true, 15), { trusted: true, minutes: TRUSTED_DEFAULT_MINUTES });
  assert.deepEqual(lockPreference(true, 1_440), { trusted: true, minutes: 1_440 });
  assert.deepEqual(lockPreference(false, 7), { trusted: false, minutes: DEFAULT_AUTO_LOCK_MINUTES }, "an unknown value falls back");
  assert.equal(TRUSTED_DEFAULT_MINUTES, 7 * 24 * 60, "trust lasts seven days at most");
  assert.deepEqual(lockOptions(true), [1_440, 10_080]);
  assert.deepEqual(lockOptions(false), [5, 15, 30, 60]);
  assert.ok(lockOptions(false).every((minutes) => minutes <= UNTRUSTED_MAX_MINUTES));
});

test("an untrusted device keeps its keys for the tab only, and nothing survives a sign-out", async () => {
  const source = await readFile(new URL("../app/lib/encryption/vault/device-session.ts", import.meta.url), "utf8");
  assert.match(source, /trusted \? localStorage : sessionStorage/);
  const composable = await readFile(new URL("../app/composables/useExpenseVault.ts", import.meta.url), "utf8");
  assert.match(composable, /new DeviceSession\(EXPENSE_VAULT_NAMESPACE, ownerId, deviceKeyStore\(trusted\.value\)\)/);
  assert.doesNotMatch(composable, /deviceSession\(\)\.forget\(\)/, "forgetting always clears both places");
  assert.match(composable, /if \(httpStatus\(error\) === 401\) lock\(\);/, "a sign-out in another app locks an open tab");
  assert.match(composable, /lockPreference\(localStorage\.getItem\(TRUST_KEY\) !== "0", minutes\)/, "a device stays open unless app lock was chosen on it");
  const tracker = await readFile(new URL("../app/pages/tools/expense-tracker.vue", import.meta.url), "utf8");
  assert.match(tracker, /<VaultOpeningSkeleton v-if="vaultClosed && vault\.opening\.value && secureDocument" \/>\s*<VaultGate v-else-if="vaultClosed"/, "reopening shows the dashboard's outline, and the lock screen only when something is asked");
  const settings = await readFile(new URL("../app/components/expense-vault/VaultSettingsDialog.vue", import.meta.url), "utf8");
  assert.match(settings, /:checked="!vault\.trusted\.value"[\s\S]*?data-vault-app-lock/, "app lock is the one switch that stops this device from staying open");
  const plugin = await readFile(new URL("../app/plugins/expense-vault.client.ts", import.meta.url), "utf8");
  assert.match(plugin, /forgetDeviceSessions\("expenses", previous\)/);

  const auth = await import("../server/utils/auth.ts");
  const { DEVICE_COOKIE } = await import("../app/lib/secure-document.ts");
  assert.equal(auth.VAULT_DEVICE_COOKIE, DEVICE_COOKIE);
  let headers: string[] = [];
  const res = {
    getHeader: () => headers,
    setHeader: (_: string, value: string | string[]) => void (headers = [value].flat()),
    removeHeader: () => void (headers = []),
    appendHeader: (_: string, value: string) => void headers.push(value),
  };
  auth.clearAuthCookies({ node: { req: { headers: {} }, res }, context: {} } as never);
  assert.ok(headers.some((header) => header.startsWith(`${DEVICE_COOKIE}=;`) && /Max-Age=0/.test(header)), "signing out withdraws the server's half of the kept keys");
});

test("the everyday screens lead with one tap and keep technical words out", async () => {
  const read = (path: string) => readFile(new URL(`../app/${path}`, import.meta.url), "utf8");
  const gate = await read("components/expense-vault/VaultGate.vue");
  assert.match(gate, /const typing = computed\(\(\) => !withPasskey\.value \|\| otherWays\.value\)/);
  assert.match(gate, /<form v-if="typing && vault\.hasPassphrase\.value"/, "the password stays out of the way when a passkey can open the vault");
  assert.match(gate, /<VaultTrustDevice/);
  const setup = await read("components/expense-vault/VaultSetupDialog.vue");
  assert.match(setup, /const withPasskey = ref\(vault\.passkeysSupported\.value\)/);
  const step = await read("components/expense-vault/VaultRecoveryKeyStep.vue");
  assert.match(step, /:disabled="busy \|\| !saved"/, "setup cannot finish before the recovery key was saved");
  for (const language of ["en", "km"]) {
    const copy = (await read(`locales/${language}/tools.ts`)).split("\n").filter((line) => line.includes('"tools.expenseVault.'));
    assert.ok(copy.length > 100);
    for (const line of copy)
      assert.doesNotMatch(line.slice(line.indexOf('": ')), /encrypt|passphrase|AES|vault|អ៊ិនគ្រីប|ឃ្លាសម្ងាត់/i, line);
  }
});

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

test("a reload reopens the vault only with this browser's secret, owner, vault, and current key", async () => {
  const { server } = await activeVault();
  const secret = () => Uint8Array.from({ length: 32 }, (_, index) => index + 1);
  const browser = (value = secret(), ownerId = OWNER) =>
    new VaultService(server, { namespace: "expenses", ownerId }, FAST, value);
  const vault = () => server.vault as ExistingVault;
  const opened = await browser().unlock(vault(), { kind: "PASSPHRASE", value: PASSPHRASE });
  const saved = JSON.parse(JSON.stringify(opened.deviceKeys));
  const { store } = await device(server, opened);
  await store.saveEntries({ upserts: [row(uuid(1))], deleted: [] });

  const service1 = browser();
  const resumed = await service1.resume(vault(), saved);
  assert.equal(resumed.key(1).extractable, false);
  await device(server, resumed);
  await service1.resume(vault(), resumed.deviceKeys);

  assert.deepEqual((await unlock(server)).deviceKeys, [], "nothing is kept without a browser secret");
  await rejects(service(server).resume(vault(), saved), "LOCKED");
  await rejects(browser(new Uint8Array(32)).resume(vault(), saved), "LOCKED");
  await rejects(browser(secret(), uuid(999)).resume(vault(), saved), "LOCKED");
  await rejects(browser().resume({ ...vault(), vaultId: uuid(5) }, saved), "LOCKED");

  const rotated = await (await browser().prepareRotation(PASSPHRASE)).commit();
  await rejects(browser().resume(vault(), saved), "KEYS_CHANGED");
  const current = await device(server, rotated.session);
  await current.sync.reencrypt(() => undefined);
  await browser().retire(rotated.session);
  assert.deepEqual(rotated.session.deviceKeys.map((key) => key.keyVersion), [2], "retired keys are not kept");
  await browser().resume(vault(), rotated.session.deviceKeys);
});

test("kept keys expire with inactivity, are shared by tabs, and disappear on lock", async () => {
  const { server } = await activeVault();
  const opened = await new VaultService(server, { namespace: "expenses", ownerId: OWNER }, FAST, new Uint8Array(32).fill(3))
    .unlock(server.vault as ExistingVault, { kind: "PASSPHRASE", value: PASSPHRASE });
  const storage = memoryStorage();
  const tab = new DeviceSession("expenses", OWNER, storage);
  const otherTab = new DeviceSession("expenses", OWNER, storage);
  tab.save(opened.deviceKeys, 1_000);
  assert.deepEqual(otherTab.load(500, 1_499), opened.deviceKeys);
  assert.equal(new DeviceSession("expenses", uuid(999), storage).load(500, 1_100), null);
  otherTab.recordActivity(1_400);
  assert.ok(tab.load(500, 1_899));
  assert.equal(tab.load(500, 1_900), null);
  assert.equal(storage.items.size, 0, "expired keys are deleted");

  tab.save(opened.deviceKeys, 9_000);
  assert.equal(tab.load(500, 5_000), null, "a time in the future is not trusted");
  tab.save(opened.deviceKeys, 1_000);
  tab.forget();
  assert.equal(storage.items.size, 0);
  storage.setItem = () => { throw new Error("full"); };
  tab.save(opened.deviceKeys);
  assert.equal(tab.load(500), null);
});

test("batches stay below the API body limit", async () => {
  const { server, session } = await activeVault();
  const { store } = await device(server, session);
  await store.saveEntries({
    upserts: Array.from({ length: 500 }, (_, index) => row(uuid(index + 1), { note: "ខ".repeat(500) })),
    deleted: [],
  });
  const saves = server.calls.filter((call) => call.name === "saveRecords");
  assert.ok(saves.every((call) => JSON.stringify(call.body).length < 100_000));
  assert.equal(server.records.size, 501);
});

test("local summaries match the server's rules for rounding, custom, and unfinished rows", () => {
  const entry = (change: Partial<EntryPayload>) =>
    entryPayload({ type: "expense", date: "2026-10-05", category: "Food", note: "", showNote: false, amount: "1", position: 0, ...change })!;
  const summary = summarizeEntries(
    [
      entry({ amount: "0.10" }), entry({ amount: "0.20" }), entry({ category: "__custom__", customCategory: "Food", amount: "0.30" }),
      entry({ category: "__custom__", amount: "0.60" }), entry({ category: "Coffee", amount: "0.60", date: "2026-10-04" }),
      entry({ amount: "" }), entry({ amount: "0" }), entry({ date: "" }), entry({ date: "2026-11-01", amount: "50" }),
      entry({ type: "income", category: "Salary", amount: "3" }),
    ],
    RANGE,
  );
  assert.deepEqual(summary, {
    itemsCount: 6,
    totalSpent: 1.8,
    totalIncome: 3,
    dailyTrend: [
      { date: "2026-10-04", spent: 0.6, income: 0 },
      { date: "2026-10-05", spent: 1.2, income: 3 },
    ],
    categoryBreakdown: [
      { category: "Food", total: 0.6, percent: 33.3 },
      { category: "Other", total: 0.6, percent: 33.3 },
      { category: "Coffee", categoryKey: "Coffee", total: 0.6, percent: 33.3 },
    ],
  });
});
