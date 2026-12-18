import { ExpenseCurrency } from '@prisma/client';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { TelegramFinanceScheduler } from './telegram-finance.scheduler';

describe('TelegramFinanceScheduler', () => {
  const prisma = {
    $queryRaw: jest.fn(),
    expenseVault: { findUnique: jest.fn() },
  };
  const notifications = { sendToUser: jest.fn() };
  let scheduler: TelegramFinanceScheduler;

  beforeEach(() => {
    jest.clearAllMocks();
    scheduler = new TelegramFinanceScheduler(
      prisma as unknown as PrismaService,
      notifications as unknown as NotificationsService,
    );
  });

  it('sends each crossed budget threshold only after an atomic claim', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        {
          userId: '00000000-0000-4000-8000-000000000001',
          currency: ExpenseCurrency.USD,
          budgetPeriod: 'MONTHLY',
          budgetInput: '100',
          periodStart: '2026-09-01',
          localDate: '2026-09-04',
          spent: '82',
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { userId: '00000000-0000-4000-8000-000000000001' },
      ]);
    notifications.sendToUser.mockResolvedValue(true);

    await expect(
      scheduler.runOnce(new Date('2026-09-04T08:00:00.000Z')),
    ).resolves.toEqual({ budgetAlerts: 1, weeklyDigests: 0 });
    expect(notifications.sendToUser).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      expect.stringContaining('Budget alert: 82% used'),
    );
  });

  it('replaces the digest with a content-free reminder for encrypted accounts', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ userId: 'owner', localDate: '2026-09-06' }]);
    prisma.expenseVault.findUnique.mockResolvedValue({ status: 'ACTIVE' });

    await scheduler.runOnce();
    const budgetSql = (prisma.$queryRaw.mock.calls[0][0] as string[]).join('');
    expect(budgetSql).toContain('expense_vaults');
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    const message = notifications.sendToUser.mock.calls[0][1] as string;
    expect(message).toContain('end-to-end encrypted');
    expect(message).not.toMatch(/\$|\d/);
  });

  it('does nothing when no finance notifications are due', async () => {
    prisma.$queryRaw.mockResolvedValue([]);

    await expect(scheduler.runOnce()).resolves.toEqual({
      budgetAlerts: 0,
      weeklyDigests: 0,
    });
    expect(notifications.sendToUser).not.toHaveBeenCalled();
  });
});
