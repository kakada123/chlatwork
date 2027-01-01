import { ConfigService } from '@nestjs/config';
import { MemoryAudioStore } from '../../test/audio-studio-memory';
import type { AudioRequest } from './audio-contract';
import { AudioBudget } from './audio-budget';
import { AudioJobs, backoffMs } from './audio-jobs.service';
import { cleanPlan } from './audio-plan.service';
import { AudioProvider, AudioProviders, ProviderLimited, ProviderRejected } from './audio-provider';
import { ElevenLabsAudioProvider, LyriaAudioProvider } from './providers';

class CountingProvider extends AudioProvider {
  readonly id: string = 'test';
  readonly label = 'Test';
  readonly seconds = { sfx: { min: 0.5, max: 30 }, ambience: { min: 0.5, max: 30 } };
  readonly loops = true;
  readonly license = 'Test licence';
  readonly licenseUrl = 'https://example.com/terms';
  readonly standalone = true;
  calls: AudioRequest[] = [];
  next: (() => never) | undefined;
  /** The next request never answers, as when the process dies while the provider works. */
  hang = false;
  configured() {
    return true;
  }
  model() {
    return 'test-1';
  }
  costUsd(request: AudioRequest) {
    return request.seconds * 0.002;
  }
  async generate(request: AudioRequest) {
    this.calls.push(request);
    const fail = this.next;
    this.next = undefined;
    fail?.();
    if (this.hang) {
      this.hang = false;
      await new Promise(() => {});
    }
    return { bytes: Buffer.from('audio:' + request.prompt), mimeType: 'audio/mpeg' };
  }
}

const door: AudioRequest = { kind: 'sfx', prompt: 'Old wooden door creaks open', seconds: 3, loop: false, mode: 'balanced' };
const rain: AudioRequest = { kind: 'ambience', prompt: 'Steady rain on a tin roof', seconds: 12, loop: true, mode: 'balanced' };

function studio(env: Record<string, string> = {}) {
  const config = new ConfigService({ AUDIO_STUDIO_WORKER: 'false', FFMPEG_PATH: '/nonexistent/ffmpeg', ...env });
  const store = new MemoryAudioStore();
  const provider = new CountingProvider();
  const start = () => new AudioJobs(store, new AudioProviders([provider]), new AudioBudget(store, config), config);
  return { store, provider, jobs: start(), start };
}
async function settle(jobs: AudioJobs) {
  await jobs.tick();
  await jobs.idle();
}

