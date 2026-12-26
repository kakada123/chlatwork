import { createHash, randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { createSsoTestApp } from '../../../test/sso-app';
import { PrismaService } from '../../prisma/prisma.service';

// Jest cannot parse this ESM package, and no test here signs in through Google or Telegram.
jest.mock('jose', () => ({ createRemoteJWKSet: jest.fn(), jwtVerify: jest.fn() }));

// Started by scripts/sso-stack.mjs, which creates and removes a throwaway PostgreSQL.
const describeWithDatabase = process.env.SSO_TEST_DATABASE ? describe : describe.skip;

const ISSUER = 'http://auth.localhost:3217';
const EXPENSE = 'http://expense.localhost:3217';
const MAIN = 'http://localhost:3217';
const callback = (origin: string) => `${origin}/api/auth/sso/callback`;

describeWithDatabase('Single sign-on API on PostgreSQL', () => {
  jest.setTimeout(30_000);
  let app: INestApplication;
  let prisma: PrismaService;
  let baseUrl: string;
  let sign: (sub: string, sid?: string) => Promise<string>;

  beforeAll(async () => {
    const created = await createSsoTestApp();
    app = created.app;
    sign = created.signAccessToken;
    prisma = app.get(PrismaService);
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  }, 60_000);
  afterAll(() => app?.close());

  async function call(
    method: string,
    path: string,
    options: { token?: string; json?: unknown; form?: Record<string, string> } = {},
  ) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body: options.form
        ? new URLSearchParams(options.form)
        : options.json !== undefined
          ? JSON.stringify(options.json)
          : undefined,
    });
    return {
      status: response.status,
      headers: response.headers,
      body: (await response.json().catch(() => null)) as Record<string, any> | null,
    };
  }

  /** A person signed in on the central host: a user, one session and its access token. */
  async function signedIn() {
    const user = await prisma.user.create({ data: { name: 'SSO Test' } });
    const session = await prisma.authSession.create({
      data: {
        userId: user.id,
        provider: 'GOOGLE',
        deviceLabel: 'Chrome on Mac',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    return { user, session, central: await sign(user.id, session.id) };
  }

  /** What an application does: ask for a code with a PKCE challenge, then redeem it. */
  async function join(central: string, origin: string) {
    const verifier = randomBytes(48).toString('base64url');
    const authorized = await call('POST', '/auth/sso/authorize', {
      token: central,
      json: {
        clientId: origin,
        redirectUri: callback(origin),
        codeChallenge: createHash('sha256').update(verifier).digest('base64url'),
        codeChallengeMethod: 'S256',
        nonce: 'integration-nonce',
      },
    });
    const request = {
      grant_type: 'authorization_code',
      code: String(authorized.body?.code),
      code_verifier: verifier,
      client_id: origin,
      redirect_uri: callback(origin),
    };
    return { authorized, request, tokens: await call('POST', '/auth/sso/token', { form: request }) };
  }

  it('publishes discovery metadata and a public-only signing key', async () => {
    const discovery = await call('GET', '/auth/sso/openid-configuration');
    expect(discovery.body).toMatchObject({ issuer: ISSUER, token_endpoint: `${ISSUER}/token` });
    const jwks = await call('GET', '/auth/sso/jwks');
    expect(jwks.body?.keys).toHaveLength(1);
    expect(jwks.body?.keys[0]).toMatchObject({ kty: 'EC', crv: 'P-256', alg: 'ES256' });
    expect(jwks.body?.keys[0]).not.toHaveProperty('d');
  });

  it('recognises only registered applications', async () => {
    const query = (clientId: string, redirectUri: string) =>
      `/auth/sso/client?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
    expect((await call('GET', query(EXPENSE, callback(EXPENSE)))).status).toBe(200);
    for (const [clientId, redirectUri] of [
      [EXPENSE, `${callback(EXPENSE)}?x=1`],
      [EXPENSE, callback(MAIN)],
      ['https://evil.example', 'https://evil.example/api/auth/sso/callback'],
      ['', ''],
    ]) {
      const response = await call('GET', query(clientId!, redirectUri!));
      expect(response.status).toBe(400);
      expect(response.body?.error).toBe('invalid_request');
    }
  });

  it('lets a second application join the same sign-in without a new login', async () => {
    const { user, session, central } = await signedIn();
    const { authorized, tokens } = await join(central, EXPENSE);

    expect(authorized.status).toBe(201);
    expect(tokens.status).toBe(200);
    expect(tokens.headers.get('cache-control')).toBe('no-store');
    expect(tokens.body).toMatchObject({ token_type: 'Bearer', user: { id: user.id } });

    const me = await call('GET', '/auth/me', { token: tokens.body!.access_token });
    expect(me.body).toMatchObject({ id: user.id });
    const info = await call('GET', '/auth/sso/userinfo', { token: tokens.body!.access_token });
    expect(info.body).toMatchObject({ sub: user.id, name: 'SSO Test' });

    const stored = await prisma.refreshToken.findMany({ where: { sessionId: session.id } });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ clientId: EXPENSE, userId: user.id });

    const devices = await call('GET', '/auth/sessions', { token: tokens.body!.access_token });
    expect(devices.body?.sessions).toEqual([
      expect.objectContaining({ id: session.id, current: true, deviceLabel: 'Chrome on Mac' }),
    ]);

    // Refreshing keeps the application inside the same session.
    const refreshed = await call('POST', '/auth/refresh', {
      json: { refreshToken: tokens.body!.refresh_token },
    });
    expect(refreshed.status).toBe(201);
    expect(
      await prisma.refreshToken.count({ where: { sessionId: session.id, clientId: EXPENSE } }),
    ).toBe(2);
  });

  it('refuses requests that break the protocol', async () => {
    const { central, user } = await signedIn();
    const body = {
      clientId: EXPENSE,
      redirectUri: callback(EXPENSE),
      codeChallenge: 'a'.repeat(43),
      codeChallengeMethod: 'S256',
    };
    expect((await call('POST', '/auth/sso/authorize', { json: body })).status).toBe(401);
    // A token from before sessions existed has no session to share.
    expect(
      (await call('POST', '/auth/sso/authorize', { token: await sign(user.id), json: body })).status,
    ).toBe(401);
    for (const change of [
      { codeChallengeMethod: 'plain' },
      { codeChallenge: 'short' },
      { redirectUri: `${callback(EXPENSE)}/` },
      { clientId: 'https://evil.example', redirectUri: 'https://evil.example/api/auth/sso/callback' },
    ]) {
      const response = await call('POST', '/auth/sso/authorize', {
        token: central,
        json: { ...body, ...change },
      });
      expect(response.status).toBe(400);
    }
    expect(await prisma.ssoAuthorizationCode.count({ where: { session: { userId: user.id } } })).toBe(0);
  });

  it('accepts a code once, and a replay ends what the first use obtained', async () => {
    const { central } = await signedIn();
    const { request, tokens } = await join(central, EXPENSE);
    expect(tokens.status).toBe(200);

    const replay = await call('POST', '/auth/sso/token', { json: request });
    expect(replay.status).toBe(400);
    expect(replay.body).toMatchObject({ error: 'invalid_grant' });
    const refresh = await call('POST', '/auth/refresh', {
      json: { refreshToken: tokens.body!.refresh_token },
    });
    expect(refresh.status).toBe(401);
  });

  it('rejects a code presented with the wrong verifier or by another application', async () => {
    const { central } = await signedIn();
    for (const change of [
      { code_verifier: 'w'.repeat(64) },
      { client_id: MAIN, redirect_uri: callback(MAIN) },
    ]) {
      const { request } = await (async () => {
        const verifier = randomBytes(48).toString('base64url');
        const authorized = await call('POST', '/auth/sso/authorize', {
          token: central,
          json: {
            clientId: EXPENSE,
            redirectUri: callback(EXPENSE),
            codeChallenge: createHash('sha256').update(verifier).digest('base64url'),
            codeChallengeMethod: 'S256',
          },
        });
        return {
          request: {
            grant_type: 'authorization_code',
            code: String(authorized.body?.code),
            code_verifier: verifier,
            client_id: EXPENSE,
            redirect_uri: callback(EXPENSE),
          },
        };
      })();
      const response = await call('POST', '/auth/sso/token', { json: { ...request, ...change } });
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: 'invalid_grant' });
    }
  });

  it('signs every application out, at once, when one of them signs out', async () => {
    const { central, session } = await signedIn();
    const expense = (await join(central, EXPENSE)).tokens.body!;
    const main = (await join(central, MAIN)).tokens.body!;
    expect((await call('GET', '/auth/me', { token: main.access_token })).status).toBe(200);

    await call('POST', '/auth/logout', { json: { refreshToken: expense.refresh_token } });

    // Unexpired access tokens stop working immediately, on every application and the central host.
    for (const token of [expense.access_token, main.access_token, central]) {
      expect((await call('GET', '/auth/me', { token })).status).toBe(401);
    }
    expect(
      (await call('POST', '/auth/refresh', { json: { refreshToken: main.refresh_token } })).status,
    ).toBe(401);
    expect((await join(central, EXPENSE)).authorized.status).toBe(401);
    const ended = await prisma.authSession.findUniqueOrThrow({ where: { id: session.id } });
    expect(ended.revokedAt).not.toBeNull();
  });

  it('revokes one device, or every device, without touching another account', async () => {
    const first = await signedIn();
    const second = await prisma.authSession.create({
      data: { userId: first.user.id, provider: 'TELEGRAM', expiresAt: new Date(Date.now() + 60_000) },
    });
    const phone = await sign(first.user.id, second.id);
    const stranger = await signedIn();

    // Another account cannot end someone else's session.
    expect(
      (await call('DELETE', `/auth/sessions/${second.id}`, { token: stranger.central })).status,
    ).toBe(404);
    expect((await call('GET', '/auth/me', { token: phone })).status).toBe(200);

    const one = await call('DELETE', `/auth/sessions/${second.id}`, { token: first.central });
    expect(one.body).toEqual({ revoked: 1, current: false });
    expect((await call('GET', '/auth/me', { token: phone })).status).toBe(401);
    expect((await call('GET', '/auth/me', { token: first.central })).status).toBe(200);

    // A browser that signed in before sessions existed is signed out too.
    await prisma.refreshToken.create({
      data: { tokenHash: `legacy-${first.user.id}`, userId: first.user.id, expiresAt: new Date(Date.now() + 60_000) },
    });
    const all = await call('POST', '/auth/logout-all', { token: first.central, json: {} });
    expect(all.body).toEqual({ revoked: 1, current: true });
    expect((await call('GET', '/auth/me', { token: first.central })).status).toBe(401);
    expect(await prisma.refreshToken.count({ where: { userId: first.user.id } })).toBe(0);
    expect((await call('GET', '/auth/me', { token: stranger.central })).status).toBe(200);
  });

  it('keeps sessions created before the update working', async () => {
    const user = await prisma.user.create({ data: { name: 'Legacy' } });
    const refreshToken = randomBytes(48).toString('base64url');
    await prisma.refreshToken.create({
      data: {
        tokenHash: createHash('sha256').update(refreshToken).digest('hex'),
        userId: user.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    expect((await call('GET', '/auth/me', { token: await sign(user.id) })).status).toBe(200);
    const refreshed = await call('POST', '/auth/refresh', { json: { refreshToken } });
    expect(refreshed.status).toBe(201);
    expect((await call('GET', '/auth/me', { token: refreshed.body!.accessToken })).status).toBe(200);
  });
});
