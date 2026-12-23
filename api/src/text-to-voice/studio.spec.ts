import { ExecutionContext, ValidationPipe, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GeminiQuotaError, ModelQuota } from './studio-quota';
import { StudioJobs, StudioController, validatePlan } from './studio';
import { GeminiStudioProvider, StudioProvider, Turn, extract } from './studio-provider';
import { StudioRequest } from './studio.dto';
import { chunks, compareSpeech, master, processTake } from './studio-audio';
import { SpeechService } from './speech';

const horror = '[អ្នកនិទានប្រុស] យប់នោះ ខ្ញុំឮសំឡេងថា «កុំងាកក្រោយ!»';
const family = 'សុខា៖ យាយទៅណា?\nយាយ៖ ទៅផ្សារក្មួយ។';
const movie =
  '[លោកតាអាយុ ៧៥ ឆ្នាំ សំឡេងចាស់ និយាយយឺតៗ និងមានអារម្មណ៍ភ័យខ្លាច]\nក្មួយ! កុំងាកក្រោយឱ្យសោះ។\n[សំឡេងទ្វារ]\nដារ៉ា៖ ហេតុអ្វី?';
const lesson = '**គ្រូ**៖ ក ដូចក្នុងពាក្យ កង្កែប។\nកុមារ៖ កង្កែប!';
const promo = 'Host: (សើច) ទិញមួយ ថែមមួយ!\nវិចិត្រ៖ ថែមមួយណា?';
const turn = (speaker: string, spokenText: string, overrides: Partial<Turn> = {}): Turn => ({
  speaker,
  spokenText,
  gender: 'male',
  language: 'km',
  ageGroup: 'adult',
  sceneId: '1',
  emotion: 'natural',
  speakingStyle: 'casual conversation',
  actingInstructions: '',
  slow: false,
  pauseBeforeMs: 0,
  pauseAfterMs: 0,
  uncertain: false,
  ...overrides,
});
const cast = [
  turn('សុខា', 'យាយទៅណា?', { ageGroup: 'young adult' }),
  turn('យាយ', 'ទៅផ្សារក្មួយ។', { ageGroup: 'elderly', gender: 'female' }),
];
function plan() {
  const { actors, segments } = extract({ mode: 'multi', original: family }, cast);
  segments.forEach((s) => (s.confirmed = true));
  return Object.assign(new StudioRequest(), { actors, segments, mode: 'multi' as const });
}
it('maps reviewed Khmer turns to stable voices and rejects incompatible preferences', () => {
  const r = plan();
  expect(validatePlan(r).map((v) => [v.actor.voiceId, v.actor.ageGroup])).toEqual([
    ['Charon', 'young adult'],
    ['Kore', 'elderly'],
  ]);
  r.actors[0].voiceId = 'Kore';
  expect(() => validatePlan(r)).toThrow();
});
it('lets one character speak several lines with separate performances', () => {
  const r: StudioRequest = plan();
  r.mode = 'single';
  r.actors = [r.actors[0]];
  r.segments = r.segments.map((v, i) => ({
    ...v,
    actorId: r.actors[0].id,
    emotion: i ? 'sad' : 'happy',
    confirmed: false,
  }));
  expect(validatePlan(r).map((p) => [p.actor.id, p.s.emotion])).toEqual([
    [r.actors[0].id, 'happy'],
    [r.actors[0].id, 'sad'],
  ]);
});
it('keeps quotes with one narrator', () => {
  const r = extract({ mode: 'single', original: horror }, [
    turn(' narrator', 'យប់នោះ ខ្ញុំឮសំឡេងថា'),
    turn('ghost', '«កុំងាកក្រោយ!»', { gender: 'female' }),
  ]);
  expect(r.actors).toHaveLength(1);
  expect(r.segments).toHaveLength(1);
  expect(r.segments[0]).toMatchObject({
    actorId: r.actors[0].id,
    confirmed: true,
    spokenText: 'យប់នោះ ខ្ញុំឮសំឡេងថា «កុំងាកក្រោយ!»',
  });
});
it('keeps stage directions separate and requires review', () => {
  const r = extract({ mode: 'multi', original: movie }, [
    turn('លោកតា', 'ក្មួយ! កុំងាកក្រោយឱ្យសោះ។', {
      slow: true,
      ageGroup: 'elderly',
      emotion: 'afraid',
      actingInstructions: 'serious',
    }),
    turn('ដារ៉ា', 'ហេតុអ្វី?', { uncertain: true }),
  ]);
  expect(r.notes.join('')).toContain('សំឡេងទ្វារ');
  expect(r.actors[0].speed).toBeLessThan(1);
  expect(r.segments[0]).toMatchObject({
    emotion: 'afraid',
    confirmed: false,
    actingInstructions: 'serious',
  });
  expect(() => extract({ mode: 'multi', original: movie }, [turn('X', 'កែអត្ថបទ')])).toThrow();
});
it.each([
  [lesson, 'ក ដូចក្នុងពាក្យ កង្កែប។'],
  [promo, 'ទិញមួយ ថែមមួយ!'],
])('preserves exact substrings in %s', (original, text) => {
  expect(extract({ mode: 'multi', original }, [turn('A', text)]).segments[0].spokenText).toBe(text);
});
it('splits Khmer without severing coeng', () => {
  const input = 'ខ្ញុំទៅខេត្តកំពង់ចាម។'.repeat(100) + 'ខ្មែរខ្មែរខ្មែរ'.repeat(100);
  const parts = chunks(input);
  expect(parts.join('')).toBe(input);
  expect(parts.every((p) => Array.from(p).length <= 420 && !p.endsWith('្'))).toBe(true);
  expect(compareSpeech('កូន', 'កូនកូន')).toBe('possible repeat');
  expect(compareSpeech('កូនទៅ', 'កូន')).toBe('possible omission');
});
function tone() {
  const pcm = Buffer.alloc(48000);
  for (let i = 0; i < 24000; i++)
    pcm.writeInt16LE(Math.round(24000 * Math.sin((i * Math.PI * 440) / 12000)), i * 2);
  return pcm;
}
it('processes real PCM with FFmpeg and encodes MP3', async () => {
  const r = plan();
  r.actors[0].pitch = 1;
  r.actors[0].speed = 1.2;
  r.compress = r.trim = true;
  const out = await master('ffmpeg', tone(), r.actors[0], r.segments[0], r);
  expect(out.length).toBeLessThan(48000);
  expect(out.length).toBeGreaterThan(34000);
  expect(await new SpeechService(new ConfigService()).mp3(out)).toHaveLength(
    Math.ceil(out.length / 1152) * 288 + 576,
  );
});
it('declares mono straight after loudness processing for FFmpeg 5.1', async () => {
  // A stand-in executable records the filter chain, since the local FFmpeg may be newer.
  const dir = mkdtempSync(join(tmpdir(), 'voice-ffmpeg-'));
  const fake = join(dir, 'ffmpeg');
  writeFileSync(fake, '#!/bin/sh\ncat >/dev/null\nprintf "%s" "$*"\n', { mode: 0o755 });
  try {
    const r = plan();
    r.trim = r.compress = true;
    const args = (await master(fake, tone(), r.actors[0], r.segments[0], r)).toString();
    expect(args).toMatch(/loudnorm=[^,]+,aformat=channel_layouts=mono,/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
it('runs the HTTP job lifecycle, isolates owners, retains good takes and repairs extra speech once', async () => {
  let failed = false;
  const render = jest.fn(async (_user: string, _a: unknown, s: { id: string }) => {
    if (s.id === 's1' && !failed) {
      failed = true;
      throw new Error();
    }
    return tone();
  });
  const transcribe = jest
    .fn()
    .mockResolvedValueOnce('សុខា យាយទៅណា?')
    .mockResolvedValueOnce('យាយទៅណា?')
    .mockResolvedValue('ទៅផ្សារក្មួយ។');
  const module = await Test.createTestingModule({
    controllers: [StudioController],
    providers: [
      StudioJobs,
      { provide: StudioProvider, useValue: { render, transcribe } },
      { provide: ConfigService, useValue: new ConfigService() },
    ],
  })
    .overrideGuard(JwtAuthGuard)
    .useValue({
      canActivate(ctx: ExecutionContext) {
        const req = ctx.switchToHttp().getRequest();
        if (!req.headers.owner) throw new UnauthorizedException();
        req.user = { id: req.headers.owner };
        return true;
      },
    })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  await app.listen(0, '127.0.0.1');
  try {
    const url = (await app.getUrl()) + '/text-to-voice/v2/jobs';
    const post = (data: unknown) =>
      fetch(url, {
        method: 'POST',
        headers: { owner: 'A', 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    expect((await fetch(url + '/x')).status).toBe(401);
    const r = plan();
    r.verify = true;
    expect((await post({ ...r, actors: [{ ...r.actors[0], pitch: 12 }] })).status).toBe(400);
    const { id } = await (await post(r)).json();
    expect(id).toBeTruthy();
    expect((await (await post(r)).json()).id).toBe(id);
    const get = (path = '', owner = 'A') => fetch(url + '/' + id + path, { headers: { owner } });
    expect((await get('/audio', 'B')).status).toBe(404);
    const wait = async () => {
      for (let i = 0; i < 100; i++) {
        const data = await (await get()).json();
        if (data.state === 'finished') return data.results;
        await delay(25);
      }
      throw Error('Timeout');
    };
    expect(await wait()).toContainEqual(expect.objectContaining({ error: 'Generation failed' }));
    await post(r);
    expect(await wait()).toContainEqual(
      expect.objectContaining({ id: 's0', check: 'text match', backupBytes: expect.any(Number) }),
    );
    expect(render).toHaveBeenCalledTimes(4);
    expect((await (await get('/audio')).arrayBuffer()).byteLength).toBeGreaterThan(120000);
  } finally {
    await app.close();
  }
});
it('cancels before scheduling further turns and charges only the requested new take', async () => {
  const render = jest.fn(async () => {
    await delay(15);
    return tone();
  });
  const jobs = new StudioJobs(
    { render } as unknown as StudioProvider,
    new ConfigService({ VOICE_CONCURRENCY: 1 }),
  );
  const r = plan();
  const first = jobs.start('one', r);
  jobs.get('one', first.id).state = 'cancelled';
  await delay(40);
  expect(render).toHaveBeenCalledTimes(1);
  r.segments = [r.segments[1]];
  r.segments[0].take = 'new';
  const next = jobs.start('one', r);
  const current = jobs.get('one', next.id);
  for (let i = 0; current.state === 'running' && i < 100; i++) await delay(20);
  expect(current.results.map((v) => v.id)).toEqual(['s1']);
  expect(render).toHaveBeenCalledTimes(2);
});
it('rejects a direction returned as dialogue even without its brackets', () => {
  expect(() => extract({ mode: 'multi', original: movie }, [turn('SFX', 'សំឡេងទ្វារ')])).toThrow();
});
it('uses the installed SDK for structured analysis and separates data from system instructions', async () => {
  const config = new ConfigService({ AI_USE_GEMINI: true, GEMINI_API_KEY: 'local-test' });
  const stub = jest.spyOn(global, 'fetch').mockImplementation(async () =>
    Response.json({
      candidates: [
        {
          content: { role: 'model', parts: [{ text: JSON.stringify(cast) }] },
          finishReason: 'STOP',
        },
      ],
    }),
  );
  try {
    const provider = new GeminiStudioProvider(config, new SpeechService(config));
    const data = await provider.analyze({ mode: 'multi', original: family });
    expect(data.actors).toHaveLength(2);
    const [input, init] = stub.mock.calls[0];
    const req = input instanceof Request ? input : new Request(input, init);
    const payload = await req.json();
    expect(JSON.parse(payload.contents[0].parts[0].text).script).toBe(family);
    expect(payload.generationConfig.responseJsonSchema.maxItems).toBeUndefined();
    expect(payload.generationConfig.responseJsonSchema.items.required).toContain('spokenText');
    expect(JSON.stringify(payload.systemInstruction)).not.toContain('សុខា');
  } finally {
    stub.mockRestore();
  }
});

it('retains the original Khmer when Gemini changes only spacing or line breaks', () => {
  const original = 'សួស្តី\u200bបង!\r\n  សុខសប្បាយទេ?';
  const result = extract({ mode: 'single', original }, [
    turn('Narrator', 'សួស្តីបង! សុខសប្បាយទេ?'),
  ]);
  expect(result.segments[0].spokenText).toBe(original);
});
it.each([
  ['provider', 403],
  ['invalid', 200],
  ['changed', 200],
] as const)('opens a reviewable original-text draft on %s failure', async (reason, status) => {
  const config = new ConfigService({ AI_USE_GEMINI: true, GEMINI_API_KEY: 'local-test' });
  const text = reason === 'invalid' ? '[' : JSON.stringify([turn('A', 'invented words')]);
  const stub = jest.spyOn(global, 'fetch').mockImplementation(async () =>
    Response.json(
      status === 200
        ? {
            candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
          }
        : { error: { code: 403, message: 'private provider message' } },
      { status },
    ),
  );
  try {
    const p = new GeminiStudioProvider(config, new SpeechService(config));
    const data = await p.analyze({
      mode: 'multi',
      original: '**គ្រូ**៖ (យឺតៗ) កង្កែប!\n[SFX: Door]\nកូន៖ កង្កែប!',
    });
    expect(data).toMatchObject({ fallback: reason });
    expect(data.actors.map((a) => a.name)).toEqual(['គ្រូ', 'កូន']);
    expect(data.segments.map((s) => s.spokenText)).toEqual(['កង្កែប!', 'កង្កែប!']);
    expect(data.segments.every((s) => !s.confirmed)).toBe(true);
    expect(data.notes.join('')).toContain('SFX');
    expect(JSON.stringify(data)).not.toContain('private provider message');
  } finally {
    stub.mockRestore();
  }
});

it('retains the exact manually trimmed recording when FFmpeg is unavailable', async () => {
  const r = plan();
  r.actors.length = r.segments.length = 1;
  r.segments[0].trimStartMs = 100;
  r.segments[0].trimEndMs = 200;
  const render = jest.fn(async () => tone());
  const jobs = new StudioJobs(
    { render } as unknown as StudioProvider,
    new ConfigService({ FFMPEG_PATH: '/missing/voice-studio-ffmpeg' }),
  );
  const job = jobs.get('user', jobs.start('user', r).id);
  for (let i = 0; i < 100 && job.state === 'running'; i++) await delay(10);
  expect(job.results[0]).toMatchObject({ warning: expect.stringContaining('not found') });
  expect(job.results[0].pcm?.equals(tone().subarray(4800, 38400))).toBe(true);
  expect(render).toHaveBeenCalledTimes(1);
});
it('distinguishes empty silence trimming and invalid manual cuts from missing FFmpeg', async () => {
  const r = plan();
  r.trim = true;
  const process = () => master('ffmpeg', Buffer.alloc(48000), r.actors[0], r.segments[0], r);
  await expect(process()).rejects.toThrow('Silence trimming');
  const recovered = await processTake('ffmpeg', Buffer.alloc(48000), r.actors[0], r.segments[0], r);
  expect(recovered.warning).toContain('Kept the edges');
  expect(recovered.pcm.length).toBe(48000);
  r.segments[0].trimEndMs = 1000;
  await expect(process()).rejects.toThrow('Trim exceeds recording');
});
it('accepts surrounding whitespace in the configured FFmpeg path for WAV and MP3', async () => {
  const r = plan();
  const out = await master(' ffmpeg ', tone(), r.actors[0], r.segments[0], r);
  expect(out.length).toBeGreaterThan(0);
  const speech = new SpeechService(new ConfigService({ FFMPEG_PATH: ' ffmpeg ' }));
  expect((await speech.mp3(out)).length).toBeGreaterThan(0);
});

it('ignores empty pronunciation rows while preserving exact replacements and rejecting incomplete ones', async () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
  const parse = (dictionary: unknown[]) =>
    pipe.transform({ ...plan(), dictionary }, { type: 'body', metatype: StudioRequest });
  const entry = { word: 'យាយ', reading: 'លោកយាយ' };
  const request = await parse([{ word: '', reading: ' ' }, entry]);
  expect(request.dictionary).toEqual([entry]);
  expect(validatePlan(request)[0].parts).toEqual(['លោកយាយទៅណា?']);
  await expect(parse([{ word: 'យាយ', reading: ' ' }])).rejects.toMatchObject({ status: 400 });
  await expect(parse([{ word: '', reading: 'យាយ' }])).rejects.toMatchObject({ status: 400 });
});

it('stops on provider quota and resumes only the unfinished turns', async () => {
  const config = new ConfigService({
    AI_USE_GEMINI: true,
    GEMINI_API_KEY: 'local-test',
    VOICE_CONCURRENCY: 1,
  });
  const provider = new GeminiStudioProvider(config, new SpeechService(config));
  const jobs = new StudioJobs(provider, config);
  const r = plan();
  r.segments.push({ ...r.segments[1], id: 's2', spokenText: 'តោះទៅ។' });
  const now = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(now);
  const audio = () =>
    Response.json({
      status: 'completed',
      steps: [
        {
          type: 'model_output',
          content: [{ type: 'audio', mime_type: 'audio/l16', data: tone().toString('base64') }],
        },
      ],
    });
  const mock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(audio())
    .mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: 429,
            details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '40s' }],
          },
        },
        { status: 429 },
      ),
    )
    .mockImplementation(async () => audio());
  const run = async () => {
    const j = jobs.get('a', jobs.start('a', r).id);
    for (let i = 0; i < 200 && j.state === 'running'; i++) await delay(15);
    return j;
  };
  try {
    const first = await run();
    expect(first).toMatchObject({ state: 'finished', retryAt: now + 40000 });
    expect(first.results.filter((v) => v.pcm).map((v) => v.id)).toEqual(['s0']);
    expect(mock).toHaveBeenCalledTimes(2);
    jest.spyOn(Date, 'now').mockReturnValue(now + 40000);
    const resumed = await run();
    expect(resumed.results.map((v) => v.id)).toEqual(['s0', 's1', 's2']);
    expect(resumed.results[0].pcm).toBe(first.results[0].pcm);
    expect(mock).toHaveBeenCalledTimes(4);
  } finally {
    jest.restoreAllMocks();
  }
}, 12000);

