import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type ExpenseVault,
  type ExpenseVaultKey,
  type ExpenseVaultRecord,
  Prisma,
} from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CommitVaultMigrationDto,
  CreateVaultDto,
  EraseVaultDto,
  ReplaceVaultKeysDto,
  RestorePlaintextDto,
  RetireVaultKeyDto,
  SaveVaultRecordsDto,
  VaultRecordUpsertDto,
  VaultWrappedKeyDto,
} from './dto/expense-vault.dto';
import { lockExpenseOwner } from './expense-vault-access';
import {
  VAULT_LEGACY_PAGE_SIZE,
  VAULT_MAX_RECORDS,
  VAULT_PAGE_CIPHERTEXT_BYTES,
  VAULT_PAGE_SIZE,
} from './expense-vault.constants';

const TRANSACTION = { maxWait: 10_000, timeout: 30_000 };
const KDF_FOR_KIND = {
  PASSPHRASE: 'ARGON2ID',
  RECOVERY: 'HKDF-SHA256',
  PASSKEY: 'HKDF-SHA256',
} as const;

const encode = (value: Uint8Array) => Buffer.from(value).toString('base64');
const decode = (value: string) => Uint8Array.from(Buffer.from(value, 'base64'));
const sameBytes = (stored: Uint8Array | null, sent: string) =>
  stored !== null && encode(stored) === sent;

