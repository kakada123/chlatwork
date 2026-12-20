import { ConfigService } from '@nestjs/config';
import { validate } from 'class-validator';
import { direction, SpeechRequest, SpeechService, wav } from './speech';

const sample = 'ក។ កា។ ខ។ ខ្លា។ គ។ គោ។ ឃ។ ឃ្មុំ។ ង។ ងា។';
const request = () =>
  Object.assign(new SpeechRequest(), {
    provider: 'gemini',
    lang: 'km',
    style: 'children-education',
    text: sample,
  } as const);
const service = (limit = 30000) =>
  new SpeechService(
    new ConfigService({
      AI_USE_GEMINI: true,
      GEMINI_API_KEY: 'local-test',
      GEMINI_TTS_DAILY_CHARS: limit,
    }),
  );
const response = (status = 200) =>
  Response.json(
    status === 200
      ? {
          status: 'completed',
          steps: [
            {
              type: 'model_output',
              content: [{ type: 'audio', mime_type: 'audio/l16', data: 'AQI=' }],
            },
          ],
        }
      : { error: { code: status, message: 'test' } },
    { status },
  );
afterEach(() => {
  jest.restoreAllMocks();
});
it('uses the SDK with separate style and exact transcript, coalesces and isolates cached recordings', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async () => response());
  const speech = service();
  const r = request();
  const values = await Promise.all([speech.generate('a', r), speech.generate('a', r)]);
  expect(values[0]).toEqual(Buffer.from([1, 2]));
  await speech.generate('a', r);
  expect(fetch).toHaveBeenCalledTimes(1);
  const [input, init] = fetch.mock.calls[0];
  const req = input instanceof Request ? input : new Request(input, init);
  expect(new URL(req.url).pathname).toBe('/v1beta/interactions');
  const body = await req.json();
  expect(body.input[0].content[0]).toMatchObject({
    text: sample,
    annotations: [
      {
        type: 'speech_metadata',
        style: expect.stringContaining('kindergarten'),
      },
    ],
  });
  expect(body.generation_config.speech_config[0].voice).toBe('Kore');
  expect(body.store).toBe(false);
  await speech.generate('b', r);
  await speech.generate('b', { ...r, voice: 'Leda' });
  await speech.generate('b', { ...r, speed: 0.8 });
  expect(fetch).toHaveBeenCalledTimes(4);
});
it.each([400, 429, 504])('maps %i without duplicate billing', async (status) => {
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async () => response(status));
  await expect(service().generate('a', request())).rejects.toMatchObject({
    status,
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('recovers from temporary failure', async () => {
  const fetch = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(response(503))
    .mockResolvedValue(response());
  await expect(service().generate('a', request())).resolves.toHaveLength(2);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('enforces usage and validates options', async () => {
  await expect(service(2).generate('a', request())).rejects.toMatchObject({
    status: 429,
  });
  expect(await validate(request())).toHaveLength(0);
  expect(
    await validate(
      Object.assign(request(), {
        voice: 'fake',
        style: 'fake',
        speed: 5,
        text: ' ',
        pauseDuration: -1,
      }),
    ),
  ).toHaveLength(5);
  expect(direction({ ...request(), style: 'news' })).toContain('news presenter');
  expect(wav(Buffer.alloc(48000)).readUInt32LE(40)).toBe(48000);
});
(process.env.TEST_SPEECH_ENCODER === '1' ? it : it.skip)(
  'encodes MPEG frames with local FFmpeg',
  async () => {
    const mp3 = await service().mp3(Buffer.alloc(48000));
    expect(mp3[0]).toBe(255);
    expect(mp3.length).toBeGreaterThan(11000);
  },
);

it('honors Gemini Retry-After across studio requests without retrying or blocking cache hits', async () => {
  const mock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(response())
    .mockResolvedValueOnce(
      Response.json(
        { error: { code: 429, message: 'quota' } },
        { status: 429, headers: { 'Retry-After': '75' } },
      ),
    )
    .mockImplementation(async () => response());
  const speech = service();
  const now = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(now);
  await speech.generate('a', request());
  const line = { ...request(), text: 'ខ្ញុំទៅសាលា។' };
  await expect(speech.generate('a', line)).rejects.toMatchObject({
    status: 429,
    retryAt: now + 75000,
  });
  await expect(speech.generate('b', line)).rejects.toMatchObject({ status: 429 });
  await expect(speech.generate('a', request())).resolves.toHaveLength(2);
  expect(mock).toHaveBeenCalledTimes(2);
  jest.spyOn(Date, 'now').mockReturnValue(now + 75000);
  await expect(speech.generate('a', line)).resolves.toHaveLength(2);
  expect(mock).toHaveBeenCalledTimes(3);
});

it('limits uncached speech attempts to ten per rolling minute', async () => {
  const now = Date.parse('2026-12-20T11:00:00Z');
  jest.spyOn(Date, 'now').mockReturnValue(now);
  const mock = jest.spyOn(global, 'fetch').mockImplementation(async () => response());
  const speech = service();
  for (let i = 0; i < 10; i++) await speech.generate('a', { ...request(), take: String(i) });
  await expect(speech.generate('a', request())).rejects.toMatchObject({
    kind: 'minute',
    retryAt: now + 60000,
  });
  expect(mock).toHaveBeenCalledTimes(10);
  jest.spyOn(Date, 'now').mockReturnValue(now + 60000);
  await expect(speech.generate('a', request())).resolves.toHaveLength(2);
});
it.each([
  ['2026-12-20T10:00:00Z', '2026-12-21T08:00:00Z'],
  ['2026-07-20T10:00:00Z', '2026-07-21T07:00:00Z'],
])('holds a daily quota failure until Pacific midnight from %s', async (start, reset) => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(start));
  const mock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: 429,
            details: [
              { violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel' }] },
              { retryDelay: '4s' },
            ],
          },
        },
        { status: 429 },
      ),
    )
    .mockImplementation(async () => response());
  const speech = service();
  await expect(speech.generate('a', request())).rejects.toMatchObject({
    kind: 'daily',
    retryAt: Date.parse(reset),
  });
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(reset) - 1);
  await expect(speech.generate('b', request())).rejects.toMatchObject({ kind: 'daily' });
  expect(mock).toHaveBeenCalledTimes(1);
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(reset));
  await expect(speech.generate('a', request())).resolves.toHaveLength(2);
});