it('uses a small single-voice schema and returns one confirmed narration with original quotes', async () => {
  const config = new ConfigService({ AI_USE_GEMINI: true, GEMINI_API_KEY: 'local-test' });
  const mock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValue(
      Response.json({
        candidates: [
          {
            content: {
              role: 'model',
              parts: [
                {
                  text: JSON.stringify(
                    ['យប់នោះ ខ្ញុំឮសំឡេងថា', '«កុំងាកក្រោយ!»'].map((spokenText) => ({
                      spokenText,
                      emotion: 'natural',
                      actingInstructions: '',
                    })),
                  ),
                },
              ],
            },
            finishReason: 'STOP',
          },
        ],
      }),
    );
  try {
    const result = await new GeminiStudioProvider(config, new SpeechService(config)).analyze({
      mode: 'single',
      original: horror,
    });
    expect(result).not.toHaveProperty('fallback');
    expect(result.segments).toHaveLength(1);
    expect(result.segments[0].confirmed).toBe(true);
    const [input, init] = mock.mock.calls[0];
    const body = await (input instanceof Request ? input : new Request(input, init)).json();
    expect(body.generationConfig.responseJsonSchema.items.required).toEqual([
      'spokenText',
      'actingInstructions',
      'emotion',
    ]);
  } finally {
    mock.mockRestore();
  }
});
it('does not retry transcription 429s or block audio when verification is limited', async () => {
  const config = new ConfigService({ AI_USE_GEMINI: true, GEMINI_API_KEY: 'local-test' });
  const mock = jest
    .spyOn(global, 'fetch')
    .mockImplementation(async () =>
      Response.json({ error: { code: 429, message: 'quota' } }, { status: 429 }),
    );
  try {
    const provider = new GeminiStudioProvider(config, new SpeechService(config));
    jest.spyOn(provider, 'render').mockResolvedValue(tone());
    const jobs = new StudioJobs(provider, config);
    const r = plan();
    r.verify = true;
    const job = jobs.get('a', jobs.start('a', r).id);
    for (let i = 0; i < 100 && job.state === 'running'; i++) await delay(20);
    expect(job.results).toHaveLength(2);
    expect(job.results.every((v) => v.pcm && v.check?.includes('Transcription quota'))).toBe(true);
    expect(job.retryAt).toBe(0);
    expect(mock).toHaveBeenCalledTimes(1);
  } finally {
    jest.restoreAllMocks();
  }
});

