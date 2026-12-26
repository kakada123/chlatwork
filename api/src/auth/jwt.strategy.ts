import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import type { AccessTokenPayload, CurrentUser } from './types';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService, private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      issuer: 'chlatwork-auth',
      audience: 'chlatwork-web',
    });
  }

  async validate(payload: AccessTokenPayload): Promise<CurrentUser> {
    if (payload.type !== 'access' || !payload.sub) throw new UnauthorizedException();
    if (payload.sid) return this.validateSession(payload.sub, payload.sid);
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, isActive: true },
    });
    if (!user?.isActive) throw new UnauthorizedException('User is inactive');
    return { id: user.id, role: user.role };
  }

  /** Checked on every request, so signing out anywhere takes effect at once instead of after 15 minutes. */
  private async validateSession(userId: string, sessionId: string): Promise<CurrentUser> {
    const session = await this.prisma.authSession.findUnique({
      where: { id: sessionId },
      select: {
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: { select: { id: true, role: true, isActive: true } },
      },
    });
    if (
      !session ||
      session.userId !== userId ||
      session.revokedAt ||
      session.expiresAt <= new Date()
    ) {
      throw new UnauthorizedException('Session has ended');
    }
    if (!session.user.isActive) throw new UnauthorizedException('User is inactive');
    return { id: session.user.id, role: session.user.role, sessionId };
  }
}
