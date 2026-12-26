import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from '../auth.service';
import type { CurrentUser } from '../types';
import type { SsoAuthorizeDto } from './dto/sso-authorize.dto';
import type { SsoTokenDto } from './dto/sso-token.dto';
import { createIdTokenSigner, type IdTokenSigner } from './id-token';
import { findSsoClient, readSsoConfig, type SsoConfig } from './sso-clients';

// Long enough for one redirect and a server-to-server exchange, short enough to be useless if leaked.
const CODE_LIFETIME_MS = 60_000;
const ID_TOKEN_LIFETIME_SECONDS = 5 * 60;
const ACCESS_TOKEN_LIFETIME_SECONDS = 15 * 60;
const EXPIRED_CODE_RETENTION_MS = 24 * 60 * 60 * 1000;

const sha256 = (value: string) => createHash('sha256').update(value).digest();

/** OAuth 2.0 error response: the code is machine-readable, the description is for logs. */
function oauthError(error: string, description: string) {
  return new BadRequestException({ error, error_description: description });
}

/**
 * The OpenID Connect provider behind auth.chlatwork.com. The sign-in host proves who the browser is
 * with its own session and asks for a code; the application redeems that code, with its PKCE
 * verifier, for tokens tied to the same session.
 */
@Injectable()
export class SsoService {
  private readonly settings: SsoConfig | null;
  private readonly signer: IdTokenSigner | null;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {
    this.settings = readSsoConfig((key) => config.get(key));
    this.signer = this.settings
      ? createIdTokenSigner(config.getOrThrow<string>('SSO_SIGNING_PRIVATE_JWK'))
      : null;
  }

  private get config() {
    // Unconfigured deployments answer as if the feature did not exist.
    if (!this.settings || !this.signer) throw new NotFoundException();
    return { ...this.settings, signer: this.signer };
  }

  discovery() {
    const { issuer } = this.config;
    return {
      issuer,
      authorization_endpoint: `${issuer}/authorize`,
      token_endpoint: `${issuer}/token`,
      userinfo_endpoint: `${issuer}/userinfo`,
      jwks_uri: `${issuer}/.well-known/jwks.json`,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['ES256'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['openid', 'profile', 'email'],
      claims_supported: ['sub', 'iss', 'aud', 'exp', 'iat', 'auth_time', 'nonce', 'sid', 'name', 'email', 'picture'],
      authorization_response_iss_parameter_supported: true,
    };
  }

  jwks() {
    return { keys: [this.config.signer.publicJwk] };
  }

  /** Lets the sign-in host check a request before it shows a page or redirects anywhere. */
  client(clientId: string, redirectUri: string) {
    const client = findSsoClient(this.config, clientId, redirectUri);
    if (!client) throw oauthError('invalid_request', 'Unregistered client or redirect URI');
    return { clientId: client.clientId, redirectUri: client.redirectUri, issuer: this.config.issuer };
  }

  async authorize(user: CurrentUser, dto: SsoAuthorizeDto) {
    const client = findSsoClient(this.config, dto.clientId, dto.redirectUri);
    if (!client) throw oauthError('invalid_request', 'Unregistered client or redirect URI');
    // A token from before sessions existed cannot be shared: there would be nothing to revoke.
    if (!user.sessionId) throw new UnauthorizedException('Sign in again to continue');

    const code = randomBytes(32).toString('base64url');
    const now = Date.now();
    await this.prisma.$transaction([
      this.prisma.ssoAuthorizationCode.deleteMany({
        where: { expiresAt: { lt: new Date(now - EXPIRED_CODE_RETENTION_MS) } },
      }),
      this.prisma.ssoAuthorizationCode.create({
        data: {
          codeHash: sha256(code).toString('hex'),
          sessionId: user.sessionId,
          clientId: client.clientId,
          redirectUri: client.redirectUri,
          codeChallenge: dto.codeChallenge,
          nonce: dto.nonce ?? null,
          expiresAt: new Date(now + CODE_LIFETIME_MS),
        },
      }),
    ]);
    return { code, issuer: this.config.issuer };
  }

  async token(dto: SsoTokenDto) {
    const { issuer, signer } = this.config;
    if (dto.grant_type !== 'authorization_code') {
      throw oauthError('unsupported_grant_type', 'Only authorization_code is supported');
    }
    const codeHash = sha256(dto.code).toString('hex');
    const now = new Date();
    // Claiming the row in one statement makes the code single-use even under parallel requests.
    const claimed = await this.prisma.ssoAuthorizationCode.updateMany({
      where: { codeHash, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    const stored = await this.prisma.ssoAuthorizationCode.findUnique({
      where: { codeHash },
      include: { session: { include: { user: true } } },
    });
    if (!stored) throw oauthError('invalid_grant', 'Invalid authorization code');
    if (claimed.count !== 1) {
      // A second use means the code leaked. End what the first use obtained (RFC 6749 §4.1.2).
      if (stored.usedAt) {
        await this.prisma.refreshToken.deleteMany({
          where: { sessionId: stored.sessionId, clientId: stored.clientId },
        });
      }
      throw oauthError('invalid_grant', 'Invalid authorization code');
    }

    const challenge = Buffer.from(stored.codeChallenge, 'base64url');
    const presented = sha256(dto.code_verifier);
    if (
      stored.clientId !== dto.client_id ||
      stored.redirectUri !== dto.redirect_uri ||
      challenge.length !== presented.length ||
      !timingSafeEqual(challenge, presented)
    ) {
      throw oauthError('invalid_grant', 'Invalid authorization code');
    }
    const { session } = stored;
    if (session.revokedAt || session.expiresAt <= now || !session.user.isActive) {
      throw oauthError('invalid_grant', 'The sign-in session has ended');
    }

    const tokens = await this.auth.issueSessionTokens(session.user, session.id, stored.clientId);
    const issuedAt = Math.floor(now.getTime() / 1000);
    const idToken = signer.sign({
      iss: issuer,
      sub: session.user.id,
      aud: stored.clientId,
      iat: issuedAt,
      exp: issuedAt + ID_TOKEN_LIFETIME_SECONDS,
      auth_time: Math.floor(session.createdAt.getTime() / 1000),
      sid: session.id,
      ...(stored.nonce ? { nonce: stored.nonce } : {}),
      ...(session.user.name ? { name: session.user.name } : {}),
      ...(session.user.email ? { email: session.user.email, email_verified: true } : {}),
      ...(session.user.avatarUrl ? { picture: session.user.avatarUrl } : {}),
    });
    return {
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_LIFETIME_SECONDS,
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      id_token: idToken,
      user: tokens.user,
    };
  }

  async userinfo(userId: string) {
    void this.config;
    const user = await this.auth.me(userId);
    return {
      sub: user.id,
      ...(user.name ? { name: user.name } : {}),
      ...(user.email ? { email: user.email, email_verified: true } : {}),
      ...(user.avatarUrl ? { picture: user.avatarUrl } : {}),
    };
  }
}
