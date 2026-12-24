import { ExecutionContext, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SpeechController, SpeechService } from './speech';
import { capabilities, type VoiceActor } from './studio-contract';
import { GeminiStudioProvider } from './studio-provider';
import { DialogueSegment } from './studio.dto';
import { buildVoiceInstructions } from './voice-instructions';

const script = 'យប់នោះ សុខា ដើរទៅផ្ទះ 12 ម៉ោងយប់។ Hello!';
const actor = (overrides: Partial<VoiceActor> = {}): VoiceActor => ({
  id: 'speaker',
  name: 'ឈ្មោះសម្ងាត់',
  gender: 'any',
  ageGroup: 'adult',
  provider: 'gemini',
  voiceId: 'Kore',
  language: 'km',
  accent: '',
  texture: '',
  tone: '',
  speed: 1,
  pitch: 0,
  defaultEmotion: 'natural',
  speakingStyle: 'casual conversation',
  instructions: '',
  ...overrides,
});
const cases: [string, Partial<VoiceActor>, RegExp[]][] = [
  [
    'young female, happy, energetic',
    { gender: 'female', ageGroup: 'young adult', voiceId: 'Leda', defaultEmotion: 'happy', speakingStyle: 'energetic' },
    [/a young woman/, /Emotion: Happy/, /style: Energetic/],
  ],
  [
    'adult male, serious documentary',
    { gender: 'male', voiceId: 'Charon', defaultEmotion: 'serious', speakingStyle: 'professional narration' },
    [/an adult man/, /Emotion: Serious/, /documentary narration/],
  ],
  [
    'elderly female, warm storytelling',
    { gender: 'female', ageGroup: 'elderly', voiceId: 'Aoede', defaultEmotion: 'calm', speakingStyle: 'storytelling', tone: 'warm' },
    [/an elderly woman/, /Warm storytelling/, /Tone: warm/],
  ],
  [
    'young male, scared horror storytelling',
    { gender: 'male', ageGroup: 'young adult', voiceId: 'Puck', defaultEmotion: 'afraid', speakingStyle: 'horror storytelling' },
    [/a young man/, /Emotion: Afraid/, /Horror storytelling/],
  ],
  [
    'female teacher, gentle educational',
    { gender: 'female', voiceId: 'Kore', defaultEmotion: 'calm', speakingStyle: 'friendly teacher', instructions: 'Gentle and slow' },
    [/an adult woman/, /Friendly teacher/, /Delivery only: Gentle and slow/],
  ],
];
const pcm = Buffer.alloc(48000);
for (let i = 0; i < 24000; i++)
  pcm.writeInt16LE(Math.round(12000 * Math.sin((i * Math.PI * 440) / 12000)), i * 2);

function provider() {
  return jest.spyOn(global, 'fetch').mockImplementation(async () =>
    Response.json({
      status: 'completed',
      steps: [
        {
          type: 'model_output',
          content: [{ type: 'audio', mime_type: 'audio/l16', data: pcm.toString('base64') }],
        },
      ],
    }),
  );
}
type Call = Parameters<typeof fetch>;
async function sent([input, init]: Call) {
  const body = await (input instanceof Request ? input : new Request(input, init)).json();
  const [content] = body.input[0].content;
  return {
    text: content.text as string,
    style: content.annotations[0].style as string,
    config: body.generation_config,
  };
}
const config = (extra = {}) =>
  new ConfigService({ AI_USE_GEMINI: true, GEMINI_API_KEY: 'local-test', ...extra });

async function server(options = config()) {
  const module = await Test.createTestingModule({
    controllers: [SpeechController],
    providers: [SpeechService, { provide: ConfigService, useValue: options }],
  })
    .overrideGuard(JwtAuthGuard)
    .useValue({
      canActivate(ctx: ExecutionContext) {
        ctx.switchToHttp().getRequest().user = { id: 'A' };
        return true;
      },
    })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  await app.listen(0, '127.0.0.1');
  const url = (await app.getUrl()) + '/text-to-voice';
  // Bind before the provider stub replaces the global.
  const real = global.fetch;
  return {
    close: () => app.close(),
    post: (body: Record<string, unknown>) =>
      real(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'gemini', lang: 'km', format: 'pcm', text: script, ...body }),
      }),
  };
}
afterEach(() => jest.restoreAllMocks());

it.each(cases)('sends %s as direction and only the script as speech', async (_name, traits, expected) => {
  const app = await server();
  const gemini = provider();
  try {
    const voice = actor(traits);
    const response = await app.post({ actor: voice });
    expect(response.status).toBe(200);
    expect(response.headers.get('x-speech-warning')).toBeNull();
    const request = await sent(gemini.mock.calls[0]);
    expect(request.text).toBe(script);
    // The voice is the only native control. No invented speech parameters.
    expect(request.config).toEqual({ speech_config: [{ voice: voice.voiceId }] });
    for (const pattern of expected) expect(request.style).toMatch(pattern);
    expect(request.style).not.toContain(voice.name);
    expect(request.style).not.toContain(script);
  } finally {
    await app.close();
  }
});

