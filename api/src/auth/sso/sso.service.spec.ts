import { createHash, createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { createIdTokenSigner } from './id-token';
import { readSsoConfig } from './sso-clients';
import { SsoService } from './sso.service';

// AuthService imports jose, an ES module Jest cannot load here. Nothing in this file calls it.
jest.mock('jose', () => ({ createRemoteJWKSet: jest.fn(() => jest.fn()), jwtVerify: jest.fn() }));

const ISSUER = 'https://auth.example.test';
const CLIENT = 'https://expense.example.test';
const REDIRECT = `${CLIENT}/api/auth/sso/callback`;
const SESSION_ID = '5f0f7f4e-7a52-4c0b-9d0c-0d1c2b3a4e5f';
const USER_ID = '4e4f663a-44da-439c-a08e-fc3a41bb0054';
const VERIFIER = 'v'.repeat(64);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const PRIVATE_JWK = JSON.stringify(
  generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }),
);

interface CodeRow {
  codeHash: string;
  sessionId: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  nonce: string | null;
  expiresAt: Date;
  usedAt: Date | null;
}

function createService(env: Record<string, string> = {}) {
  const values: Record<string, string> = {
    SSO_ISSUER: ISSUER,
    SSO_CLIENT_ORIGINS: `${CLIENT},https://games.example.test`,
    SSO_SIGNING_PRIVATE_JWK: PRIVATE_JWK,
    ...env,
  };
  const session = {
    id: SESSION_ID,
    userId: USER_ID,
    revokedAt: null as Date | null,
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date('2026-12-26T00:00:00.000Z'),
    user: {
      id: USER_ID,
      name: 'Test Person',
      email: 'person@example.com',
      avatarUrl: null,
      role: UserRole.USER,
      isActive: true,
    },
  };
  const codes = new Map<string, CodeRow>();
  const refreshToken = { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) };
  const prisma = {
    refreshToken,
    ssoAuthorizationCode: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn(({ data }: { data: CodeRow }) => {
        codes.set(data.codeHash, { ...data, usedAt: null });
        return Promise.resolve(data);
      }),
      updateMany: jest.fn(({ where, data }: { where: { codeHash: string }; data: { usedAt: Date } }) => {
        const row = codes.get(where.codeHash);
        if (!row || row.usedAt || row.expiresAt <= new Date()) return Promise.resolve({ count: 0 });
        row.usedAt = data.usedAt;
        return Promise.resolve({ count: 1 });
      }),
      findUnique: jest.fn(({ where }: { where: { codeHash: string } }) => {
        const row = codes.get(where.codeHash);
        return Promise.resolve(row ? { ...row, session } : null);
      }),
    },
    $transaction: jest.fn((work: Array<Promise<unknown>>) => Promise.all(work)),
  };
  const auth = {
    issueSessionTokens: jest.fn().mockResolvedValue({
      user: { id: USER_ID },
      accessToken: 'app-access-token',
      refreshToken: 'app-refresh-token',
    }),
    me: jest.fn().mockResolvedValue({ id: USER_ID, name: 'Test Person', email: null, avatarUrl: null }),
  };
  const config = {
    get: (key: string) => values[key],
    getOrThrow: (key: string) => {
      if (!values[key]) throw new Error(`${key} is required`);
      return values[key];
    },
  };
  const service = new SsoService(config as never, prisma as never, auth as never);
  return { service, prisma, auth, codes, session, refreshToken };
}

const currentUser = { id: USER_ID, role: UserRole.USER, sessionId: SESSION_ID };
const authorizeRequest = {
  clientId: CLIENT,
  redirectUri: REDIRECT,
  codeChallenge: CHALLENGE,
  codeChallengeMethod: 'S256' as const,
  nonce: 'nonce-value',
};
const tokenRequest = (code: string, overrides: Record<string, string> = {}) => ({
  grant_type: 'authorization_code',
  code,
  code_verifier: VERIFIER,
  client_id: CLIENT,
  redirect_uri: REDIRECT,
  ...overrides,
});

async function oauthErrorOf(work: Promise<unknown>) {
  const error = await work.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(BadRequestException);
  return ((error as BadRequestException).getResponse() as { error: string }).error;
}

describe('single sign-on client registry', () => {
  it('is off unless an issuer is configured', () => {
    expect(readSsoConfig(() => undefined)).toBeNull();
    expect(() => createService({ SSO_ISSUER: '', SSO_CLIENT_ORIGINS: '' }).service.discovery()).toThrow(NotFoundException);
  });

  it('rejects half-configured or unsafe registries at startup', () => {
    const read = (values: Record<string, string>) => () => readSsoConfig((key) => values[key]);
    expect(read({ SSO_CLIENT_ORIGINS: CLIENT })).toThrow(/requires SSO_ISSUER/);
    expect(read({ SSO_ISSUER: ISSUER })).toThrow(/at least one/);
    expect(read({ SSO_ISSUER: ISSUER, SSO_CLIENT_ORIGINS: ISSUER })).toThrow(/must not include/);
    expect(read({ SSO_ISSUER: ISSUER, SSO_CLIENT_ORIGINS: 'https://*.example.test' })).toThrow();
    expect(read({ SSO_ISSUER: ISSUER, SSO_CLIENT_ORIGINS: 'http://plain.example.test' })).toThrow();
    expect(read({ SSO_ISSUER: `${ISSUER}/path`, SSO_CLIENT_ORIGINS: CLIENT })).toThrow();
  });

  it('accepts only the exact registered redirect URI', () => {
    const { service } = createService();
    expect(service.client(CLIENT, REDIRECT)).toMatchObject({ clientId: CLIENT });
    for (const [clientId, redirectUri] of [
      [CLIENT, `${REDIRECT}/`],
      [CLIENT, `${REDIRECT}?next=https://evil.example`],
      [CLIENT, `${CLIENT}/api/auth/telegram/callback`],
      [CLIENT, 'https://games.example.test/api/auth/sso/callback'],
      [CLIENT, `https://expense.example.test.evil.example/api/auth/sso/callback`],
      ['https://evil.example', 'https://evil.example/api/auth/sso/callback'],
      [CLIENT.toUpperCase(), REDIRECT],
    ]) {
      expect(() => service.client(clientId!, redirectUri!)).toThrow(BadRequestException);
    }
  });

  it('refuses a signing key that is not a private P-256 key without echoing it', () => {
    const rsa = JSON.stringify(
      generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'jwk' }),
    );
    for (const value of ['', 'not-json', rsa]) {
      expect(() => createIdTokenSigner(value)).toThrow(/SSO_SIGNING_PRIVATE_JWK/);
    }
    expect(() => createIdTokenSigner('secret-material')).not.toThrow(/secret-material/);
  });
});

