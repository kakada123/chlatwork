import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { IsString, Matches, MaxLength } from 'class-validator';
import { CurrentAuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { CurrentUser } from '../auth/types';
import {
  BotAccessService,
  botAccessAllowed,
} from '../bot-admin/bot-access.service';
import { CreatorTelegramClient } from './creator-telegram.client';

class Target {
  @Matches(/^(@[a-zA-Z0-9_]{5,32}|-100\d{6,16})$/) chat!: string;
}
class Publication extends Target {
  @IsString() @Matches(/\S/) @MaxLength(4096) text!: string;
}
type Upload = { buffer: Buffer; mimetype: string };
@Controller('creator-ai/telegram')
@UseGuards(JwtAuthGuard)
@Throttle({ default: { limit: 12, ttl: 60000 } })
export class CreatorChannelController {
  constructor(
    private readonly bot: CreatorTelegramClient,
    private readonly access: BotAccessService,
  ) {}
  private async authorize(user: CurrentUser, chat: string) {
    const identity = await this.access.identity('CREATOR', user.id);
    if (
      !identity ||
      !botAccessAllowed(identity) ||
      !Number.isSafeInteger(Number(identity.telegramId)) ||
      Number(identity.telegramId) <= 0
    )
      throw new ForbiddenException(
        'Approved Creator Telegram account required',
      );
    // Resolve a public username only once. Check permissions and send against the same numeric channel.
    const channel = await this.bot.channel(chat);
    if (
      channel.type !== 'channel' ||
      !Number.isSafeInteger(channel.id) ||
      channel.id >= 0
    )
      throw new BadRequestException('Telegram channel required');
    const bot = await this.bot.getIdentity();
    for (const id of [bot.id, Number(identity.telegramId)]) {
      const member = await this.bot.getChatMember(channel.id, id);
      if (
        member?.user?.id !== id ||
        !(
          member.status === 'creator' ||
          (member.status === 'administrator' &&
            member.can_post_messages === true)
        )
      )
        throw new ForbiddenException('Channel posting permission required');
    }
    return channel.id;
  }
  @Post('check')
  async check(@CurrentAuthUser() user: CurrentUser, @Body() input: Target) {
    return { channelId: String(await this.authorize(user, input.chat)) };
  }
  @Post('publish')
  @UseInterceptors(
    FilesInterceptor('photos', 5, {
      limits: { files: 5, fileSize: 1500000, fields: 2, fieldSize: 18000 },
    }),
  )
  async publish(
    @CurrentAuthUser() user: CurrentUser,
    @Body() input: Publication,
    @UploadedFiles() files: Upload[] = [],
  ) {
    if (
      input.text.length > (files.length ? 1024 : 4096) ||
      files.some(
        (f) =>
          f.mimetype !== 'image/jpeg' ||
          f.buffer.subarray(0, 3).toString('hex') !== 'ffd8ff' ||
          f.buffer.subarray(-2).toString('hex') !== 'ffd9',
      )
    )
      throw new BadRequestException('Invalid news media or caption');
    const chat = await this.authorize(user, input.chat);
    return this.bot.publishNews(
      chat,
      input.text,
      files.map((f) => f.buffer),
    );
  }
}
