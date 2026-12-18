import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class UpdateQuickExpenseSettingsDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsIn(['USD', 'KHR'])
  currency?: 'USD' | 'KHR';
}
