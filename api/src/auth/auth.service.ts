import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthProvider, type Prisma, type User } from '@prisma/client';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { PrismaService } from '../prisma/prisma.service';
import type { TelegramCodeAuthDto } from './dto/telegram-code-auth.dto';
import type { GoogleLinkCodeDto } from './dto/google-link-code.dto';
import type { AccessTokenPayload, CurrentUser, GoogleLinkTicketPayload } from './types';
import { TelegramMiniAppDataError, verifyTelegramMiniAppDataWithTokens } from './telegram-mini-app';
import { getTelegramOidcIdentity } from './telegram-identity';
import { frontendOrigins, isAllowedCallback } from './frontend-origins';
import { deviceLabel } from './device-label';

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const TELEGRAM_JWKS = createRemoteJWKSet(new URL('https://oauth.telegram.org/.well-known/jwks.json'));
const REFRESH_TOKEN_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
// A session lives as long as its newest refresh token could, and slides forward on every refresh.
const SESSION_LIFETIME_MS = REFRESH_TOKEN_LIFETIME_MS;
const REFRESH_TOKEN_ROTATION_GRACE_MS = 10_000;
const GOOGLE_LINK_TICKET_AUDIENCE = 'chlatwork-google-link';

interface ProviderProfile {
  provider: AuthProvider;
  providerUserId: string;
  legacyProviderUserId?: string | null;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  phone?: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async google(token: string, userAgent?: string) {
    return this.authenticateProvider(await this.verifyGoogleToken(token), userAgent);
  }

  async telegramMiniApp(initData: string, userAgent?: string) {
    const profile = this.verifyTelegramInitData(initData);
    return this.authenticateProvider(profile, userAgent);
  }

  async createGoogleLinkTicket(userId: string) {
    const payload: GoogleLinkTicketPayload = { sub: userId, type: 'google-link' };
    const ticket = await this.jwt.signAsync(payload, {
      expiresIn: '5m',
      audience: GOOGLE_LINK_TICKET_AUDIENCE,
    });
    return { ticket };
  }

