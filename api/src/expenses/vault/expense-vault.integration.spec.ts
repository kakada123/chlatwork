import type { INestApplication, LoggerService } from '@nestjs/common';
import { execFile, execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { createExpenseVaultTestApp } from '../../../test/expense-vault-app';
import { PrismaService } from '../../prisma/prisma.service';
import { ExpenseVaultService } from './expense-vault.service';

// Jest cannot parse this ESM package, and no test here signs in through Google or Telegram.
jest.mock('jose', () => ({ createRemoteJWKSet: jest.fn(), jwtVerify: jest.fn() }));

// Started by scripts/expense-vault-stack.mjs, which creates and removes a throwaway PostgreSQL.
const describeWithDatabase = process.env.EXPENSE_VAULT_TEST_DATABASE
  ? describe
  : describe.skip;

const base64 = (length: number) => randomBytes(length).toString('base64');
const key = (kind: 'PASSPHRASE' | 'RECOVERY', keyVersion = 1) => ({
  keyVersion,
  kind,
  encryptionVersion: 1,
  algorithm: 'AES-256-GCM',
  kdf: kind === 'PASSPHRASE' ? 'ARGON2ID' : 'HKDF-SHA256',
  kdfSalt: base64(16),
  ...(kind === 'PASSPHRASE'
    ? { kdfMemoryKib: 65_536, kdfIterations: 3, kdfParallelism: 1 }
    : {}),
  nonce: base64(12),
  wrappedKey: base64(48),
});
const keys = (version = 1) => [key('PASSPHRASE', version), key('RECOVERY', version)];
const record = (id: string, change = {}) => ({
  id,
  recordType: 'entry',
  revision: 1,
  encryptionVersion: 1,
  keyVersion: 1,
  algorithm: 'AES-256-GCM',
  nonce: base64(12),
  ciphertext: base64(272),
  ...change,
});

describeWithDatabase('Expense vault API on PostgreSQL', () => {
  jest.setTimeout(30_000);
  let app: INestApplication;
  let prisma: PrismaService;
  let baseUrl: string;
  let sign: (id: string) => Promise<string>;
  const logs: string[] = [];

  beforeAll(async () => {
    const capture = (...values: unknown[]) => void logs.push(JSON.stringify(values));
    const logger: LoggerService = { log: capture, error: capture, warn: capture, debug: capture, verbose: capture };
    const created = await createExpenseVaultTestApp(logger);
    app = created.app;
    sign = created.signAccessToken;
    prisma = app.get(PrismaService);
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  }, 60_000);
  afterAll(() => app?.close());

  async function user() {
    const { id } = await prisma.user.create({ data: { name: 'Vault Test' } });
    const token = await sign(id);
    const vaultId = randomUUID();
    const call = async (method: string, path: string, sent?: unknown) => {
      const body =
        path.startsWith('/vault') && method !== 'GET'
          ? { vaultId, ...(path === '/vault/records' ? { migrating: false } : {}), ...(sent as object) }
          : sent;
      const response = await fetch(`${baseUrl}/expenses${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, body: await response.json().catch(() => null) };
    };
    return { id, vaultId, call };
  }
  const entry = (id: string, change = {}) => ({
    id, type: 'expense', date: '2026-10-05', category: 'Food', note: 'plain-note-marker',
    showNote: true, amount: '12.34', ...change,
  });
  const save = (upserts: unknown[], deletes: unknown[] = []) => ({ upserts, deletes });
  const move = (upserts: unknown[]) => ({ ...save(upserts), migrating: true });

  /** A migrated vault for tests that start after setup. */
  async function activeVault() {
    const owner = await user();
    expect((await owner.call('POST', '/vault', { keys: keys() })).status).toBe(201);
    await owner.call('POST', '/vault/records', move([record(owner.id, { recordType: 'profile' })]));
    const legacy = await owner.call('GET', '/vault/legacy');
    const committed = await owner.call('POST', '/vault/commit', { legacyDigest: legacy.body.snapshot.digest });
    expect(committed.body.status).toBe('ACTIVE');
    return owner;
  }

  it('migrates plaintext only after every row is encrypted, then removes every plaintext copy', async () => {
    const owner = await user();
    const ids = [randomUUID(), randomUUID()];
    await owner.call('PUT', '/profile', { currency: 'KHR', budgetPeriod: 'weekly', budgetAmount: '7654321' });
    expect((await owner.call('PATCH', '/entries', { upserts: ids.map((id) => entry(id)), deleted: [] })).status).toBe(200);
    await prisma.telegramBotPendingExpense.create({
      data: {
        userId: owner.id, telegramUserId: '1', chatId: 1, sourceMessageId: 1, amountInput: '55',
        currency: 'USD', category: 'Food', note: 'plain-bot-marker', entryDate: new Date('2026-10-05'),
        expiresAt: new Date(Date.now() + 1e6),
      },
    });
    // Asynchronous, because the API under test runs in this process and must keep answering.
    const dump = async () =>
      (
        await promisify(execFile)(
          process.env.EXPENSE_VAULT_PG_DUMP!,
          ['--data-only', process.env.DATABASE_URL!],
          { encoding: 'utf8', maxBuffer: 1e9 },
        )
      ).stdout;
    const markers = ['plain-note-marker', 'plain-bot-marker', '7654321'];
    // Prove the markers are visible first, so their absence after the migration means something.
    const before = await dump();
    for (const marker of markers) expect(before).toContain(marker);

    await owner.call('POST', '/vault', { keys: keys() });
    const legacy = await owner.call('GET', '/vault/legacy');
    expect(legacy.body.snapshot).toMatchObject({ count: 2, totalExpense: '24.68', totalIncome: '0.00' });
    const digest = { legacyDigest: legacy.body.snapshot.digest };

    // Plaintext writes are closed as soon as the migration starts.
    expect((await owner.call('PATCH', '/entries', { upserts: [entry(randomUUID())], deleted: [] })).status).toBe(409);
    expect((await owner.call('GET', '/summary?from=2026-10-01&to=2026-10-31')).status).toBe(409);
    // A partial upload cannot delete anything, and unknown entries cannot join a migration.
    await owner.call('POST', '/vault/records', move([record(ids[0])]));
    expect((await owner.call('POST', '/vault/commit', digest)).status).toBe(409);
    expect((await owner.call('POST', '/vault/records', move([record(randomUUID())]))).status).toBe(409);
    expect(await prisma.expenseEntry.count({ where: { userId: owner.id } })).toBe(2);

    await owner.call('POST', '/vault/records', move([record(ids[1]), record(owner.id, { recordType: 'profile' })]));
    expect((await owner.call('POST', '/vault/commit', { legacyDigest: '0'.repeat(64) })).status).toBe(409);
    expect((await owner.call('POST', '/vault/commit', digest)).body.status).toBe('ACTIVE');
    // Retrying after a lost response succeeds.
    expect((await owner.call('POST', '/vault/commit', digest)).body.status).toBe('ACTIVE');

    expect(await prisma.expenseEntry.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.telegramBotPendingExpense.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.expenseProfile.findUnique({ where: { userId: owner.id } })).toMatchObject({ budgetInput: '', rawInput: '' });
    expect((await owner.call('GET', '/vault/legacy')).status).toBe(409);
    const after = await dump();
    expect(after).toContain(owner.id);
    for (const marker of markers) expect(after).not.toContain(marker);
  }, 60_000);

  it('rejects plaintext for vault owners at the database, whoever writes it', async () => {
    const owner = await activeVault();
    await expect(
      prisma.expenseEntry.create({
        data: { userId: owner.id, position: 0, type: 'EXPENSE', category: 'Food', note: '', showNote: false, amountInput: '1' },
      }),
    ).rejects.toThrow('EXPENSE_VAULT_PLAINTEXT_REJECTED');
    await expect(
      prisma.expenseProfile.update({ where: { userId: owner.id }, data: { budgetInput: '5' } }),
    ).rejects.toThrow();
    for (const [method, path, body] of [
      ['PUT', '/profile', { currency: 'USD', budgetPeriod: 'monthly', budgetAmount: '5' }],
      ['POST', '/quick-entry', { amount: '5', category: 'Food', date: '2026-10-05', note: '' }],
      ['GET', '/state'],
      ['GET', '/entries?from=2026-10-01&to=2026-10-31'],
    ] as const) {
      const response = await owner.call(method, path, body);
      expect([path, response.status]).toEqual([path, 409]);
    }
    // The preference switch is not financial data and keeps working.
    expect((await owner.call('PUT', '/quick-entry/settings', { enabled: true, currency: 'KHR' })).body).toEqual({ enabled: true, currency: 'KHR' });
  });

  it('keeps accounts apart and rejects unauthenticated requests', async () => {
    const [first, second] = [await activeVault(), await activeVault()];
    const id = randomUUID();
    const sent = record(id);
    await first.call('POST', '/vault/records', save([sent]));
    expect(JSON.stringify((await second.call('GET', '/vault/records')).body)).not.toContain(id);
    // The same record ID in another account is a separate record, not an overwrite.
    await second.call('POST', '/vault/records', save([record(id)]));
    const stored = await first.call('GET', '/vault/records');
    expect(stored.body.records.find((item: { id: string }) => item.id === id)).toMatchObject({
      ownerId: first.id, ciphertext: sent.ciphertext,
    });
    for (const path of ['', '/records', '/legacy'])
      expect((await fetch(`${baseUrl}/expenses/vault${path}`)).status).toBe(401);
  });

  it('orders revisions, accepts identical retries, and refuses stale or replayed writes', async () => {
    const owner = await activeVault();
    const id = randomUUID();
    const first = record(id);
    const created = await owner.call('POST', '/vault/records', save([first]));
    expect(created.body.lastSeq).toBe(created.body.previousSeq + 1);
    const retried = await owner.call('POST', '/vault/records', save([first]));
    expect(retried.body.lastSeq).toBe(created.body.lastSeq);
    expect((await owner.call('POST', '/vault/records', save([record(id, { revision: 2 })]))).status).toBe(200);
    for (const stale of [first, record(id, { revision: 2 }), record(id, { revision: 4 })])
      expect((await owner.call('POST', '/vault/records', save([stale]))).status).toBe(409);
    // Same nonce under the same key is refused even for a different record.
    expect((await owner.call('POST', '/vault/records', save([record(randomUUID(), { nonce: (await owner.call('GET', '/vault/records')).body.records.at(-1).nonce })]))).status).toBe(409);

    expect((await owner.call('POST', '/vault/records', save([], [{ id, revision: 2 }]))).status).toBe(409);
    expect((await owner.call('POST', '/vault/records', save([], [{ id, revision: 3 }]))).status).toBe(200);
    const changes = await owner.call('GET', `/vault/records?since=${created.body.lastSeq}`);
    expect(changes.body.records).toEqual([expect.objectContaining({ id, deleted: true, ciphertext: null, revision: 3 })]);
    // A deleted record cannot be resurrected by replaying it.
    expect((await owner.call('POST', '/vault/records', save([record(id, { revision: 4 })]))).status).toBe(409);
  });

  it('applies exactly one of many concurrent edits and gives every change its own sequence', async () => {
    const owner = await activeVault();
    const id = randomUUID();
    await owner.call('POST', '/vault/records', save([record(id)]));
    const edits = await Promise.all(
      Array.from({ length: 8 }, () => owner.call('POST', '/vault/records', save([record(id, { revision: 2 })]))),
    );
    expect(edits.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(edits.filter(({ status }) => status === 409)).toHaveLength(7);
    await Promise.all(Array.from({ length: 8 }, () => owner.call('POST', '/vault/records', save([record(randomUUID())]))));
    const { records, lastSeq } = (await owner.call('GET', '/vault/records')).body;
    const sequences = records.map((item: { changeSeq: number }) => item.changeSeq);
    expect(new Set(sequences).size).toBe(sequences.length);
    expect(Math.max(...sequences)).toBe(lastSeq);
  });

  it('pages through every record', async () => {
    const owner = await activeVault();
    for (let batch = 0; batch < 5; batch += 1)
      await owner.call('POST', '/vault/records', save(Array.from({ length: 50 }, () => record(randomUUID()))));
    let since = 0;
    let count = 0;
    for (let more = true; more; ) {
      const { body } = await owner.call('GET', `/vault/records?since=${since}`);
      count += body.records.length;
      since = body.cursor;
      more = body.hasMore;
    }
    expect(count).toBe(251);
    expect((await owner.call('GET', '/vault/records?since=-1')).status).toBe(400);
  });

  it('changes and rotates keys without ever dropping one that records still need', async () => {
    const owner = await activeVault();
    const id = randomUUID();
    await owner.call('POST', '/vault/records', save([record(id)]));
    const put = (body: unknown) => owner.call('PUT', '/vault/keys', body);
    const changed = await put({ expectedRevision: 1, keyVersion: 1, keys: keys() });
    expect(changed.body.revision).toBe(2);
    expect((await put({ expectedRevision: 1, keyVersion: 1, keys: keys() })).status).toBe(409);
    expect((await put({ expectedRevision: 2, keyVersion: 2, keys: keys(2) })).status).toBe(400);
    expect((await put({ expectedRevision: 2, keyVersion: 3, keys: [...keys(1), ...keys(3)] })).status).toBe(400);
    expect((await put({ expectedRevision: 2, keyVersion: 2, keys: [...keys(1), ...keys(2)] })).status).toBe(200);
    expect((await owner.call('POST', '/vault/keys/retire', { expectedRevision: 3 })).status).toBe(409);
    expect((await owner.call('POST', '/vault/records', save([record(randomUUID())]))).status).toBe(409);
    await owner.call('POST', '/vault/records', save([
      record(id, { revision: 2, keyVersion: 2 }),
      record(owner.id, { recordType: 'profile', revision: 2, keyVersion: 2 }),
    ]));
    const retired = await owner.call('POST', '/vault/keys/retire', { expectedRevision: 3 });
    expect(retired.body.keys.map((item: { keyVersion: number }) => item.keyVersion)).toEqual([2, 2]);
  });

  it('stores a passkey only as a complete extra set of wraps', async () => {
    const owner = await activeVault();
    const passkey = (version: number, change = {}) => ({
      ...key('RECOVERY', version), kind: 'PASSKEY', credentialId: base64(20), ...change,
    });
    const put = (expectedRevision: number, keyVersion: number, sent: unknown[]) =>
      owner.call('PUT', '/vault/keys', { expectedRevision, keyVersion, keys: sent });
    for (const sent of [
      [...keys(), passkey(1, { credentialId: undefined })],
      [...keys(), passkey(1, { credentialId: base64(8) })],
      [...keys(), passkey(1), passkey(1)],
      [key('PASSPHRASE', 1), passkey(1)],
      [key('RECOVERY', 1)],
    ]) expect((await put(1, 1, sent)).status).toBe(400);
    const added = passkey(1);
    expect((await put(1, 1, [...keys(), added])).body.keys).toContainEqual(expect.objectContaining(added));
    expect((await put(2, 2, [...keys(1), ...keys(2), passkey(2)])).status).toBe(400);
    const removed = await put(2, 1, keys());
    expect(removed.body.keys.some((item: object) => 'credentialId' in item)).toBe(false);
  });

  it('accepts a vault opened by a passkey alone, as long as the recovery key remains', async () => {
    const owner = await user();
    const passkey = { ...key('RECOVERY', 1), kind: 'PASSKEY', credentialId: base64(20) };
    const recovery = key('RECOVERY', 1);
    expect((await owner.call('POST', '/vault', { vaultId: randomUUID(), keys: [passkey] })).status).toBe(400);
    const created = await owner.call('POST', '/vault', { vaultId: randomUUID(), keys: [passkey, recovery] });
    expect(created.status).toBe(201);
    expect(created.body.keys.map((item: { kind: string }) => item.kind).sort()).toEqual(['PASSKEY', 'RECOVERY']);
  });

  it('refuses malformed payloads and anything that looks like a raw key or passphrase', async () => {
    const owner = await user();
    const [passphrase, recovery] = keys();
    for (const body of [
      {}, { keys: [] }, { keys: [passphrase] }, { keys: [passphrase, passphrase] },
      { keys: [passphrase, recovery], passphrase: 'never-send-this' },
      { keys: [{ ...passphrase, kdfMemoryKib: 1024 }, recovery] },
      { keys: [{ ...passphrase, kdf: 'HKDF-SHA256' }, recovery] },
      { keys: [{ ...passphrase, wrappedKey: base64(32) }, recovery] },
      { keys: [{ ...passphrase, dataKey: base64(32) }, recovery] },
    ]) expect((await owner.call('POST', '/vault', body)).status).toBe(400);
    const active = await activeVault();
    for (const change of [
      { id: 'not-a-uuid' }, { recordType: 'note' }, { revision: 0 }, { encryptionVersion: 2 }, { algorithm: 'none' },
      { nonce: base64(11) }, { ciphertext: 'not base64!' }, { ciphertext: base64(33_000) }, { plaintext: '12.34' },
      { ciphertext: '' },
    ]) expect((await active.call('POST', '/vault/records', save([record(randomUUID(), change)]))).status).toBe(400);
    expect((await active.call('POST', '/vault/records', save(Array.from({ length: 101 }, () => record(randomUUID(), { ciphertext: base64(17) }))))).status).toBe(400);
    expect((await active.call('POST', '/vault/records', save([record(randomUUID(), { ciphertext: base64(80_000) })]))).status).toBe(413);
  });

  it('cancelling keeps plaintext; erasing needs its own action', async () => {
    const owner = await user();
    const id = randomUUID();
    await owner.call('PATCH', '/entries', { upserts: [entry(id)], deleted: [] });
    await owner.call('POST', '/vault', { keys: keys() });
    await owner.call('POST', '/vault/records', move([record(id)]));
    expect(await prisma.expenseVaultRecord.count({ where: { userId: owner.id } })).toBe(1);
    expect((await owner.call('DELETE', '/vault', { action: 'ERASE_ENCRYPTED_DATA' })).status).toBe(409);
    expect((await owner.call('DELETE', '/vault', { action: 'CANCEL_MIGRATION' })).body.status).toBe('NONE');
    expect((await owner.call('GET', '/entries?from=2026-10-01&to=2026-10-31')).body).toHaveLength(1);
    expect(await prisma.expenseVaultRecord.count({ where: { userId: owner.id } })).toBe(0);
    const active = await activeVault();
    expect((await active.call('DELETE', '/vault', { action: 'CANCEL_MIGRATION' })).status).toBe(409);
    expect((await active.call('DELETE', '/vault', { action: 'ERASE_ENCRYPTED_DATA' })).body.status).toBe('NONE');
  });

  it('turns encryption off only with every entry, in one step that leaves ordinary expenses', async () => {
    const owner = await activeVault();
    const ids = [randomUUID(), randomUUID()];
    const { lastSeq } = (await owner.call('POST', '/vault/records', save(ids.map((id) => record(id))))).body;
    // Larger than the default request limit, which only this request may exceed.
    const raw = 'old pasted text '.repeat(20_000);
    const profile = { currency: 'KHR', rangeMode: 'week', budgetPeriod: 'weekly', budgetAmount: '50', raw };
    const all = [entry(ids[1], { note: 'second first' }), entry(ids[0], { type: 'income', amount: '7' })];
    const off = (entries: unknown[], change = {}) =>
      owner.call('POST', '/vault/plaintext', { lastSeq, profile, entries, ...change });

    // The server cannot read the records, so it insists on exactly the entries it stores.
    expect((await off([all[0]])).status).toBe(409);
    expect((await off([all[0], entry(randomUUID())])).status).toBe(409);
    expect((await off([all[0], all[0]])).status).toBe(400);
    expect((await off(all, { lastSeq: lastSeq - 1 })).status).toBe(409);
    expect((await off([all[0], entry(ids[0], { date: '2026-13-40' })])).status).toBe(400);
    expect((await off(all, { vaultId: randomUUID() })).status).toBe(409);
    expect((await (await user()).call('POST', '/vault/plaintext', { lastSeq, profile, entries: all })).status).toBe(404);
    // Every refusal left the account encrypted and without plaintext.
    expect((await owner.call('GET', '/vault')).body.status).toBe('ACTIVE');
    expect(await prisma.expenseEntry.count({ where: { userId: owner.id } })).toBe(0);

    expect((await off(all)).body).toEqual({ status: 'NONE', setupEnabled: true });
    expect(await prisma.expenseVaultRecord.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.expenseVaultKey.count({ where: { userId: owner.id } })).toBe(0);
    const rows = await prisma.expenseEntry.findMany({ where: { userId: owner.id }, orderBy: { position: 'asc' } });
    expect(rows.map(({ id, note, type, amountInput }) => ({ id, note, type, amountInput }))).toEqual([
      { id: ids[1], note: 'second first', type: 'EXPENSE', amountInput: '12.34' },
      { id: ids[0], note: 'plain-note-marker', type: 'INCOME', amountInput: '7' },
    ]);
    expect(await prisma.expenseProfile.findUnique({ where: { userId: owner.id } })).toMatchObject({
      currency: 'KHR', rangeMode: 'WEEK', budgetPeriod: 'WEEKLY', budgetInput: '50', rawInput: raw,
    });
    // A retry after a lost response finds no vault, and the ordinary endpoints work again.
    expect((await off(all)).status).toBe(404);
    expect((await owner.call('PATCH', '/entries', { upserts: [entry(randomUUID())], deleted: [] })).status).toBe(200);
    expect((await owner.call('GET', '/summary?from=2026-10-01&to=2026-10-31')).status).toBe(200);
  });

  it('refuses every write meant for a vault that was erased and created again', async () => {
    const owner = await activeVault();
    const id = randomUUID();
    await owner.call('DELETE', '/vault', { action: 'ERASE_ENCRYPTED_DATA' });
    const vaultId = randomUUID();
    expect((await owner.call('POST', '/vault', { vaultId, keys: keys() })).body.vaultId).toBe(vaultId);
    const digest = (await owner.call('GET', '/vault/legacy')).body.snapshot.digest;
    // `call` still names the erased vault, like a tab or a suspended device that missed the change.
    for (const [method, path, body] of [
      ['POST', '/vault/records', move([record(owner.id, { recordType: 'profile' })])],
      ['POST', '/vault/records', save([record(id)])],
      ['POST', '/vault/commit', { legacyDigest: digest }],
      ['PUT', '/vault/keys', { expectedRevision: 1, keyVersion: 1, keys: keys() }],
      ['POST', '/vault/keys/retire', { expectedRevision: 1 }],
      ['DELETE', '/vault', { action: 'CANCEL_MIGRATION' }],
    ] as const) expect([path, (await owner.call(method, path, body)).status]).toEqual([path, 409]);
    expect((await owner.call('GET', '/vault/records')).body).toMatchObject({ vaultId, records: [] });
  });

  it('stops a second device from replaying a migration after the first one finished', async () => {
    const owner = await activeVault();
    const id = randomUUID();
    await owner.call('POST', '/vault/records', save([record(id)]));
    for (const body of [
      move([record(id, { revision: 2 })]),
      { ...save([], [{ id, revision: 2 }]), migrating: true },
    ]) expect((await owner.call('POST', '/vault/records', body)).status).toBe(409);
    expect((await owner.call('GET', '/vault/records')).body.records).toContainEqual(
      expect.objectContaining({ id, revision: 1, deleted: false }),
    );
  });

  it('keeps no transcript from an AI job that finishes after encryption was turned on', async () => {
    const [owner, other] = [await activeVault(), await user()];
    const job = (userId: string, feature: 'CHLATWORK_VOICE' | 'CHLATWORK_ASSISTANT') =>
      prisma.aiGeneration.create({
        data: {
          userId, feature, idempotencyKey: randomUUID(), requestHash: 'x'.repeat(64),
          inputSummary: 'lunch', creditCost: 1, result: { text: 'lunch' },
        },
      });
    expect(await job(owner.id, 'CHLATWORK_VOICE')).toMatchObject({ result: null, inputSummary: null });
    expect((await job(other.id, 'CHLATWORK_VOICE')).result).not.toBeNull();
    expect((await job(owner.id, 'CHLATWORK_ASSISTANT')).result).not.toBeNull();
  });

  it('the rollout switch stops new vaults without locking existing owners out', async () => {
    const owner = await activeVault();
    const fresh = await user();
    const service = app.get(ExpenseVaultService, { strict: false });
    jest.spyOn(service as never, 'setupEnabled', 'get').mockReturnValue(false as never);
    try {
      expect((await fresh.call('GET', '/vault')).body).toEqual({ status: 'NONE', setupEnabled: false });
      expect((await fresh.call('POST', '/vault', { keys: keys() })).status).toBe(403);
      expect((await owner.call('GET', '/vault')).body.status).toBe('ACTIVE');
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('limits key changes per account and never logs request content', async () => {
    const owner = await activeVault();
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 22; attempt += 1)
      statuses.push((await owner.call('PUT', '/vault/keys', { expectedRevision: 999, keyVersion: 1, keys: keys() })).status);
    expect(statuses.at(0)).toBe(409);
    expect(statuses.at(-1)).toBe(429);
    const other = await activeVault();
    expect((await other.call('GET', '/vault')).status).toBe(200);
    for (const marker of ['plain-note-marker', 'never-send-this', 'wrappedKey', 'ciphertext', '12.34'])
      expect(logs.join('\n')).not.toContain(marker);
  });

  it('rolls back only while no user depends on a vault', async () => {
    const sql = readFileSync(process.env.EXPENSE_VAULT_ROLLBACK_SQL!, 'utf8');
    const run = () =>
      execFileSync(process.env.EXPENSE_VAULT_PSQL!, ['-v', 'ON_ERROR_STOP=1', '-q', process.env.DATABASE_URL!], { input: sql, stdio: ['pipe', 'pipe', 'pipe'] });
    expect(run).toThrow(/Refusing to remove expense vaults/);
    expect(await prisma.expenseVault.count()).toBeGreaterThan(0);
    await prisma.expenseVault.deleteMany();
    run();
    expect(await prisma.$queryRaw`SELECT to_regclass('expense_vaults')::text AS name`).toEqual([{ name: null }]);
    const owner = await prisma.user.create({ data: { name: 'After rollback' } });
    await prisma.expenseEntry.create({
      data: { userId: owner.id, position: 0, type: 'EXPENSE', category: 'Food', note: '', showNote: false, amountInput: '1' },
    });
  });
});
