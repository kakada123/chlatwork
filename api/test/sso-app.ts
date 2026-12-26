import 'reflect-metadata';
import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../src/auth/auth.module';
import { PrismaModule } from '../src/prisma/prisma.module';

/** Sign-in only. No bot, scheduler or AI module, so this server cannot reach a real provider. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1000 }]),
    PrismaModule,
    AuthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class SsoTestModule {}

export async function createSsoTestApp() {
  const url = new URL(process.env.DATABASE_URL ?? 'postgresql://missing');
  if (url.hostname !== '127.0.0.1' || url.pathname !== '/sso_test')
    throw new Error('Single sign-on tests only run against their disposable local database');
  const app = await NestFactory.create(SsoTestModule, { logger: ['error', 'warn'] });
  // Same pipe as main.ts, so request validation behaves exactly as it does in production.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  const jwt = app.get(JwtService, { strict: false });
  return {
    app,
    signAccessToken: (sub: string, sid?: string) =>
      jwt.signAsync({ sub, role: 'USER', type: 'access', ...(sid ? { sid } : {}) }),
  };
}
