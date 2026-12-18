import type { PrismaService } from '../../prisma/prisma.service';

export async function hasExpenseVault(prisma: PrismaService, userId: string) {
  return Boolean(
    await prisma.expenseVault.findUnique({
      where: { userId },
      select: { status: true },
    }),
  );
}

/** The server cannot total encrypted expenses, so the reminder says nothing about them. */
export function encryptedSummaryReminder(period: 'daily' | 'weekly') {
  return [
    period === 'daily' ? '🔒 Daily expense reminder' : '🔒 Weekly expense reminder',
    'Your expenses are end-to-end encrypted, so only your own devices can total them.',
    'Open ChlatWork and unlock your vault to see your summary.',
  ].join('\n');
}
