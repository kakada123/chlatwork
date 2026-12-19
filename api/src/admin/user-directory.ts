import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isUUID } from 'class-validator';
import type { PrismaService } from '../prisma/prisma.service';
import type { AdminUsersQueryDto } from './dto/admin-users-query.dto';

const account = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  aiWallet: { select: { balance: true } },
  _count: { select: { toolUsageEvents: true } },
} satisfies Prisma.UserSelect;
const newest = [{ createdAt: 'desc' }, { id: 'desc' }] as const;

export async function userDirectory(
  prisma: PrismaService,
  query: AdminUsersQueryDto,
) {
  const pageSize = 20;
  const paging = {
    skip: (query.page - 1) * pageSize,
    take: pageSize,
    orderBy: [...newest],
  };
  if (query.userId) {
    // Scope before pagination so other users' activity never consumes this page.
    const user = await prisma.user.findUnique({
      where: { id: query.userId },
      select: {
        ...account,
        toolUsageEvents: {
          ...paging,
          select: { id: true, toolKey: true, event: true, createdAt: true },
        },
      },
    });
    if (!user) throw new NotFoundException('Account not found');
    return { user, total: user._count.toolUsageEvents, pageSize };
  }

  const search = query.search.trim();
  const where: Prisma.UserWhereInput = {};
  if (query.role !== 'all') where.role = query.role;
  if (query.status !== 'all') where.isActive = query.status === 'enabled';
  if (search) {
    const contains = search.replace(/[\\%_]/g, '\\$&');
    where.OR = [
      { name: { contains, mode: 'insensitive' } },
      { email: { contains, mode: 'insensitive' } },
      ...(isUUID(search) ? [{ id: search }] : []),
    ];
  }
  const [items, total] = await Promise.all([
    prisma.user.findMany({ where, ...paging, select: account }),
    prisma.user.count({ where }),
  ]);
  return { items, total, pageSize };
}
