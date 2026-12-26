import 'reflect-metadata';
import { Module, ValidationPipe, type LoggerService } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../src/auth/auth.module';
import { ExpensesModule } from '../src/expenses/expenses.module';
import { acceptVaultPlaintextBody } from '../src/expenses/vault/plaintext-body';
import { FavoritesModule } from '../src/favorites/favorites.module';
import { FeatureAvailabilityModule } from '../src/feature-availability/feature-availability.module';
import { PrismaModule } from '../src/prisma/prisma.module';

/**
 * Only the modules Expense Tracker needs. Leaving out bots, schedulers, and AI means this test
 * server can never reach a real provider, whatever a developer has configured on their machine.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AuthModule,
    FeatureAvailabilityModule,
    FavoritesModule,
    ExpensesModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class ExpenseVaultTestModule {}

export function assertDisposableDatabase() {
  const url = new URL(process.env.DATABASE_URL ?? 'postgresql://missing');
  if (url.hostname !== '127.0.0.1' || url.pathname !== '/expense_vault_test')
    throw new Error('Expense vault tests only run against their disposable local database');
}

export async function createExpenseVaultTestApp(logger?: LoggerService) {
  assertDisposableDatabase();
  const app = await NestFactory.create(ExpenseVaultTestModule, {
    logger: logger ?? ['error', 'warn'],
  });
  acceptVaultPlaintextBody(app);
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  const jwt = app.get(JwtService, { strict: false });
  return {
    app,
    signAccessToken: (sub: string, expiresIn: '15m' | '7d' = '15m') =>
      jwt.signAsync({ sub, role: 'USER', type: 'access' }, { expiresIn }),
  };
}