/** Stores and orders ciphertext. Nothing here can decrypt a record or learn a key. */
@Injectable()
export class ExpenseVaultService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private get setupEnabled() {
    return (
      String(this.config.get('EXPENSE_VAULT_SETUP_ENABLED')).toLowerCase() ===
      'true'
    );
  }

  async getVault(userId: string) {
    const vault = await this.prisma.expenseVault.findUnique({
      where: { userId },
      include: { keys: true },
    });
    if (!vault) {
      // The rollout switch only hides setup. It never locks an existing vault owner out.
      return { status: 'NONE' as const, setupEnabled: this.setupEnabled };
    }
    return this.serializeVault(vault, vault.keys);
  }

  async createVault(userId: string, dto: CreateVaultDto) {
    if (!this.setupEnabled)
      throw new ForbiddenException('Encrypted expenses are not available yet');
    this.assertKeySet(dto.keys, [1]);
    return this.prisma.$transaction(async (tx) => {
      await lockExpenseOwner(tx, userId);
      if (await tx.expenseVault.findUnique({ where: { userId } }))
        throw new ConflictException('This account already has an expense vault');
      const vault = await tx.expenseVault.create({
        data: { userId, vaultId: dto.vaultId },
      });
      const keys = await this.writeKeys(tx, userId, dto.keys);
      return this.serializeVault(vault, keys);
    }, TRANSACTION);
  }

  /** Covers passphrase change, recovery-key regeneration, and the first step of a key rotation. */
  async replaceKeys(userId: string, dto: ReplaceVaultKeysDto) {
    return this.prisma.$transaction(async (tx) => {
      const vault = await this.lockVault(tx, userId, dto.vaultId, 'ACTIVE');
      this.assertRevision(vault, dto.expectedRevision);
      const live = new Set(
        (
          await tx.expenseVaultKey.findMany({
            where: { userId },
            select: { keyVersion: true },
          })
        ).map((key) => key.keyVersion),
      );
      if (dto.keyVersion === vault.keyVersion + 1) {
        if (live.size !== 1)
          throw new ConflictException('Finish the current key rotation first');
        live.add(dto.keyVersion);
      } else if (dto.keyVersion !== vault.keyVersion) {
        throw new BadRequestException('Invalid vault key version');
      }
      // Dropping a live version here would make its records permanently unreadable.
      this.assertKeySet(dto.keys, [...live]);
      await tx.expenseVaultKey.deleteMany({ where: { userId } });
      const keys = await this.writeKeys(tx, userId, dto.keys);
      const updated = await tx.expenseVault.update({
        where: { userId },
        data: { keyVersion: dto.keyVersion, revision: { increment: 1 } },
      });
      return this.serializeVault(updated, keys);
    }, TRANSACTION);
  }

  async retireOldKeys(userId: string, dto: RetireVaultKeyDto) {
    return this.prisma.$transaction(async (tx) => {
      const vault = await this.lockVault(tx, userId, dto.vaultId, 'ACTIVE');
      this.assertRevision(vault, dto.expectedRevision);
      const remaining = await tx.expenseVaultRecord.count({
        where: { userId, deleted: false, keyVersion: { not: vault.keyVersion } },
      });
      if (remaining)
        throw new ConflictException('Some records still use the previous key');
      await tx.expenseVaultKey.deleteMany({
        where: { userId, keyVersion: { not: vault.keyVersion } },
      });
      const updated = await tx.expenseVault.update({
        where: { userId },
        data: { revision: { increment: 1 } },
        include: { keys: true },
      });
      return this.serializeVault(updated, updated.keys);
    }, TRANSACTION);
  }

  async getRecords(userId: string, sinceInput?: string) {
    if (sinceInput !== undefined && !/^\d{1,15}$/.test(sinceInput))
      throw new BadRequestException('Invalid synchronization cursor');
    const since = BigInt(sinceInput ?? 0);
    const vault = await this.prisma.expenseVault.findUnique({
      where: { userId },
    });
    if (!vault) throw new NotFoundException('Expense vault not found');
    const found = await this.prisma.expenseVaultRecord.findMany({
      where: { userId, changeSeq: { gt: since } },
      orderBy: { changeSeq: 'asc' },
      take: VAULT_PAGE_SIZE,
    });
    // Bound the response by bytes as well as rows; hosted proxies cap response size.
    let bytes = 0;
    const page = found.filter((record, index) => {
      bytes += record.ciphertext?.length ?? 0;
      return index === 0 || bytes <= VAULT_PAGE_CIPHERTEXT_BYTES;
    });
    return {
      records: page.map((record) => this.serializeRecord(record)),
      cursor: Number(page.at(-1)?.changeSeq ?? since),
      hasMore: page.length < found.length || found.length === VAULT_PAGE_SIZE,
      lastSeq: Number(vault.lastSeq),
      vaultId: vault.vaultId,
    };
  }

  async saveRecords(userId: string, dto: SaveVaultRecordsDto) {
    const ids = [...dto.upserts, ...dto.deletes].map((record) => record.id);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('Invalid encrypted change set');
    try {
      return await this.prisma.$transaction(
        (tx) => this.applyRecords(tx, userId, ids, dto),
        TRANSACTION,
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Encrypted record could not be saved');
      throw error;
    }
  }

  private async applyRecords(
    tx: Prisma.TransactionClient,
    userId: string,
    ids: string[],
    dto: SaveVaultRecordsDto,
  ) {
    const vault = await this.lockVault(tx, userId, dto.vaultId);
    if (dto.migrating !== (vault.status === 'MIGRATING'))
      throw new ConflictException(
        dto.migrating
          ? 'Another device already finished encrypting these expenses'
          : 'Finish encrypting existing expenses first',
      );
    if (dto.migrating) await this.assertMigrating(tx, userId, dto);
    const stored = new Map(
      (
        await tx.expenseVaultRecord.findMany({
          where: { userId, id: { in: ids } },
        })
      ).map((record) => [record.id, record]),
    );
    const previousSeq = vault.lastSeq;
    let seq = previousSeq;
    const inserts: Prisma.ExpenseVaultRecordCreateManyInput[] = [];

    for (const record of dto.upserts) {
      const current = stored.get(record.id);
      if (current && this.isSameWrite(current, record)) continue;
      // A device that missed a rotation must reload keys instead of writing under the retired one.
      if (record.keyVersion !== vault.keyVersion)
        throw new ConflictException('The vault key changed on another device');
      const data = {
        recordType: record.recordType,
        revision: record.revision,
        encryptionVersion: record.encryptionVersion,
        keyVersion: record.keyVersion,
        algorithm: record.algorithm,
        nonce: decode(record.nonce),
        ciphertext: decode(record.ciphertext),
      };
      if (!current) {
        if (record.revision !== 1) throw this.staleRecord();
        inserts.push({ userId, id: record.id, ...data, changeSeq: ++seq });
        continue;
      }
      if (
        current.deleted ||
        current.recordType !== record.recordType ||
        current.revision + 1 !== record.revision
      )
        throw this.staleRecord();
      await tx.expenseVaultRecord.update({
        where: { userId_id: { userId, id: record.id } },
        data: { ...data, changeSeq: ++seq },
      });
    }

    if (inserts.length) {
      const live = await tx.expenseVaultRecord.count({
        where: { userId, deleted: false },
      });
      if (live + inserts.length > VAULT_MAX_RECORDS)
        throw new BadRequestException('This expense vault is full');
      await tx.expenseVaultRecord.createMany({ data: inserts });
    }

    for (const deletion of dto.deletes) {
      const current = stored.get(deletion.id);
      if (!current || current.deleted) continue;
      if (current.revision + 1 !== deletion.revision) throw this.staleRecord();
      // Keep only a tombstone so other devices learn about the deletion; the ciphertext is removed.
      await tx.expenseVaultRecord.update({
        where: { userId_id: { userId, id: deletion.id } },
        data: {
          deleted: true,
          nonce: null,
          ciphertext: null,
          revision: deletion.revision,
          changeSeq: ++seq,
        },
      });
    }

    if (seq !== previousSeq)
      await tx.expenseVault.update({
        where: { userId },
        data: { lastSeq: seq },
      });
    return { previousSeq: Number(previousSeq), lastSeq: Number(seq) };
  }

  /** Plaintext readable only by its owner, and only while that owner is migrating it. */
  async getLegacy(userId: string, after?: string) {
    if (after !== undefined && !/^-?\d{1,9}$/.test(after))
      throw new BadRequestException('Invalid migration cursor');
    const vault = await this.prisma.expenseVault.findUnique({
      where: { userId },
    });
    if (vault?.status !== 'MIGRATING')
      throw new ConflictException('No expense migration is in progress');
    const entries = await this.prisma.expenseEntry.findMany({
      where: {
        userId,
        ...(after === undefined ? {} : { position: { gt: Number(after) } }),
      },
      orderBy: { position: 'asc' },
      take: VAULT_LEGACY_PAGE_SIZE,
    });
    return {
      snapshot:
        after === undefined
          ? await this.legacySnapshot(this.prisma, userId)
          : undefined,
      entries: entries.map((entry) => ({
        id: entry.id,
        position: entry.position,
        type: entry.type.toLowerCase(),
        date: entry.entryDate?.toISOString().slice(0, 10) ?? '',
        category: entry.category,
        customCategory: entry.customCategory ?? undefined,
        note: entry.note,
        showNote: entry.showNote,
        amount: entry.amountInput,
        amountValue: entry.amount?.toFixed(2) ?? null,
      })),
      next:
        entries.length === VAULT_LEGACY_PAGE_SIZE
          ? entries.at(-1)!.position
          : null,
    };
  }

  /** Deletes legacy plaintext only when every row has a stored ciphertext and nothing changed. */
  async commitMigration(userId: string, dto: CommitVaultMigrationDto) {
    return this.prisma.$transaction(async (tx) => {
      const vault = await this.lockVault(tx, userId, dto.vaultId);
      const keys = await tx.expenseVaultKey.findMany({ where: { userId } });
      // A retry after a lost response must not be reported as a failed migration.
      if (vault.status === 'ACTIVE') return this.serializeVault(vault, keys);

      const snapshot = await this.legacySnapshot(tx, userId);
      if (snapshot.digest !== dto.legacyDigest)
        throw new ConflictException('Saved expenses changed; verify them again');
      const [{ missing }] = await tx.$queryRaw<Array<{ missing: number }>>`
        SELECT COUNT(*)::integer AS missing
        FROM expense_entries AS entry
        WHERE entry."userId" = ${userId}::uuid
          AND NOT EXISTS (
            SELECT 1 FROM expense_vault_records AS record
            WHERE record.user_id = entry."userId" AND record.id = entry.id
              AND record.record_type = 'entry' AND NOT record.deleted
          )
      `;
      const [encrypted, profile] = await Promise.all([
        tx.expenseVaultRecord.count({
          where: { userId, recordType: 'entry', deleted: false },
        }),
        tx.expenseVaultRecord.count({
          where: { userId, recordType: 'profile', deleted: false },
        }),
      ]);
      if (missing || encrypted !== snapshot.count || profile !== 1)
        throw new ConflictException('Some expenses are not encrypted yet');

      await this.removePlaintext(tx, userId);
      const updated = await tx.expenseVault.update({
        where: { userId },
        data: { status: 'ACTIVE', migratedAt: new Date() },
      });
      return this.serializeVault(updated, keys);
    }, TRANSACTION);
  }

  async erase(userId: string, dto: EraseVaultDto) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockVault(
        tx,
        userId,
        dto.vaultId,
        dto.action === 'CANCEL_MIGRATION' ? 'MIGRATING' : 'ACTIVE',
      );
      await tx.expenseVault.delete({ where: { userId } });
      return { status: 'NONE' as const, setupEnabled: this.setupEnabled };
    }, TRANSACTION);
  }

  /**
   * Turns encryption off. The server cannot read a record, so the owner's browser sends what it
   * decrypted; this only checks that nothing is missing and nothing changed since. The vault goes
   * and the plaintext arrives in one transaction, so the account is never without its expenses.
   */
  async restorePlaintext(userId: string, dto: RestorePlaintextDto) {
    const ids = dto.entries.map((entry) => entry.id);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('Invalid expense list');
    const entries = dto.entries.map((entry, position) => ({
      id: entry.id,
      userId,
      position,
      type: entry.type.toUpperCase() as 'EXPENSE' | 'INCOME',
      entryDate: entry.date ? this.plaintextDate(entry.date) : null,
      category: entry.category,
      customCategory: entry.customCategory || null,
      note: entry.note,
      showNote: entry.showNote,
      amount: entry.amount ? new Prisma.Decimal(entry.amount) : null,
      amountInput: entry.amount,
    }));
    return this.prisma.$transaction(async (tx) => {
      const vault = await this.lockVault(tx, userId, dto.vaultId, 'ACTIVE');
      if (Number(vault.lastSeq) !== dto.lastSeq)
        throw new ConflictException(
          'These expenses changed on another device; try again',
        );
      const stored = await tx.expenseVaultRecord.findMany({
        where: { userId, recordType: 'entry', deleted: false },
        select: { id: true },
      });
      const sent = new Set(ids);
      if (stored.length !== sent.size || stored.some(({ id }) => !sent.has(id)))
        throw new ConflictException('Some expenses are missing; try again');

      // First, because the database refuses plaintext for as long as the vault exists.
      await tx.expenseVault.delete({ where: { userId } });
      await tx.expenseEntry.createMany({ data: entries });
      const profile = {
        currency: dto.profile.currency,
        rangeMode: dto.profile.rangeMode.toUpperCase() as
          | 'ALL'
          | 'MONTH'
          | 'WEEK'
          | 'TODAY',
        budgetPeriod: dto.profile.budgetPeriod.toUpperCase() as
          | 'MONTHLY'
          | 'WEEKLY',
        budgetInput: dto.profile.budgetAmount,
        rawInput: dto.profile.raw,
      };
      await tx.expenseProfile.upsert({
        where: { userId },
        create: { userId, ...profile },
        update: profile,
      });
      return { status: 'NONE' as const, setupEnabled: this.setupEnabled };
    }, TRANSACTION);
  }

  private plaintextDate(value: string) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    )
      throw new BadRequestException('Invalid expense date');
    return date;
  }

  private async removePlaintext(tx: Prisma.TransactionClient, userId: string) {
    await tx.expenseEntry.deleteMany({ where: { userId } });
    await tx.expenseProfile.updateMany({
      where: { userId },
      data: {
        budgetInput: '',
        rawInput: '',
        budgetPeriod: 'MONTHLY',
        rangeMode: 'MONTH',
      },
    });
    // The bot keeps its own copies of amounts, notes, transcripts, and receipt extractions.
    await tx.telegramBotConversationState.deleteMany({ where: { userId } });
    await tx.telegramBotPendingExpense.deleteMany({ where: { userId } });
    await tx.telegramBudgetAlertState.deleteMany({ where: { userId } });
    await tx.aiGeneration.updateMany({
      where: {
        userId,
        feature: { in: ['CHLATWORK_VOICE', 'CHLATWORK_RECEIPT'] },
      },
      data: { result: Prisma.DbNull, inputSummary: null },
    });
  }

  private async legacySnapshot(
    db: Pick<Prisma.TransactionClient, 'expenseEntry' | 'expenseProfile'>,
    userId: string,
  ) {
    const [entries, profile] = await Promise.all([
      db.expenseEntry.findMany({
        where: { userId },
        orderBy: { id: 'asc' },
        select: { id: true, updatedAt: true, type: true, amount: true },
      }),
      db.expenseProfile.findUnique({ where: { userId } }),
    ]);
    const hash = createHash('sha256');
    hash.update(`profile:${profile?.updatedAt.toISOString() ?? 'none'}\n`);
    let expense = new Prisma.Decimal(0);
    let income = new Prisma.Decimal(0);
    for (const entry of entries) {
      hash.update(`${entry.id}:${entry.updatedAt.toISOString()}\n`);
      if (entry.type === 'INCOME') income = income.add(entry.amount ?? 0);
      else expense = expense.add(entry.amount ?? 0);
    }
    return {
      count: entries.length,
      totalExpense: expense.toFixed(2),
      totalIncome: income.toFixed(2),
      digest: hash.digest('hex'),
      profile: profile && {
        currency: profile.currency,
        rangeMode: profile.rangeMode.toLowerCase(),
        budgetPeriod: profile.budgetPeriod.toLowerCase(),
        budgetAmount: profile.budgetInput,
        raw: profile.rawInput,
      },
    };
  }

  private async lockVault(
    tx: Prisma.TransactionClient,
    userId: string,
    vaultId: string,
    status?: 'MIGRATING' | 'ACTIVE',
  ) {
    await lockExpenseOwner(tx, userId);
    const vault = await tx.expenseVault.findUnique({ where: { userId } });
    if (!vault) throw new NotFoundException('Expense vault not found');
    if (vault.vaultId !== vaultId)
      throw new ConflictException('This expense vault was replaced');
    if (status && vault.status !== status)
      throw new ConflictException(
        status === 'ACTIVE'
          ? 'Finish encrypting existing expenses first'
          : 'No expense migration is in progress',
      );
    return vault;
  }

  private async assertMigrating(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: SaveVaultRecordsDto,
  ) {
    // New entries must wait for the commit; otherwise cancelling a migration could lose them.
    const entries = dto.upserts.filter((item) => item.recordType === 'entry');
    const known = await tx.expenseEntry.count({
      where: { userId, id: { in: entries.map((item) => item.id) } },
    });
    if (known !== entries.length)
      throw new ConflictException('Finish encrypting existing expenses first');
  }

  private assertRevision(vault: ExpenseVault, expected: number) {
    if (vault.revision !== expected)
      throw new ConflictException('The vault changed on another device');
  }

  private assertKeySet(keys: VaultWrappedKeyDto[], versions: number[]) {
    // The recovery key is the only way back in after a lost phone or a forgotten password, so it
    // is never optional. Day to day a password, a passkey, or both may open the vault; whichever
    // is used must open every live version, or a rotation would look like data loss.
    const kinds = ['RECOVERY'];
    for (const kind of ['PASSPHRASE', 'PASSKEY'])
      if (keys.some((key) => key.kind === kind)) kinds.push(kind);
    if (kinds.length === 1)
      throw new BadRequestException(
        'A vault needs a password or a passkey besides its recovery key',
      );
    const expected = versions.flatMap((version) =>
      kinds.map((kind) => `${version}:${kind}`),
    );
    const actual = new Set(keys.map((key) => `${key.keyVersion}:${key.kind}`));
    if (
      keys.length !== expected.length ||
      actual.size !== expected.length ||
      expected.some((name) => !actual.has(name)) ||
      keys.some((key) => key.kdf !== KDF_FOR_KIND[key.kind])
    )
      throw new BadRequestException(
        'Every live key needs one wrap of each kind in use',
      );
  }

  private async writeKeys(
    tx: Prisma.TransactionClient,
    userId: string,
    keys: VaultWrappedKeyDto[],
  ) {
    await tx.expenseVaultKey.createMany({
      data: keys.map((key) => ({
        userId,
        keyVersion: key.keyVersion,
        kind: key.kind,
        encryptionVersion: key.encryptionVersion,
        algorithm: key.algorithm,
        kdf: key.kdf,
        kdfSalt: decode(key.kdfSalt),
        kdfMemoryKib: key.kdf === 'ARGON2ID' ? key.kdfMemoryKib : null,
        kdfIterations: key.kdf === 'ARGON2ID' ? key.kdfIterations : null,
        kdfParallelism: key.kdf === 'ARGON2ID' ? key.kdfParallelism : null,
        nonce: decode(key.nonce),
        wrappedKey: decode(key.wrappedKey),
        credentialId:
          key.kind === 'PASSKEY' ? decode(key.credentialId!) : null,
      })),
    });
    return tx.expenseVaultKey.findMany({ where: { userId } });
  }

  private isSameWrite(
    current: ExpenseVaultRecord,
    sent: VaultRecordUpsertDto,
  ) {
    return (
      current.revision === sent.revision &&
      current.keyVersion === sent.keyVersion &&
      sameBytes(current.nonce, sent.nonce) &&
      sameBytes(current.ciphertext, sent.ciphertext)
    );
  }

  private staleRecord() {
    return new ConflictException('This entry changed on another device');
  }

  private serializeVault(vault: ExpenseVault, keys: ExpenseVaultKey[]) {
    return {
      vaultId: vault.vaultId,
      status: vault.status as 'MIGRATING' | 'ACTIVE',
      keyVersion: vault.keyVersion,
      revision: vault.revision,
      keys: keys.map((key) => ({
        keyVersion: key.keyVersion,
        kind: key.kind,
        encryptionVersion: key.encryptionVersion,
        algorithm: key.algorithm,
        kdf: key.kdf,
        kdfSalt: encode(key.kdfSalt),
        kdfMemoryKib: key.kdfMemoryKib ?? undefined,
        kdfIterations: key.kdfIterations ?? undefined,
        kdfParallelism: key.kdfParallelism ?? undefined,
        nonce: encode(key.nonce),
        wrappedKey: encode(key.wrappedKey),
        credentialId: key.credentialId ? encode(key.credentialId) : undefined,
      })),
    };
  }

  private serializeRecord(record: ExpenseVaultRecord) {
    return {
      id: record.id,
      ownerId: record.userId,
      recordType: record.recordType,
      revision: record.revision,
      encryptionVersion: record.encryptionVersion,
      keyVersion: record.keyVersion,
      algorithm: record.algorithm,
      nonce: record.nonce && encode(record.nonce),
      ciphertext: record.ciphertext && encode(record.ciphertext),
      deleted: record.deleted,
      changeSeq: Number(record.changeSeq),
    };
  }
}
