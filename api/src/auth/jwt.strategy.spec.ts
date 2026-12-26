import { UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtStrategy } from './jwt.strategy';

const USER_ID = '4e4f663a-44da-439c-a08e-fc3a41bb0054';
const SESSION_ID = '5f0f7f4e-7a52-4c0b-9d0c-0d1c2b3a4e5f';
const activeUser = { id: USER_ID, role: UserRole.USER, isActive: true };

function createStrategy(session: Record<string, unknown> | null) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(activeUser) },
    authSession: { findUnique: jest.fn().mockResolvedValue(session) },
  };
  const config = { getOrThrow: () => 'a'.repeat(32) };
  return { strategy: new JwtStrategy(config as never, prisma as never), prisma };
}

const payload = { sub: USER_ID, role: UserRole.USER, type: 'access' as const, sid: SESSION_ID };
const liveSession = {
  userId: USER_ID,
  revokedAt: null,
  expiresAt: new Date(Date.now() + 60_000),
  user: activeUser,
};

describe('JwtStrategy session checks', () => {
  it('accepts an access token whose session is still open', async () => {
    const { strategy } = createStrategy(liveSession);
    await expect(strategy.validate(payload)).resolves.toEqual({
      id: USER_ID,
      role: UserRole.USER,
      sessionId: SESSION_ID,
    });
  });

  it('rejects an unexpired access token as soon as its session ends', async () => {
    for (const session of [
      null,
      { ...liveSession, revokedAt: new Date() },
      { ...liveSession, expiresAt: new Date(Date.now() - 1) },
      { ...liveSession, userId: '0a5fa027-e46d-4630-89d0-753af994b336' },
      { ...liveSession, user: { ...activeUser, isActive: false } },
    ]) {
      const { strategy } = createStrategy(session);
      await expect(strategy.validate(payload)).rejects.toBeInstanceOf(UnauthorizedException);
    }
  });

  it('still accepts tokens issued before sessions existed', async () => {
    const { strategy, prisma } = createStrategy(null);
    await expect(
      strategy.validate({ sub: USER_ID, role: UserRole.USER, type: 'access' }),
    ).resolves.toEqual({ id: USER_ID, role: UserRole.USER });
    expect(prisma.authSession.findUnique).not.toHaveBeenCalled();
  });
});
