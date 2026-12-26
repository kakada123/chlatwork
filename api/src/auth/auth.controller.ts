import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { CurrentAuthUser } from './current-user.decorator';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { GoogleLinkCodeDto } from './dto/google-link-code.dto';
import { LogoutAllDto } from './dto/logout-all.dto';
import { LogoutDto } from './dto/logout.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { TelegramAuthDto } from './dto/telegram-auth.dto';
import { TelegramCodeAuthDto } from './dto/telegram-code-auth.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { CurrentUser } from './types';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('google')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  google(@Body() dto: GoogleAuthDto, @Headers('user-agent') userAgent?: string) {
    return this.auth.google(dto.token, userAgent);
  }

  @Post('telegram')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  telegram(@Body() dto: TelegramAuthDto, @Headers('user-agent') userAgent?: string) {
    return this.auth.telegramMiniApp(dto.initData, userAgent);
  }

  @Post('google/link-ticket')
  @UseGuards(JwtAuthGuard)
  googleLinkTicket(@CurrentAuthUser() user: CurrentUser) {
    return this.auth.createGoogleLinkTicket(user.id);
  }

  @Post('google/link-code')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  googleLinkCode(@Body() dto: GoogleLinkCodeDto) {
    return this.auth.googleLinkCode(dto);
  }

  @Post('telegram/code')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  telegramCode(@Body() dto: TelegramCodeAuthDto, @Headers('user-agent') userAgent?: string) {
    return this.auth.telegramCode(dto, userAgent);
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  logout(@Body() dto: LogoutDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  sessions(@CurrentAuthUser() user: CurrentUser) {
    return this.auth.sessions(user);
  }

  @Delete('sessions/:id')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  revokeSession(
    @CurrentAuthUser() user: CurrentUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.auth.revokeSession(user, id);
  }

  @Post('logout-all')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  logoutAll(@CurrentAuthUser() user: CurrentUser, @Body() dto: LogoutAllDto) {
    return this.auth.revokeAllSessions(user, dto.keepCurrent === true);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentAuthUser() user: CurrentUser) {
    return this.auth.me(user.id);
  }

  @Delete('phone')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  removePhone(@CurrentAuthUser() user: CurrentUser) {
    return this.auth.removePhone(user.id);
  }
}
