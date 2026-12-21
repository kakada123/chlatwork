import {
  Injectable,
  BadRequestException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TelegramBotClient } from '../telegram-bot/telegram-bot.client';
import type { TelegramUser } from '../telegram-bot/telegram-bot.types';

@Injectable()
export class CreatorTelegramClient extends TelegramBotClient {
  protected override readonly tokenConfigKey = 'CREATOR_TELEGRAM_BOT_TOKEN';
  private identityRequest?: Promise<TelegramUser>;

  constructor(config: ConfigService) {
    super(config);
  }

  async channel(chat: string) {
    return (await this.call('getChat', { chat_id: chat })) as {
      id: number;
      type: string;
    };
  }

  async publishNews(chat: number, text: string, photos: Buffer[]) {
    const form = new FormData();
    form.set('chat_id', String(chat));
    const method =
      photos.length === 0
        ? 'sendMessage'
        : photos.length === 1
          ? 'sendPhoto'
          : 'sendMediaGroup';
    if (!photos.length) {
      form.set('text', text);
      form.set('link_preview_options', '{"is_disabled":true}');
    } else {
      const album = photos.map((photo, i) => {
        const field = photos.length === 1 ? 'photo' : 'image' + i;
        form.set(
          field,
          new Blob([new Uint8Array(photo)], { type: 'image/jpeg' }),
          field + '.jpg',
        );
        return {
          type: 'photo',
          media: 'attach://' + field,
          ...(i === 0 ? { caption: text } : {}),
        };
      });
      if (photos.length === 1) form.set('caption', text);
      else form.set('media', JSON.stringify(album));
    }
    // Do not log fetch exceptions or retry ambiguous deliveries. The URL contains the bot token.
    const token = this.config.getOrThrow<string>(this.tokenConfigKey);
    try {
      const response = await fetch(
        'https://api.telegram.org/bot' + token + '/' + method,
        {
          method: 'POST',
          body: form,
          redirect: 'error',
          signal: AbortSignal.timeout(45000),
        },
      );
      const data = await response.json();
      if (data.ok === false && data.error_code === 429)
        throw new HttpException(
          { retryAfter: Number(data.parameters?.retry_after) || 60 },
          429,
        );
      if (data.ok === false && data.error_code >= 400 && data.error_code < 500)
        throw new BadRequestException('Telegram rejected post');
      const ids = [data.result].flat().map((m) => m?.message_id);
      if (
        response.ok &&
        data.ok === true &&
        ids.length === Math.max(1, photos.length) &&
        ids.every((id) => Number.isSafeInteger(id) && id > 0)
      )
        return { receipt: ids.join(',') };
    } catch (e) {
      if (e instanceof HttpException) throw e;
    }
    throw new ServiceUnavailableException('Unknown Telegram delivery');
  }

  getIdentity() {
    // Resolve this bot through Telegram, rather than trusting a mentioned username.
    this.identityRequest ??= this.getMe().catch((error) => {
      this.identityRequest = undefined;
      throw error;
    });
    return this.identityRequest;
  }

  async sendStatus(
    chatId: number,
    text: string,
    replyToMessageId?: number,
    messageThreadId?: number,
  ): Promise<number | null> {
    try {
      const message =
        chatId < 0
          ? await this.sendMessage(
              chatId,
              text,
              undefined,
              undefined,
              replyToMessageId,
              { messageThreadId },
            )
          : await this.sendMessage(chatId, text);
      return message.message_id;
    } catch {
      // Optional feedback must never block a queued generation or cause a charge.
      return null;
    }
  }

  async updateStatus(chatId: number, messageId: number | null, text: string) {
    if (messageId === null) return;
    try {
      await this.editMessage(chatId, messageId, text);
    } catch {
      // The user may have deleted the status; do not send replacement spam.
    }
  }

  async clearStatus(
    chatId: number,
    messageId: number | null,
    fallback: string,
  ) {
    if (messageId === null) return;
    try {
      await this.deleteMessage(chatId, messageId);
    } catch {
      await this.updateStatus(chatId, messageId, fallback);
    }
  }

  sendCopyableMessage(
    chatId: number,
    text: string,
    replyToMessageId?: number,
    messageThreadId?: number,
  ) {
    // Explicit entities preserve Khmer, backticks and markup characters verbatim.
    const entities = [
      { type: 'pre', offset: 0, length: text.length, language: 'copy' },
    ] as const;
    return chatId < 0
      ? this.sendMessage(
          chatId,
          text,
          undefined,
          [...entities],
          replyToMessageId,
          { messageThreadId },
        )
      : this.sendMessage(chatId, text, undefined, [...entities]);
  }
}