it('applies speed and pitch to the audio without asking or billing Gemini again', async () => {
  const app = await server();
  const gemini = provider();
  try {
    const length = async (traits: Partial<VoiceActor>) =>
      (await (await app.post({ actor: actor(traits) })).arrayBuffer()).byteLength;
    const normal = await length({});
    expect(Math.abs((await length({ speed: 0.7 })) / normal - 1 / 0.7)).toBeLessThan(0.05);
    expect(Math.abs((await length({ speed: 1.4 })) / normal - 1 / 1.4)).toBeLessThan(0.05);
    expect(Math.abs((await length({ pitch: 3 })) / normal - 1)).toBeLessThan(0.05);
    expect(gemini).toHaveBeenCalledTimes(1);
    expect((await sent(gemini.mock.calls[0])).style).not.toMatch(/rate|pitch \d|semitone/i);
  } finally {
    await app.close();
  }
});

it('keeps one voice and one direction across every passage of a long script', async () => {
  const app = await server();
  const gemini = provider();
  try {
    for (const text of ['ប្រយោគទីមួយ។', 'ប្រយោគទីពីរ។', 'ប្រយោគទីបី។'])
      await app.post({ actor: actor(), text });
    const calls = await Promise.all(gemini.mock.calls.map((call) => sent(call as Call)));
    expect(calls.map((c) => c.text)).toEqual(['ប្រយោគទីមួយ។', 'ប្រយោគទីពីរ។', 'ប្រយោគទីបី។']);
    expect(new Set(calls.map((c) => c.style + JSON.stringify(c.config))).size).toBe(1);
  } finally {
    await app.close();
  }
});

it('substitutes pronunciations only in synthesis and rejects unsupported settings', async () => {
  const app = await server();
  const gemini = provider();
  try {
    await app.post({ actor: actor(), dictionary: [{ word: '12', reading: 'ដប់ពីរ' }] });
    expect((await sent(gemini.mock.calls[0])).text).toBe(script.replace('12', 'ដប់ពីរ'));
    for (const body of [
      { actor: actor({ gender: 'male', voiceId: 'Kore' }) },
      { actor: actor({ speed: 2 }) },
      { actor: actor({ ageGroup: 'ancient' }) },
      { actor: actor({ instructions: 'x'.repeat(501) }) },
      { actor: { ...actor(), temperature: 2 } },
      { actor: actor(), dictionary: [{ word: '12', reading: 'x'.repeat(100) }], text: '12'.repeat(100) },
    ])
      expect((await app.post(body)).status).toBe(400);
    expect(gemini).toHaveBeenCalledTimes(1);
  } finally {
    await app.close();
  }
});

it('returns the original take with a warning when FFmpeg is missing', async () => {
  const app = await server(config({ FFMPEG_PATH: '/missing/speech-ffmpeg' }));
  provider();
  try {
    const response = await app.post({ actor: actor({ speed: 1.4 }) });
    expect(response.headers.get('x-speech-warning')).toBe('unprocessed');
    expect((await response.arrayBuffer()).byteLength).toBe(pcm.length);
  } finally {
    await app.close();
  }
});

it('gives AI Voice Studio the same direction, plus the notes of each line', async () => {
  const gemini = provider();
  const studio = new GeminiStudioProvider(config(), new SpeechService(config()));
  const voice = actor({ defaultEmotion: 'happy', instructions: 'smile' });
  const line = Object.assign(new DialogueSegment(), { spokenText: script });
  const directed = Object.assign(new DialogueSegment(), line, {
    emotion: 'sad',
    actingInstructions: 'pause\nfirst',
  });
  await studio.render('A', voice as never, line, script, false);
  await studio.render('A', voice as never, directed, script, false);
  await studio.render('A', voice as never, directed, script, true);
  const [plain, noted, repair] = await Promise.all(
    gemini.mock.calls.map((call) => sent(call as Call)),
  );
  expect(plain).toMatchObject({ text: script, style: buildVoiceInstructions(voice) });
  expect(noted.style).toMatch(/Emotion: Sad/);
  expect(noted.style).toContain('This line only: pause first');
  expect(repair.style).not.toMatch(/smile|pause first/);
});

it('changes the direction for every age, emotion and style on offer', () => {
  for (const [field, values] of [
    ['ageGroup', capabilities.ages],
    ['defaultEmotion', capabilities.emotions],
    ['speakingStyle', capabilities.styles],
  ] as const) {
    const directions = values.map((v) => buildVoiceInstructions(actor({ [field]: v })));
    expect(new Set(directions).size).toBe(values.length);
    // A bare label means a preset was added without describing it.
    values.forEach((v, i) => expect(directions[i]).not.toMatch(new RegExp(`: ${v}$`, 'm')));
  }
});
