import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AuthProvider, UserRole, type User } from '@prisma/client';
import { jwtVerify } from 'jose';
import { AuthService } from './auth.service';

jest.mock('jose', () => ({
  createRemoteJWKSet: jest.fn(() => jest.fn()),
  jwtVerify: jest.fn(),
}));

const user: User = {
  id: '4e4f663a-44da-439c-a08e-fc3a41bb0054',
  email: 'person@example.com',
  phone: null,
  name: 'Test Person',
  avatarUrl: null,
  role: UserRole.USER,
  isActive: true,
  aiDailyCreditLimit: null,
  telegramNotificationsEnabled: false,
  telegramNotificationsEnabledAt: null,
  telegramNotificationTimeZone: 'Asia/Phnom_Penh',
  telegramDailyExpenseSummaryHour: 22,
  telegramDailyExpenseSummaryLastAttemptDate: null,
  telegramBudgetAlertsEnabled: false,
  telegramWeeklyDigestEnabled: false,
  telegramWeeklyDigestHour: 20,
  telegramWeeklyDigestLastAttemptDate: null,
  createdAt: new Date('2026-08-21T00:00:00.000Z'),
  updatedAt: new Date('2026-08-21T00:00:00.000Z'),
};

const SESSION_ID = '5f0f7f4e-7a52-4c0b-9d0c-0d1c2b3a4e5f';

function createService() {
  const refreshToken = {
    findUnique: jest.fn(),
    updateMany: jest.fn(),
    create: jest.fn().mockResolvedValue({}),
    deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const socialAccount = {
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn(),
    update: jest.fn(),
  };
  const userModel = { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() };
  const authSession = {
    create: jest.fn().mockResolvedValue({ id: SESSION_ID }),
    findMany: jest.fn().mockResolvedValue([]),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const ssoAuthorizationCode = { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) };
  const prisma = {
    refreshToken,
    socialAccount,
    authSession,
    ssoAuthorizationCode,
    user: userModel,
    $transaction: jest.fn(),
  };
  // Prisma accepts either a callback or a list of pending queries.
  prisma.$transaction.mockImplementation(async (work) =>
    typeof work === 'function' ? work(prisma) : Promise.all(work),
  );
  const jwt = { signAsync: jest.fn().mockResolvedValue('new-access-token') };
  const service = new AuthService({} as never, jwt as never, prisma as never);

  return { service, refreshToken, socialAccount, userModel, authSession, jwt, prisma };
}

function storedToken(revokedAt: Date | null) {
  return {
    id: '0094d419-2e05-4d91-a43f-5079638cf503',
    tokenHash: 'stored-hash',
    userId: user.id,
    user,
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt,
    createdAt: new Date(),
  };
}

describe('AuthService phone removal', () => {
  it('clears only the authenticated active account phone', async () => {
    const { service, userModel } = createService();
    userModel.updateMany.mockResolvedValue({ count: 1 });
    await expect(service.removePhone(user.id)).resolves.toEqual({ phone: null });
    expect(userModel.updateMany).toHaveBeenCalledWith({
      where: { id: user.id, isActive: true },
      data: { phone: null },
    });
  });

  it('rejects missing or disabled accounts', async () => {
    const { service, userModel } = createService();
    userModel.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.removePhone(user.id)).rejects.toThrow(UnauthorizedException);
  });
});

