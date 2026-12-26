import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentAuthUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import type { CurrentUser } from '../../auth/types';
import {
  CommitVaultMigrationDto,
  CreateVaultDto,
  EraseVaultDto,
  ReplaceVaultKeysDto,
  RestorePlaintextDto,
  RetireVaultKeyDto,
  SaveVaultRecordsDto,
} from './dto/expense-vault.dto';
import {
  ExpenseVaultRateLimitGuard,
  VaultKeyChange,
} from './expense-vault-rate-limit.guard';
import { ExpenseVaultService } from './expense-vault.service';

// The global throttle counts the shared Nuxt proxy IP; the per-account guard replaces it here.
@SkipThrottle()
@Controller('expenses/vault')
@UseGuards(JwtAuthGuard, ExpenseVaultRateLimitGuard)
export class ExpenseVaultController {
  constructor(private readonly vaults: ExpenseVaultService) {}

  @Get()
  getVault(@CurrentAuthUser() user: CurrentUser) {
    return this.vaults.getVault(user.id);
  }

  @Post()
  @VaultKeyChange()
  createVault(@CurrentAuthUser() user: CurrentUser, @Body() dto: CreateVaultDto) {
    return this.vaults.createVault(user.id, dto);
  }

  @Put('keys')
  @VaultKeyChange()
  replaceKeys(
    @CurrentAuthUser() user: CurrentUser,
    @Body() dto: ReplaceVaultKeysDto,
  ) {
    return this.vaults.replaceKeys(user.id, dto);
  }

  @Post('keys/retire')
  @HttpCode(200)
  @VaultKeyChange()
  retireKeys(
    @CurrentAuthUser() user: CurrentUser,
    @Body() dto: RetireVaultKeyDto,
  ) {
    return this.vaults.retireOldKeys(user.id, dto);
  }

  @Get('records')
  getRecords(
    @CurrentAuthUser() user: CurrentUser,
    @Query('since') since?: string,
  ) {
    return this.vaults.getRecords(user.id, since);
  }

  @Post('records')
  @HttpCode(200)
  saveRecords(
    @CurrentAuthUser() user: CurrentUser,
    @Body() dto: SaveVaultRecordsDto,
  ) {
    return this.vaults.saveRecords(user.id, dto);
  }

  @Get('legacy')
  getLegacy(
    @CurrentAuthUser() user: CurrentUser,
    @Query('after') after?: string,
  ) {
    return this.vaults.getLegacy(user.id, after);
  }

  @Post('commit')
  @HttpCode(200)
  commit(
    @CurrentAuthUser() user: CurrentUser,
    @Body() dto: CommitVaultMigrationDto,
  ) {
    return this.vaults.commitMigration(user.id, dto);
  }

  @Post('plaintext')
  @HttpCode(200)
  @VaultKeyChange()
  restorePlaintext(
    @CurrentAuthUser() user: CurrentUser,
    @Body() dto: RestorePlaintextDto,
  ) {
    return this.vaults.restorePlaintext(user.id, dto);
  }

  @Delete()
  erase(@CurrentAuthUser() user: CurrentUser, @Body() dto: EraseVaultDto) {
    return this.vaults.erase(user.id, dto);
  }
}