describe('AudioJobs', () => {
  it('asks the provider once however often an unchanged production is generated', async () => {
    const { jobs, provider, store } = studio();
    const scenes = [door, rain, { ...door, name: 'Door again' }, { ...rain, prompt: '  steady rain on a TIN roof ' }];

    const first = await jobs.enqueue('me', scenes);
    expect(first.requests).toBe(2);
    expect(first.savedUsd).toBeCloseTo(door.seconds * 0.002 + rain.seconds * 0.002);
    await settle(jobs);
    expect(provider.calls).toHaveLength(2);
    expect(store.assetRows).toHaveLength(2);

    const estimate = await jobs.estimate('me', scenes);
    expect(estimate).toMatchObject({ requests: 0, cached: 4, costUsd: 0 });
    for (let i = 0; i < 3; i++) {
      const again = await jobs.enqueue('me', scenes);
      expect(again.tickets.every((ticket) => ticket.assetId)).toBe(true);
      await settle(jobs);
    }
    expect(provider.calls).toHaveLength(2);
    expect(store.jobRows).toHaveLength(2);
  });

  it('does not repeat finished work after a restart, and finishes what was interrupted', async () => {
    const { jobs, provider, store, start } = studio();
    await jobs.enqueue('me', [door, rain]);
    await settle(jobs);
    // The process dies while a third sound is with the provider, so that answer is lost.
    provider.hang = true;
    const { tickets } = await jobs.enqueue('me', [{ ...door, prompt: 'Thunder far away' }]);
    while (provider.calls.length < 3) await new Promise((done) => setTimeout(done, 5));
    const interrupted = store.jobRows.find((job) => job.id === tickets[0]!.jobId)!;
    expect(interrupted.status).toBe('running');
    interrupted.startedAt = new Date(Date.now() - 600000);

    const restarted = start();
    await settle(restarted);
    expect(interrupted.status).toBe('completed');
    // Only the lost request was sent again.
    expect(provider.calls.map((call) => call.prompt)).toEqual([door.prompt, rain.prompt, 'Thunder far away', 'Thunder far away']);
    await restarted.enqueue('me', [door, rain, { ...door, prompt: 'Thunder far away' }]);
    await settle(restarted);
    expect(provider.calls).toHaveLength(4);
  });

  it('shares one request between identical sounds that are still waiting', async () => {
    const { jobs, provider } = studio();
    const first = await jobs.enqueue('me', [door]);
    const second = await jobs.enqueue('me', [door]);
    expect(second.requests).toBe(0);
    expect(second.tickets[0]!.jobId).toBe(first.tickets[0]!.jobId);
    await settle(jobs);
    expect(provider.calls).toHaveLength(1);
  });

  it('treats a changed setting or an asked-for variation as a new sound', async () => {
    const { jobs, provider } = studio();
    await jobs.enqueue('me', [door, { ...door, seconds: 5 }, { ...door, variation: 1 }, { ...door, loop: true }]);
    await settle(jobs);
    expect(provider.calls).toHaveLength(4);
  });

  it('stops dispatching at the request budget and resumes when it clears', async () => {
    const { jobs, provider, store } = studio({ AUDIO_TEST_RPM: '2' });
    await jobs.enqueue('me', ['a', 'b', 'c'].map((name) => ({ ...door, prompt: 'Footsteps ' + name })));
    await settle(jobs);
    expect(provider.calls).toHaveLength(2);
    const held = store.jobRows.find((job) => job.status === 'waiting')!;
    expect(held.runAfter.getTime()).toBeGreaterThan(Date.now());
    expect(held.attempts).toBe(0);

    // A minute later the window has moved on.
    for (const call of store.calls) call.at = new Date(Date.now() - 61000);
    held.runAfter = new Date();
    await settle(jobs);
    expect(provider.calls).toHaveLength(3);
    expect(store.jobRows.every((job) => job.status === 'completed')).toBe(true);
  });

  it('respects the retry time a provider gives, also across a restart', async () => {
    const { jobs, provider, store, start } = studio({ AUDIO_CONCURRENCY: '1' });
    const retryAt = Date.now() + 3600000;
    provider.next = () => {
      throw new ProviderLimited(retryAt);
    };
    await jobs.enqueue('me', [door, rain]);
    await settle(jobs);
    await settle(start());
    // One refused call. Nothing else was sent while the provider asked to be left alone.
    expect(provider.calls).toHaveLength(1);
    expect(store.jobRows.map((job) => job.status)).toEqual(['waiting', 'waiting']);
    expect(store.jobRows.every((job) => job.runAfter.getTime() === retryAt)).toBe(true);
    expect(await jobs.usage('me')).toMatchObject({ spentTodayUsd: 0, providers: [{ id: 'test', blockedUntil: retryAt }] });
  });

  it('retries a failure with backoff and gives up on a refusal', async () => {
    const { jobs, provider, store } = studio();
    provider.next = () => {
      throw new Error('502');
    };
    await jobs.enqueue('me', [door]);
    await settle(jobs);
    expect(store.jobRows[0]).toMatchObject({ status: 'waiting', attempts: 1 });
    expect(store.jobRows[0]!.runAfter.getTime()).toBeGreaterThan(Date.now() + backoffMs(1) - 1000);
    store.jobRows[0]!.runAfter = new Date();
    await settle(jobs);
    expect(store.jobRows[0]).toMatchObject({ status: 'completed' });

    provider.next = () => {
      throw new ProviderRejected('The prompt was refused');
    };
    await jobs.enqueue('me', [rain]);
    await settle(jobs);
    expect(store.jobRows[1]).toMatchObject({ status: 'failed', errorMessage: 'The prompt was refused' });
    expect(provider.calls).toHaveLength(3);
    expect([1, 2, 3, 9].map(backoffMs)).toEqual([5000, 10000, 20000, 300000]);
  });

  it('cancels waiting work, retries it on request and runs urgent work first', async () => {
    const { jobs, provider, store } = studio({ AUDIO_CONCURRENCY: '1' });
    // The provider is resting, so everything asked for meanwhile waits in the queue.
    provider.next = () => {
      throw new ProviderLimited(Date.now() + 60000);
    };
    const { tickets } = await jobs.enqueue('me', [door]);
    await settle(jobs);
    await jobs.enqueue('me', [rain]);
    await jobs.enqueue('me', [{ ...door, prompt: 'Glass breaks' }], 5);
    await settle(jobs);
    expect(await jobs.cancel('me', tickets[0]!.jobId!)).toMatchObject({ state: 'cancelled' });
    store.calls[0]!.retryAt = new Date();
    for (const job of store.jobRows) job.runAfter = new Date();
    await settle(jobs);
    expect(provider.calls.map((call) => call.prompt)).toEqual([door.prompt, 'Glass breaks', rain.prompt]);
    await jobs.retry('me', tickets[0]!.jobId!);
    await settle(jobs);
    expect(provider.calls).toHaveLength(4);
    await expect(jobs.cancel('someone-else', tickets[0]!.jobId!)).rejects.toThrow();
  });

  it('refuses work beyond the daily budget before anything is queued', async () => {
    const { jobs, store } = studio({ AUDIO_DAILY_BUDGET_USD: '0.01' });
    await jobs.enqueue('me', [door]);
    await expect(jobs.enqueue('me', [{ ...rain, seconds: 30 }])).rejects.toThrow('Daily sound budget reached');
    expect(store.jobRows).toHaveLength(1);
  });

  it('keeps a library per person: search, favourites, copies and deletion', async () => {
    const { jobs, provider } = studio();
    await jobs.enqueue('me', [door, rain]);
    await settle(jobs);
    expect(await jobs.assets('you', {})).toEqual([]);
    const [found] = await jobs.assets('me', { search: 'RAIN' });
    expect(found).toMatchObject({ kind: 'ambience', loop: true, license: 'Test licence', standalone: true, durationMs: 12000 });
    await jobs.patch('me', found!.id, { favorite: true, collection: 'Weather', name: 'Rain' });
    expect(await jobs.assets('me', { favorite: true, collection: 'Weather' })).toHaveLength(1);
    // A change to one field leaves the others as they were.
    expect(await jobs.patch('me', found!.id, { name: undefined, collection: 'Storms' })).toMatchObject({ name: 'Rain', favorite: true, collection: 'Storms' });
    expect(Object.keys((await jobs.assets('me', {}))[0]!)).not.toContain('content');
    const copy = await jobs.duplicate('me', found!.id);
    expect(copy.hash).not.toBe(found!.hash);
    await jobs.remove('me', copy.id);
    // The original is still the one answer for its sound.
    expect((await jobs.estimate('me', [rain])).cached).toBe(1);
    expect((await jobs.content('me', found!.id)).bytes.toString()).toBe('audio:' + rain.prompt);
    await expect(jobs.content('you', found!.id)).rejects.toThrow();
    expect(provider.calls).toHaveLength(2);
  });
});

