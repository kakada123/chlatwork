import { Body, Controller, Get, Header, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentAuthUser } from '../current-user.decorator';
import { JwtAuthGuard } from '../jwt-auth.guard';
import type { CurrentUser } from '../types';
import { SsoAuthorizeDto } from './dto/sso-authorize.dto';
import { SsoTokenDto } from './dto/sso-token.dto';
import { SsoService } from './sso.service';

@Controller('auth/sso')
export class SsoController {
  constructor(private readonly sso: SsoService) {}

  @Get('openid-configuration')
  discovery() {
    return this.sso.discovery();
  }

  @Get('jwks')
  jwks() {
    return this.sso.jwks();
  }

  @Get('client')
  client(@Query('client_id') clientId = '', @Query('redirect_uri') redirectUri = '') {
    return this.sso.client(String(clientId), String(redirectUri));
  }

  @Post('authorize')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  authorize(@CurrentAuthUser() user: CurrentUser, @Body() dto: SsoAuthorizeDto) {
    return this.sso.authorize(user, dto);
  }

  @Post('token')
  @HttpCode(200)
  // Token responses must never be stored by a cache (RFC 6749 §5.1).
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  token(@Body() dto: SsoTokenDto) {
    return this.sso.token(dto);
  }

  @Get('userinfo')
  @UseGuards(JwtAuthGuard)
  userinfo(@CurrentAuthUser() user: CurrentUser) {
    return this.sso.userinfo(user.id);
  }
}
