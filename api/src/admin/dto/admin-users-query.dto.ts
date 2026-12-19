import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AdminUsersQueryDto {
  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  search = '';

  @IsOptional()
  @IsIn(['all', 'enabled', 'disabled'])
  status: 'all' | 'enabled' | 'disabled' = 'all';

  @IsOptional()
  @IsIn(['all', 'ADMIN', 'USER'])
  role: 'all' | 'ADMIN' | 'USER' = 'all';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;
}
