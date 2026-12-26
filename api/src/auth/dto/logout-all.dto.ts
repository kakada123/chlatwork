import { IsBoolean, IsOptional } from 'class-validator';

export class LogoutAllDto {
  /** Keeps the browser that made the request signed in ("sign out of all other devices"). */
  @IsOptional()
  @IsBoolean()
  keepCurrent?: boolean;
}