  async googleLinkCode(dto: GoogleLinkCodeDto) {
    if (!isAllowedCallback(dto.redirectUri, '/api/auth/google/callback', this.allowedFrontendOrigins())) {
      throw new UnauthorizedException('Invalid Google redirect URI');
    }

    let ticket: GoogleLinkTicketPayload;
    try {
      ticket = await this.jwt.verifyAsync<GoogleLinkTicketPayload>(dto.ticket, {
        issuer: 'chlatwork-auth',
        audience: GOOGLE_LINK_TICKET_AUDIENCE,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired Google link request');
    }
    if (ticket.type !== 'google-link' || !ticket.sub) {
      throw new UnauthorizedException('Invalid Google link request');
    }

    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
        client_secret: this.config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
        code: dto.code,
        code_verifier: dto.codeVerifier,
        grant_type: 'authorization_code',
        redirect_uri: dto.redirectUri,
      }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (!response?.ok) throw new UnauthorizedException('Invalid Google authorization code');

    const tokens = (await response.json()) as { id_token?: string };
    if (!tokens.id_token) throw new UnauthorizedException('Google did not return an ID token');
    const profile = await this.verifyGoogleToken(tokens.id_token);
    return { user: await this.linkProvider(ticket.sub, profile) };
  }

  // The website server forwards the browser's User-Agent header, only to name the device.
  async telegramCode(dto: TelegramCodeAuthDto, userAgent?: string) {
    if (!isAllowedCallback(dto.redirectUri, '/api/auth/telegram/callback', this.allowedFrontendOrigins())) {
      throw new UnauthorizedException('Invalid Telegram redirect URI');
    }

    const clientId = this.config.getOrThrow<string>('TELEGRAM_CLIENT_ID');
    const clientSecret = this.config.getOrThrow<string>('TELEGRAM_CLIENT_SECRET');
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: dto.code,
      redirect_uri: dto.redirectUri,
      code_verifier: dto.codeVerifier,
    });
    const response = await fetch('https://oauth.telegram.org/token', {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body,
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (!response?.ok) throw new UnauthorizedException('Invalid Telegram authorization code');

    const tokens = (await response.json()) as { id_token?: string };
    if (!tokens.id_token) throw new UnauthorizedException('Telegram did not return an ID token');
    return this.authenticateTelegramToken(tokens.id_token, userAgent);
  }

  private allowedFrontendOrigins() {
    return frontendOrigins(
      this.config.getOrThrow<string>('FRONTEND_ORIGIN'),
      this.config.get<string>('FRONTEND_ADDITIONAL_ORIGINS', ''),
    );
  }

  async refresh(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);
    const now = new Date();
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true, session: true },
    });
    const rotationGraceStartedAt = new Date(now.getTime() - REFRESH_TOKEN_ROTATION_GRACE_MS);
    if (
      !stored
      || stored.expiresAt <= now
      || !stored.user.isActive
      || (stored.revokedAt && stored.revokedAt < rotationGraceStartedAt)
      || (stored.session && (stored.session.revokedAt || stored.session.expiresAt <= now))
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (!stored.revokedAt) {
      // A short overlap lets parallel browser requests finish the same rotation without ending the session.
      await this.prisma.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    if (stored.sessionId) {
      await this.prisma.authSession.updateMany({
        where: { id: stored.sessionId, revokedAt: null },
        data: { lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS) },
      });
    }
    return this.issueTokens(stored.user, stored.sessionId ?? null, stored.clientId ?? null);
  }

  async logout(refreshToken?: string) {
    if (refreshToken) {
      const tokenHash = this.hashToken(refreshToken);
      const stored = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
        select: { sessionId: true },
      });
      // Signing out of one application ends the whole sign-in, so every other application sharing it
      // stops working too. Tokens from before sessions existed can only end themselves.
      if (stored?.sessionId) await this.endSessions({ id: stored.sessionId });
      // Deletion distinguishes an explicit logout from rotation, which has a brief concurrency grace period.
      await this.prisma.refreshToken.deleteMany({ where: { tokenHash } });
    }
    return { message: 'Logged out successfully' };
  }

  /** Active sign-ins for the device list, newest activity first. */
  async sessions(user: CurrentUser) {
    const rows = await this.prisma.authSession.findMany({
      where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: 'desc' },
      select: { id: true, provider: true, deviceLabel: true, createdAt: true, lastSeenAt: true },
    });
    return {
      sessions: rows.map((row) => ({ ...row, current: row.id === user.sessionId })),
    };
  }

  async revokeSession(user: CurrentUser, sessionId: string) {
    const ended = await this.endSessions({ id: sessionId, userId: user.id });
    if (!ended) throw new NotFoundException('Session not found');
    return { revoked: ended, current: sessionId === user.sessionId };
  }

  /**
   * Signs the account out everywhere. Refresh tokens from before sessions existed are removed as
   * well, otherwise an old browser would stay signed in after "sign out of all devices".
   */
  async revokeAllSessions(user: CurrentUser, keepCurrent = false) {
    const keep = keepCurrent && user.sessionId ? user.sessionId : null;
    const revoked = await this.endSessions({
      userId: user.id,
      ...(keep ? { id: { not: keep } } : {}),
    });
    await this.prisma.refreshToken.deleteMany({ where: { userId: user.id, sessionId: null } });
    return { revoked, current: !keep };
  }

  /** Issues tokens for an application joining an existing sign-in through single sign-on. */
  issueSessionTokens(user: User, sessionId: string, clientId: string) {
    return this.issueTokens(user, sessionId, clientId);
  }

  private async endSessions(where: Prisma.AuthSessionWhereInput) {
    const sessions = await this.prisma.authSession.findMany({
      where: { ...where, revokedAt: null },
      select: { id: true },
    });
    const ids = sessions.map((session) => session.id);
    if (!ids.length) return 0;
    await this.prisma.$transaction([
      this.prisma.authSession.updateMany({
        where: { id: { in: ids } },
        data: { revokedAt: new Date() },
      }),
      // The row stays for the audit trail; its tokens and unused codes cannot be used again.
      this.prisma.refreshToken.deleteMany({ where: { sessionId: { in: ids } } }),
      this.prisma.ssoAuthorizationCode.deleteMany({ where: { sessionId: { in: ids } } }),
    ]);
    return ids.length;
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.isActive) throw new UnauthorizedException();
    return this.safeUserWithProviders(user);
  }

  async removePhone(userId: string) {
    const updated = await this.prisma.user.updateMany({
      where: { id: userId, isActive: true },
      data: { phone: null },
    });
    if (updated.count !== 1) throw new UnauthorizedException();
    return { phone: null };
  }

  private verifyTelegramInitData(initData: string): ProviderProfile {
    try {
      const profile = verifyTelegramMiniAppDataWithTokens(
        initData,
        [
          this.config.getOrThrow<string>('TELEGRAM_BOT_TOKEN'),
          this.config.get<string>('CREATOR_TELEGRAM_BOT_TOKEN') ?? '',
        ],
      );
      return { provider: AuthProvider.TELEGRAM, email: null, ...profile };
    } catch (error) {
      if (error instanceof TelegramMiniAppDataError && error.code === 'expired') {
        throw new UnauthorizedException('Telegram Mini App session expired. Close and reopen the app from Telegram.');
      }
      if (error instanceof TelegramMiniAppDataError && error.code === 'invalid_signature') {
        throw new UnauthorizedException('Telegram Mini App verification failed. Reopen it from the ChlatWork bot.');
      }
      throw new UnauthorizedException('Telegram Mini App did not provide valid user data.');
    }
  }

  private async authenticateTelegramToken(idToken: string, userAgent?: string) {
    try {
      const { payload } = await jwtVerify(idToken, TELEGRAM_JWKS, {
        issuer: 'https://oauth.telegram.org',
        audience: this.config.getOrThrow<string>('TELEGRAM_CLIENT_ID'),
      });
      if (!payload.sub) throw new UnauthorizedException('Invalid Telegram login token');
      const identity = getTelegramOidcIdentity(payload);
      return await this.authenticateProvider({
        provider: AuthProvider.TELEGRAM,
        ...identity,
        email: payload.email_verified === true ? this.stringClaim(payload, 'email') : null,
        // A phone claim is account data only after Telegram records explicit consent and verification.
        phone: payload.phone_number_verified === true ? this.telegramPhoneClaim(payload) : null,
        name: this.stringClaim(payload, 'name') ?? this.stringClaim(payload, 'preferred_username'),
        avatarUrl: this.stringClaim(payload, 'picture'),
      }, userAgent);
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid Telegram login token');
    }
  }

  private async verifyGoogleToken(token: string): Promise<ProviderProfile> {
    try {
      const { payload } = await jwtVerify(token, GOOGLE_JWKS, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: this.config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      });
      if (!payload.sub || payload.email_verified !== true) {
        throw new UnauthorizedException('Google account email is not verified');
      }
      return {
        provider: AuthProvider.GOOGLE,
        providerUserId: payload.sub,
        email: this.stringClaim(payload, 'email'),
        name: this.stringClaim(payload, 'name'),
        avatarUrl: this.stringClaim(payload, 'picture'),
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid Google login token');
    }
  }

  private async linkProvider(userId: string, profile: ProviderProfile) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.isActive) throw new UnauthorizedException('User is inactive');
    const existingAccount = await this.prisma.socialAccount.findUnique({
      where: { provider_providerUserId: { provider: profile.provider, providerUserId: profile.providerUserId } },
    });
    if (existingAccount && existingAccount.userId !== userId) {
      throw new ConflictException('This Google account is already linked to another user');
    }
    const emailOwner = profile.email
      ? await this.prisma.user.findUnique({ where: { email: profile.email } })
      : null;
    if (emailOwner && emailOwner.id !== userId) {
      throw new ConflictException('This Google email belongs to another ChlatWork account');
    }

    await this.prisma.$transaction(async (tx) => {
      if (!existingAccount) {
        await tx.socialAccount.create({
          data: {
            provider: profile.provider,
            providerUserId: profile.providerUserId,
            providerEmail: profile.email,
            userId,
          },
        });
      }
      await tx.user.update({
        where: { id: userId },
        data: {
          email: user.email ?? profile.email,
          name: user.name ?? profile.name,
          avatarUrl: user.avatarUrl ?? profile.avatarUrl,
        },
      });
    });
    const updated = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return this.safeUserWithProviders(updated);
  }

  private async authenticateProvider(profile: ProviderProfile, userAgent?: string) {
    const providerUserIds = [...new Set([profile.providerUserId, profile.legacyProviderUserId].filter((value): value is string => Boolean(value)))];
    const accounts = await this.prisma.socialAccount.findMany({
      where: {
        provider: profile.provider,
        providerUserId: { in: providerUserIds },
      },
      include: { user: true },
    });
    let account = accounts.find((candidate) => candidate.providerUserId === profile.providerUserId) ?? accounts[0];
    if (new Set(accounts.map((candidate) => candidate.userId)).size > 1) {
      throw new ConflictException('This Telegram identity is connected to multiple ChlatWork accounts');
    }
    if (account && account.providerUserId !== profile.providerUserId) {
      try {
        account = await this.prisma.socialAccount.update({
          where: { id: account.id },
          data: { providerUserId: profile.providerUserId },
          include: { user: true },
        });
      } catch (error) {
        // A concurrent login may have completed the same legacy-ID migration first.
        const migrated = await this.prisma.socialAccount.findUnique({
          where: {
            provider_providerUserId: {
              provider: profile.provider,
              providerUserId: profile.providerUserId,
            },
          },
          include: { user: true },
        });
        if (!migrated || migrated.userId !== account.userId) throw error;
        account = migrated;
      }
    }
    let user = account?.user;

    if (!user) {
      user = await this.prisma.$transaction(async (tx) => {
        // Provider-verified email is the only safe automatic cross-provider linking key.
        const existing = profile.email ? await tx.user.findUnique({ where: { email: profile.email } }) : null;
        const owner = existing ?? await tx.user.create({
          data: {
            email: profile.email,
            phone: profile.phone ?? null,
            name: profile.name,
            avatarUrl: profile.avatarUrl,
          },
        });
        await tx.socialAccount.create({
          data: {
            provider: profile.provider,
            providerUserId: profile.providerUserId,
            providerEmail: profile.email,
            userId: owner.id,
          },
        });
        return owner;
      });
    }

    if (!user.isActive) throw new UnauthorizedException('User is inactive');
    if (profile.phone && user.phone !== profile.phone) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { phone: profile.phone },
      });
    }
    // Every provider sign-in starts its own session, so each browser appears once in the device list.
    const session = await this.prisma.authSession.create({
      data: {
        userId: user.id,
        provider: profile.provider,
        deviceLabel: deviceLabel(userAgent),
        expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
      },
      select: { id: true },
    });
    return this.issueTokens(user, session.id, null);
  }

  private async issueTokens(user: User, sessionId: string | null, clientId: string | null) {
    const payload: AccessTokenPayload = {
      sub: user.id,
      role: user.role,
      type: 'access',
      ...(sessionId ? { sid: sessionId } : {}),
    };
    const accessToken = await this.jwt.signAsync(payload);
    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        tokenHash: this.hashToken(refreshToken),
        userId: user.id,
        sessionId,
        clientId,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_LIFETIME_MS),
      },
    });
    return { user: await this.safeUserWithProviders(user), accessToken, refreshToken };
  }

  async safeUserWithProviders(user: User) {
    const accounts = await this.prisma.socialAccount.findMany({
      where: { userId: user.id },
      select: { provider: true },
    });
    return { ...this.safeUser(user), providers: accounts.map((account) => account.provider) };
  }

  private safeUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      avatarUrl: user.avatarUrl,
      role: user.role,
    };
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private stringClaim(payload: JWTPayload, key: string) {
    const value = payload[key];
    return typeof value === 'string' && value.length <= 2048 ? value : null;
  }

  private telegramPhoneClaim(payload: JWTPayload) {
    const value = this.stringClaim(payload, 'phone_number');
    if (!value || !/^\+?[1-9]\d{4,14}$/.test(value)) return null;
    return value.startsWith('+') ? value : `+${value}`;
  }
}
