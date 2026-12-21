import { ConfigService } from '@nestjs/config';
import type { CurrentUser } from '../auth/types';
import type { BotAccessService } from '../bot-admin/bot-access.service';
import { CreatorChannelController } from './creator-channel.controller';
import { CreatorTelegramClient } from './creator-telegram.client';

const user = { id: 'fixture' } as CurrentUser;
const input = { chat: '@tamtornkh', text: 'ព័ត៌មានសម្រាប់សាកល្បង។' };
const photo = {
  mimetype: 'image/jpeg',
  buffer: Buffer.from('ffd8ffffd9', 'hex'),
};
function setup() {
  const bot = {
    channel: jest.fn(async () => ({ type: 'channel', id: -10012345678 })),
    getIdentity: jest.fn(async () => ({ id: 42 })),
    getChatMember: jest.fn(async (_chat: number, id: number) => ({
      user: { id },
      status: 'administrator',
      can_post_messages: true,
    })),
    publishNews: jest.fn(async () => ({ receipt: '45' })),
  };
  const access = {
    identity: jest.fn(async () => ({
      telegramId: '33',
      enabled: true,
      isActive: true,
      status: 'APPROVED',
    })),
  };
  const controller = new CreatorChannelController(
    bot as unknown as CreatorTelegramClient,
    access as unknown as BotAccessService,
  );
  return { controller, bot, access };
}
test('connection checks both accounts without posting and rechecks on publish', async () => {
  const { controller, bot } = setup();
  expect(await controller.check(user, input)).toEqual({
    channelId: '-10012345678',
  });
  expect(bot.publishNews).not.toHaveBeenCalled();
  expect(bot.getChatMember).toHaveBeenCalledWith(-10012345678, 33);
  expect(bot.getChatMember).toHaveBeenCalledWith(-10012345678, 42);
  await controller.publish(user, input, [photo]);
  expect(bot.getChatMember).toHaveBeenCalledTimes(4);
  expect(bot.publishNews).toHaveBeenCalledWith(-10012345678, input.text, [
    photo.buffer,
  ]);
});
test.each([33, 42])('rejects missing post permission for %i', async (id) => {
  const { controller, bot } = setup();
  bot.getChatMember.mockImplementation(async (_, n) => ({
    user: { id: n },
    status: 'administrator',
    can_post_messages: n !== id,
  }));
  await expect(controller.publish(user, input, [photo])).rejects.toMatchObject({
    status: 403,
  });
  expect(bot.publishNews).not.toHaveBeenCalled();
});
test('denies revoked account, non-channel target and oversized caption', async () => {
  const { controller, access, bot } = setup();
  access.identity.mockResolvedValueOnce({
    telegramId: '33',
    enabled: false,
    isActive: true,
    status: 'APPROVED',
  });
  await expect(controller.publish(user, input, [photo])).rejects.toMatchObject({
    status: 403,
  });
  bot.channel.mockResolvedValueOnce({ type: 'group', id: -123 });
  await expect(controller.publish(user, input, [photo])).rejects.toMatchObject({
    status: 400,
  });
  await expect(
    controller.publish(user, { ...input, text: 'ក'.repeat(1025) }, [photo]),
  ).rejects.toMatchObject({ status: 400 });
  expect(bot.publishNews).not.toHaveBeenCalled();
});
test('one sendPhoto request carries both JPEG and plain Khmer caption', async () => {
  const mock = jest
    .spyOn(global, 'fetch')
    .mockImplementation(async (url, init) => {
      if (!String(url).endsWith('/sendPhoto')) throw Error('Unexpected method');
      const form = init?.body as FormData;
      expect(form.get('caption')).toBe(input.text);
      expect(form.get('photo')).toBeTruthy();
      expect(form.get('chat_id')).toBe('-10012345678');
      return Response.json({ ok: true, result: { message_id: 45 } });
    });
  try {
    const bot = new CreatorTelegramClient(
      new ConfigService({ CREATOR_TELEGRAM_BOT_TOKEN: 'fixture' }),
    );
    await expect(
      bot.publishNews(-10012345678, input.text, [photo.buffer]),
    ).resolves.toEqual({ receipt: '45' });
    expect(mock).toHaveBeenCalledTimes(1);
  } finally {
    mock.mockRestore();
  }
});