describe('AuthService refresh rotation', () => {
  it('allows a parallel refresh that arrives during the rotation grace period', async () => {
    const { service, refreshToken } = createService();
    refreshToken.findUnique.mockResolvedValue(storedToken(new Date(Date.now() - 1_000)));

    const result = await service.refresh('same-browser-refresh-token');

    expect(result.accessToken).toBe('new-access-token');
    expect(result.refreshToken).toEqual(expect.any(String));
    expect(refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('rejects reuse after the rotation grace period', async () => {
    const { service, refreshToken } = createService();
    refreshToken.findUnique.mockResolvedValue(storedToken(new Date(Date.now() - 11_000)));

    await expect(service.refresh('reused-refresh-token')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshToken.create).not.toHaveBeenCalled();
  });

  it('does not fail when another request wins the atomic revocation race', async () => {
    const { service, refreshToken } = createService();
    refreshToken.findUnique.mockResolvedValue(storedToken(null));
    refreshToken.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.refresh('parallel-refresh-token')).resolves.toMatchObject({
      accessToken: 'new-access-token',
    });
  });

  it('deletes the presented token on explicit logout so rotation grace cannot revive it', async () => {
    const { service, refreshToken } = createService();
    refreshToken.findUnique.mockResolvedValue({ sessionId: null });

    await service.logout('logout-refresh-token');

    expect(refreshToken.deleteMany).toHaveBeenCalledTimes(1);
    expect(refreshToken.updateMany).not.toHaveBeenCalled();
  });
});

describe('AuthService Telegram identity compatibility', () => {
  const telegramProfile = {
    provider: AuthProvider.TELEGRAM,
    providerUserId: '987654321',
    legacyProviderUserId: '1234123412341234123',
    email: null,
    name: 'Test Person',
    avatarUrl: null,
  };

  function authenticateProvider(service: AuthService) {
    return (
      service as unknown as {
        authenticateProvider(profile: typeof telegramProfile): Promise<unknown>;
      }
    ).authenticateProvider(telegramProfile);
  }

  it('migrates an existing web Telegram account to the Mini App user ID', async () => {
    const { service, socialAccount } = createService();
    const legacyAccount = {
      id: 'b064e447-574d-411e-b53a-d56672822409',
      provider: AuthProvider.TELEGRAM,
      providerUserId: telegramProfile.legacyProviderUserId,
      providerEmail: null,
      userId: user.id,
      user,
    };
    socialAccount.findMany.mockResolvedValueOnce([legacyAccount]).mockResolvedValueOnce([{ provider: AuthProvider.TELEGRAM }]);
    socialAccount.update.mockResolvedValue({
      ...legacyAccount,
      providerUserId: telegramProfile.providerUserId,
    });

    await expect(authenticateProvider(service)).resolves.toMatchObject({
      user: { id: user.id },
    });
    expect(socialAccount.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: legacyAccount.id },
        data: { providerUserId: telegramProfile.providerUserId },
      }),
    );
  });

  it('requires a reviewed merge when Telegram identifiers belong to different users', async () => {
    const { service, socialAccount } = createService();
    const temporaryUser = { ...user, id: 'f64300df-0f20-49d6-8fa0-e8f68ccaa470' };
    socialAccount.findMany.mockResolvedValue([
      {
        id: '7027bfdb-01d0-412b-a243-14dfc4b4c91a',
        providerUserId: telegramProfile.providerUserId,
        userId: temporaryUser.id,
        user: temporaryUser,
      },
      {
        id: '0a5fa027-e46d-4630-89d0-753af994b336',
        providerUserId: telegramProfile.legacyProviderUserId,
        userId: user.id,
        user,
      },
    ]);

    await expect(authenticateProvider(service)).rejects.toBeInstanceOf(ConflictException);
    expect(socialAccount.update).not.toHaveBeenCalled();
  });

  it('saves the consented verified phone on an existing Telegram account', async () => {
    const { service, socialAccount, userModel } = createService();
    socialAccount.findMany
      .mockResolvedValueOnce([{
        id: 'b064e447-574d-411e-b53a-d56672822409',
        provider: AuthProvider.TELEGRAM,
        providerUserId: telegramProfile.providerUserId,
        providerEmail: null,
        userId: user.id,
        user,
      }])
      .mockResolvedValueOnce([{ provider: AuthProvider.TELEGRAM }]);
    userModel.update.mockResolvedValue({ ...user, phone: '+85512345678' });

    await (
      service as unknown as {
        authenticateProvider(profile: typeof telegramProfile & { phone: string }): Promise<unknown>;
      }
    ).authenticateProvider({ ...telegramProfile, phone: '+85512345678' });

    expect(userModel.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: { phone: '+85512345678' },
    });
  });
});

describe('AuthService Telegram OIDC phone consent', () => {
  const verifiedTokenPayload = {
    iss: 'https://oauth.telegram.org',
    aud: 'dummy-telegram-client',
    sub: '1234123412341234123',
    id: 987654321,
    name: 'Test Person',
    phone_number: '+85512345678',
    phone_number_verified: true,
  };

  function createTelegramService() {
    const config = {
      getOrThrow: jest.fn((key: string) => {
        if (key === 'TELEGRAM_CLIENT_ID') return 'dummy-telegram-client';
        throw new Error(`Unexpected config key: ${key}`);
      }),
    };
    const service = new AuthService(config as never, {} as never, {} as never);
    const authenticateProvider = jest.fn().mockResolvedValue({ user: { id: user.id } });
    Object.assign(service, { authenticateProvider });
    return { service, authenticateProvider };
  }

  it('uses the phone only when Telegram marks it verified', async () => {
    jest.mocked(jwtVerify).mockResolvedValueOnce({ payload: verifiedTokenPayload } as never);
    const { service, authenticateProvider } = createTelegramService();

    await (service as unknown as { authenticateTelegramToken(token: string): Promise<unknown> })
      .authenticateTelegramToken('signed-id-token');

    expect(authenticateProvider).toHaveBeenCalledWith(
      expect.objectContaining({ providerUserId: '987654321', phone: '+85512345678' }),
      undefined,
    );
  });

  it('ignores an unverified phone claim', async () => {
    jest.mocked(jwtVerify).mockResolvedValueOnce({
      payload: { ...verifiedTokenPayload, phone_number_verified: false },
    } as never);
    const { service, authenticateProvider } = createTelegramService();

    await (service as unknown as { authenticateTelegramToken(token: string): Promise<unknown> })
      .authenticateTelegramToken('signed-id-token');

    expect(authenticateProvider).toHaveBeenCalledWith(
      expect.objectContaining({ phone: null }),
      undefined,
    );
  });
});