describe('audio providers', () => {
  const config = (values: Record<string, string>) => new ConfigService(values);
  it('offers nothing without credentials and never speech models for sound', () => {
    const providers = new AudioProviders([new ElevenLabsAudioProvider(config({ ELEVENLABS_API_KEY: 'dummy_key' })), new LyriaAudioProvider(config({ GEMINI_API_KEY: 'real', AI_USE_GEMINI: 'true' }))]);
    expect(providers.all().map((provider) => provider.configured())).toEqual([false, false]);
    expect(providers.resolve(door)).toBe('No provider is configured for sfx');
  });
  it('picks the cheapest configured provider and fixes the price from the published rates', () => {
    const eleven = new ElevenLabsAudioProvider(config({ ELEVENLABS_API_KEY: 'k', ELEVENLABS_MUSIC_ENABLED: 'true' }));
    const lyria = new LyriaAudioProvider(config({ GEMINI_API_KEY: 'k', AI_USE_GEMINI: 'true', LYRIA_ENABLED: 'true' }));
    const providers = new AudioProviders([eleven, lyria]);
    const effect = providers.resolve({ ...door, seconds: 60 });
    expect(effect).toMatchObject({ model: 'eleven_text_to_sound_v3', costUsd: 0.06, request: { seconds: 30 } });
    const music = { kind: 'music', prompt: 'Soft khim melody', seconds: 20, loop: true, mode: 'balanced' } as const;
    // 30 s of Lyria at $0.04 against 20 s of Eleven Music at $0.15 a minute.
    expect(providers.resolve(music)).toMatchObject({ provider: { id: 'lyria' }, costUsd: 0.04, request: { seconds: 30, loop: false } });
    expect(providers.resolve({ ...music, seconds: 10 })).toMatchObject({ provider: { id: 'elevenlabs' }, model: 'music_v2_5' });
    expect(providers.resolve({ ...music, provider: 'elevenlabs' })).toMatchObject({ provider: { id: 'elevenlabs' } });
    expect(eleven.info().standalone).toBe(false);
  });
});

describe('cleanPlan', () => {
  const scenes = [{ id: 's1', title: 'Room 13', lines: [{ id: 'l1', speaker: 'Pu Sao', text: 'Come in.' }] }];
  it('keeps only cues the editor can place', () => {
    const plan = cleanPlan(
      [
        {
          id: 's1',
          cues: [
            { kind: 'ambience', label: 'ភ្លៀង', prompt: 'Rain on a tin roof', lineId: 'l1', offsetMs: 900, seconds: 99, volume: 3 },
            { kind: 'ambience', label: 'x', prompt: 'A second bed', lineId: '', offsetMs: 0, seconds: 5, volume: 0.2 },
            { kind: 'sfx', label: 'Door', prompt: 'Door creaks', lineId: 'l1', offsetMs: -99999, seconds: 2, volume: 0.8 },
            { kind: 'sfx', label: 'Lost', prompt: 'Belongs to no line', lineId: 'nope', offsetMs: 0, seconds: 2, volume: 0.8 },
            { kind: 'speech', label: 'x', prompt: 'Not a sound kind', lineId: 'l1', offsetMs: 0, seconds: 2, volume: 1 },
          ],
        },
        { id: 'unknown', cues: [{ kind: 'sfx', prompt: 'x' }] },
      ],
      scenes,
      'balanced',
    );
    expect(plan).toEqual([
      {
        id: 's1',
        cues: [
          { kind: 'ambience', label: 'ភ្លៀង', prompt: 'Rain on a tin roof', lineId: '', offsetMs: 0, seconds: 12, volume: 1 },
          { kind: 'sfx', label: 'Door', prompt: 'Door creaks', lineId: 'l1', offsetMs: -5000, seconds: 2, volume: 0.8 },
        ],
      },
    ]);
    expect(() => cleanPlan({}, scenes, 'balanced')).toThrow();
  });
});
