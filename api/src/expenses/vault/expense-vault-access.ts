import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

type VaultReader = Pick<Prisma.TransactionClient, 'expenseVault'>;

export const EXPENSE_VAULT_ACTIVE = 'EXPENSE_VAULT_ACTIVE';

export async function lockExpenseOwner(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  // Plaintext writes, the Telegram bot, and every vault change share this lock, so a vault can
  // never be created or committed underneath an in-flight plaintext write.
  // executeRaw avoids asking Prisma to deserialize PostgreSQL's void lock result.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
}

/** Plaintext endpoints must refuse vault owners instead of silently storing unencrypted finances. */
export async function assertNoExpenseVault(db: VaultReader, userId: string) {
  const vault = await db.expenseVault.findUnique({
    where: { userId },
    select: { status: true },
  });
  if (vault) {
    throw new ConflictException({
      statusCode: 409,
      code: EXPENSE_VAULT_ACTIVE,
      message: 'These expenses are end-to-end encrypted. Reload the page to unlock them.',
    });
  }
}