describe('AuthService sessions', () => {
  const current = { id: user.id, role: UserRole.USER, sessionId: SESSION_ID };
  const session = (overrides: Record<string, unknown> = {}) => ({
    id: SESSION_ID,
    userId: user.id,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  });

  it('starts a session at sign-in and names the device without keeping the User-Agent', async () => {
    const { service, socialAccount, authSession, refreshToken, jwt } = createService();
    socialAccount.findMany
      .mockResolvedValueOnce([{ id: 'account', providerUserId: 'google-sub', userId: user.id, user }])
      .mockResolvedValueOnce([{ provider: AuthProvider.GOOGLE }]);
    const userAgent =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

    await (
      service as unknown as {
        authenticateProvider(profile: unknown, userAgent: string): Promise<unknown>;
      }
    ).authenticateProvider(
      { provider: AuthProvider.GOOGLE, providerUserId: 'google-sub', email: null, name: null, avatarUrl: null },
      userAgent,
    );

    expect(authSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: user.id,
          provider: AuthProvider.GOOGLE,
          deviceLabel: 'Chrome on Mac',
        }),
      }),
    );
    expect(jwt.signAsync).toHaveBeenCalledWith(expect.objectContaining({ sid: SESSION_ID }));
    expect(refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ sessionId: SESSION_ID, clientId: null }),
    });
  });

  it('keeps the session and application on refresh and slides the session forward', async () => {
    const { service, refreshToken, authSession, jwt } = createService();
    refreshToken.findUnique.mockResolvedValue({
      ...storedToken(null),
      sessionId: SESSION_ID,
      clientId: 'https://expense.example.test',
      session: session(),
    });

    await service.refresh('app-refresh-token');

    expect(authSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SESSION_ID, revokedAt: null } }),
    );
    expect(jwt.signAsync).toHaveBeenCalledWith(expect.objectContaining({ sid: SESSION_ID }));
    expect(refreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sessionId: SESSION_ID,
        clientId: 'https://expense.example.test',
      }),
    });
  });

  it('keeps tokens from before sessions existed working, without a session claim', async () => {
    const { service, refreshToken, authSession, jwt } = createService();
    refreshToken.findUnique.mockResolvedValue(storedToken(null));

    await service.refresh('legacy-refresh-token');

    expect(authSession.updateMany).not.toHaveBeenCalled();
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: user.id, role: user.role, type: 'access' });
  });

  it('refuses to refresh a revoked or expired session', async () => {
    for (const ended of [{ revokedAt: new Date() }, { expiresAt: new Date(Date.now() - 1) }]) {
      const { service, refreshToken } = createService();
      refreshToken.findUnique.mockResolvedValue({
        ...storedToken(null),
        sessionId: SESSION_ID,
        session: session(ended),
      });
      await expect(service.refresh('app-refresh-token')).rejects.toBeInstanceOf(UnauthorizedException);
      expect(refreshToken.create).not.toHaveBeenCalled();
    }
  });

  it('ends the whole session, on every application, when one of them signs out', async () => {
    const { service, refreshToken, authSession } = createService();
    refreshToken.findUnique.mockResolvedValue({ sessionId: SESSION_ID });
    authSession.findMany.mockResolvedValue([{ id: SESSION_ID }]);

    await service.logout('app-refresh-token');

    expect(authSession.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [SESSION_ID] } },
      data: { revokedAt: expect.any(Date) },
    });
    expect(refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: { in: [SESSION_ID] } },
    });
  });

  it('revokes only sessions owned by the caller', async () => {
    const { service, authSession } = createService();
    const other = '0a5fa027-e46d-4630-89d0-753af994b336';
    authSession.findMany.mockResolvedValue([]);

    await expect(service.revokeSession(current, other)).rejects.toThrow('Session not found');
    expect(authSession.findMany).toHaveBeenCalledWith({
      where: { id: other, userId: user.id, revokedAt: null },
      select: { id: true },
    });
    expect(authSession.updateMany).not.toHaveBeenCalled();
  });

  it('signs out of every device, including browsers from before sessions existed', async () => {
    const { service, authSession, refreshToken } = createService();
    authSession.findMany.mockResolvedValue([{ id: SESSION_ID }, { id: 'other-session' }]);

    await expect(service.revokeAllSessions(current)).resolves.toEqual({ revoked: 2, current: true });
    expect(authSession.findMany).toHaveBeenCalledWith({
      where: { userId: user.id, revokedAt: null },
      select: { id: true },
    });
    expect(refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: user.id, sessionId: null },
    });
  });

  it('can keep the current browser signed in while ending the others', async () => {
    const { service, authSession } = createService();
    authSession.findMany.mockResolvedValue([{ id: 'other-session' }]);

    await expect(service.revokeAllSessions(current, true)).resolves.toEqual({
      revoked: 1,
      current: false,
    });
    expect(authSession.findMany).toHaveBeenCalledWith({
      where: { userId: user.id, id: { not: SESSION_ID }, revokedAt: null },
      select: { id: true },
    });
  });

  it('marks the current session in the device list', async () => {
    const { service, authSession } = createService();
    authSession.findMany.mockResolvedValue([{ id: SESSION_ID }, { id: 'other-session' }]);

    await expect(service.sessions(current)).resolves.toEqual({
      sessions: [
        { id: SESSION_ID, current: true },
        { id: 'other-session', current: false },
      ],
    });
  });
});
