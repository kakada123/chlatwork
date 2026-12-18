import { Module } from '@nestjs/common';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';
import { ExpenseVaultController } from './vault/expense-vault.controller';
import { ExpenseVaultRateLimitGuard } from './vault/expense-vault-rate-limit.guard';
import { ExpenseVaultService } from './vault/expense-vault.service';

@Module({
  controllers: [ExpenseVaultController, ExpensesController],
  providers: [ExpensesService, ExpenseVaultService, ExpenseVaultRateLimitGuard],
})
export class ExpensesModule {}
