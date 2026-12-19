import 'reflect-metadata';
import { validate } from 'class-validator';
import { AdminUsersQueryDto } from './dto/admin-users-query.dto';
import { userDirectory } from './user-directory';
import type { PrismaService } from '../prisma/prisma.service';

function fixture() {
  const user = {
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(21),
    findUnique: jest
      .fn()
      .mockResolvedValue({ _count: { toolUsageEvents: 27 } }),
  };
  return { user, db: { user } as unknown as PrismaService };
}

it('includes accounts without events or wallets and filters before paging', async () => {
  const { db, user } = fixture();
  const query = new AdminUsersQueryDto();
  await userDirectory(db, query);
  expect(user.count).toHaveBeenCalledWith({ where: {} });
  query.status = 'disabled';
  query.role = 'USER';
  query.page = 2;
  query.search = ' Alex ';
  await userDirectory(db, query);
  const args = user.findMany.mock.calls[1][0];
  expect(args).toMatchObject({
    skip: 20,
    take: 20,
    where: {
      isActive: false,
      role: 'USER',
      OR: [{ name: { contains: 'Alex' } }, { email: { contains: 'Alex' } }],
    },
  });
  expect(user.count).toHaveBeenLastCalledWith({ where: args.where });
});

it('selects only tool metadata within the requested account', async () => {
  const { db, user } = fixture();
  const query = new AdminUsersQueryDto();
  query.userId = '92116de1-8435-4a12-9949-152aa0778410';
  query.page = 2;
  expect(await userDirectory(db, query)).toMatchObject({ total: 27 });
  const args = user.findUnique.mock.calls[0][0];
  expect(args.where).toEqual({ id: query.userId });
  expect(args.select.toolUsageEvents).toEqual({
    skip: 20,
    take: 20,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, toolKey: true, event: true, createdAt: true },
  });
  user.findUnique.mockResolvedValue(null);
  await expect(userDirectory(db, query)).rejects.toThrow('Account not found');
});

it('rejects invalid ids and pages', async () => {
  const query = new AdminUsersQueryDto();
  query.userId = 'invalid';
  query.page = 0;
  expect(await validate(query)).toHaveLength(2);
});