describe('single sign-on authorization code flow', () => {
  it('exchanges a code for tokens tied to the same session and a verifiable ID token', async () => {
    const { service, auth, session } = createService();
    const { code } = await service.authorize(currentUser, authorizeRequest);

    const result = await service.token(tokenRequest(code));

    expect(auth.issueSessionTokens).toHaveBeenCalledWith(session.user, SESSION_ID, CLIENT);
    expect(result).toMatchObject({
      token_type: 'Bearer',
      access_token: 'app-access-token',
      refresh_token: 'app-refresh-token',
      user: { id: USER_ID },
    });
    const [header, payload, signature] = result.id_token.split('.') as [string, string, string];
    const jwk = service.jwks().keys[0]!;
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({
      alg: 'ES256',
      typ: 'JWT',
      kid: jwk.kid,
    });
    expect(
      verify(
        'sha256',
        Buffer.from(`${header}.${payload}`),
        { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature, 'base64url'),
      ),
    ).toBe(true);
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toMatchObject({
      iss: ISSUER,
      aud: CLIENT,
      sub: USER_ID,
      sid: SESSION_ID,
      nonce: 'nonce-value',
    });
    expect(jwk).not.toHaveProperty('d');
  });

  it('stores only a hash of the code', async () => {
    const { service, codes } = createService();
    const { code } = await service.authorize(currentUser, authorizeRequest);
    expect([...codes.keys()]).toEqual([createHash('sha256').update(code).digest('hex')]);
    expect(JSON.stringify([...codes.values()])).not.toContain(code);
  });

  it('refuses a session-less token and an unregistered redirect URI', async () => {
    const { service } = createService();
    await expect(
      service.authorize({ id: USER_ID, role: UserRole.USER }, authorizeRequest),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(
      await oauthErrorOf(
        service.authorize(currentUser, { ...authorizeRequest, redirectUri: `${REDIRECT}/x` }),
      ),
    ).toBe('invalid_request');
  });

  it('rejects a wrong verifier, client or redirect URI and burns the code', async () => {
    const mismatches: Array<Record<string, string>> = [
      { code_verifier: 'w'.repeat(64) },
      { client_id: 'https://games.example.test' },
      { redirect_uri: 'https://games.example.test/api/auth/sso/callback' },
    ];
    for (const overrides of mismatches) {
      const { service, auth } = createService();
      const { code } = await service.authorize(currentUser, authorizeRequest);
      expect(await oauthErrorOf(service.token(tokenRequest(code, overrides)))).toBe('invalid_grant');
      // The failed attempt consumed the code, so the right verifier no longer works either.
      expect(await oauthErrorOf(service.token(tokenRequest(code)))).toBe('invalid_grant');
      expect(auth.issueSessionTokens).not.toHaveBeenCalled();
    }
  });

  it('allows a code once, and a replay ends the tokens the first use obtained', async () => {
    const { service, auth, refreshToken } = createService();
    const { code } = await service.authorize(currentUser, authorizeRequest);
    await service.token(tokenRequest(code));

    expect(await oauthErrorOf(service.token(tokenRequest(code)))).toBe('invalid_grant');
    expect(auth.issueSessionTokens).toHaveBeenCalledTimes(1);
    expect(refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: SESSION_ID, clientId: CLIENT },
    });
  });

  it('rejects expired and unknown codes and other grant types', async () => {
    const { service, codes } = createService();
    const { code } = await service.authorize(currentUser, authorizeRequest);
    [...codes.values()][0]!.expiresAt = new Date(Date.now() - 1);
    expect(await oauthErrorOf(service.token(tokenRequest(code)))).toBe('invalid_grant');
    expect(await oauthErrorOf(service.token(tokenRequest('unknown-code')))).toBe('invalid_grant');
    expect(
      await oauthErrorOf(service.token(tokenRequest(code, { grant_type: 'refresh_token' }))),
    ).toBe('unsupported_grant_type');
  });

  it('issues nothing once the session was revoked or the account disabled', async () => {
    for (const end of [
      (session: { revokedAt: Date | null }) => (session.revokedAt = new Date()),
      (session: { user: { isActive: boolean } }) => (session.user.isActive = false),
    ]) {
      const { service, auth, session } = createService();
      const { code } = await service.authorize(currentUser, authorizeRequest);
      end(session);
      expect(await oauthErrorOf(service.token(tokenRequest(code)))).toBe('invalid_grant');
      expect(auth.issueSessionTokens).not.toHaveBeenCalled();
    }
  });

  it('publishes discovery metadata that matches the issuer', () => {
    expect(createService().service.discovery()).toMatchObject({
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/authorize`,
      code_challenge_methods_supported: ['S256'],
      response_types_supported: ['code'],
    });
  });
});
