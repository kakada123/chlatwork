import { TelegramBotService } from './telegram-bot.service';

const FORBIDDEN = [
  'expenseEntry',
  'telegramBotPendingExpense',
  'telegramBotConversationState',
  'aiGeneration',
];

/** Any read or write of expense data, or any call to an AI provider, fails the test. */
function setup() {
  const touched: string[] = [];
  const prisma: Record<string, unknown> = {
    $queryRaw: jest.fn().mockResolvedValue([{ updateId: 1n }]),
    telegramBotUpdate: { update: jest.fn(), deleteMany: jest.fn() },
    socialAccount: {
      findUnique: jest.fn().mockResolvedValue({
        user: {
          id: 'owner',
          isActive: true,
          telegramNotificationTimeZone: 'Asia/Phnom_Penh',
          expenseProfile: { currency: 'USD' },
          expenseVault: { status: 'ACTIVE' },
        },
      }),
    },
  };
  for (const name of FORBIDDEN)
    Object.defineProperty(prisma, name, {
      get: () => {
        touched.push(name);
        throw new Error(`${name} must not be used for an encrypted account`);
      },
    });
  const bot = {
    sendMessage: jest.fn(),
    answerCallback: jest.fn(),
    getFile: jest.fn(),
    downloadFile: jest.fn(),
  };
  const ai = new Proxy(
    {},
    {
      get: (_target, name) => {
        touched.push(`ai.${String(name)}`);
        return undefined;
      },
    },
  );
  const service = new TelegramBotService(
    prisma as never,
    { getOrThrow: () => 'https://example.test', get: () => undefined } as never,
    bot as never,
    ai as never,
    {} as never,
  );
  // Without an assistant the bot would never reach the path these messages used to leak through.
  Object.assign(service, { personalAssistant: ai, paidAi: ai });
  const send = (message: Record<string, unknown>) =>
    service.handleUpdate({
      update_id: 1,
      message: {
        message_id: 1,
        chat: { id: 123, type: 'private' },
        from: { id: 123 },
        ...message,
      },
    } as never);
  return { service, bot, touched, send };
}

describe('Telegram bot with end-to-end encrypted expenses', () => {
  it.each([
    ['a typed expense', { text: 'coffee 2.50' }],
    ['free text about money', { text: 'I spent five dollars on lunch' }],
    ['Khmer text about money', { text: 'ខ្ញុំចំណាយលុយទិញបាយ' }],
    ['today', { text: '/today' }],
    ['recent entries', { text: '/recent' }],
    ['a voice expense', { voice: { file_id: 'voice', duration: 5 } }],
    [
      'a receipt photo',
      { photo: [{ file_id: 'photo', width: 10, height: 10 }] },
    ],
  ])('refuses %s without touching expense data', async (_name, message) => {
    const { bot, touched, send } = setup();
    await send(message);
    expect(touched).toEqual([]);
    expect(bot.getFile).not.toHaveBeenCalled();
    expect(bot.downloadFile).not.toHaveBeenCalled();
    expect(bot.sendMessage).toHaveBeenCalledWith(
      123,
      expect.stringContaining('end-to-end encrypted'),
      expect.anything(),
    );
  });
});