it('paces a queued turn automatically before contacting the provider', async () => {
  const r = plan();
  r.segments.length = 1;
  const render = jest.fn()
    .mockImplementationOnce(async () => { throw new GeminiQuotaError(Date.now() + 30, 'minute'); })
    .mockResolvedValueOnce(tone());
  const jobs = new StudioJobs({ render } as unknown as StudioProvider, new ConfigService());
  const job = jobs.get('a', jobs.start('a', r).id);
  for (let i = 0; i < 100 && job.state === 'running'; i++) await delay(15);
  expect(job.results[0].pcm).toBeDefined();
  expect(job.retryAt).toBe(0);
  expect(render).toHaveBeenCalledTimes(2);
});

it('limits each speech model independently to 100 attempts per Pacific day', () => {
  const time = jest.spyOn(Date, 'now');
  const quota = new ModelQuota(new ConfigService(), 'TTS');
  const transcription = new ModelQuota(new ConfigService(), 'TRANSCRIBE');
  try {
    for (let i = 0; i < 100; i++) {
      time.mockReturnValue(Date.parse('2026-12-20T10:00:00Z') + i * 60000);
      quota.reserve();
    }
    expect(() => quota.reserve()).toThrow(GeminiQuotaError);
    expect(() => transcription.reserve()).not.toThrow();
    time.mockReturnValue(Date.parse('2026-12-21T08:00:00Z'));
    expect(() => quota.reserve()).not.toThrow();
  } finally {
    time.mockRestore();
  }
});
