/**
 * A disposable Voice Studio API for tests/e2e/voice-production.e2e.mjs. Controllers, validation, the job
 * queue, the rate limit and FFmpeg are the real ones. Only sign-in and the paid provider calls are replaced:
 * every line and every sound becomes a tone, and the story analysis returns a fixed plan. Sound jobs and
 * assets are kept in memory instead of the database.
 */
import 'reflect-metadata';
import { Controller, ExecutionContext, Get, Module, ValidationPipe } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { SpeechController, SpeechService } from '../src/text-to-voice/speech';
import { StudioController, StudioJobs } from '../src/text-to-voice/studio';
import { GeminiStudioProvider, StudioProvider } from '../src/text-to-voice/studio-provider';
import type { Actor, DialogueSegment } from '../src/text-to-voice/studio.dto';
import { AudioBudget } from '../src/audio-studio/audio-budget';
import type { AudioRequest, GenerationMode, PlanSceneInput } from '../src/audio-studio/audio-contract';
import { AudioJobs } from '../src/audio-studio/audio-jobs.service';
import { AudioPlanner, cleanPlan } from '../src/audio-studio/audio-plan.service';
import { AUDIO_PROVIDERS, AudioProvider, AudioProviders } from '../src/audio-studio/audio-provider';
import { AudioStore } from '../src/audio-studio/audio-store';
import { AudioStudioController } from '../src/audio-studio/audio-studio.controller';
import { MemoryAudioStore } from './audio-studio-memory';

const calls: { text: string; voice: string; emotion: string }[] = [];
const user = { id: 'e2e-user', email: null, phone: null, name: 'Tester', avatarUrl: null, role: 'USER', providers: [] };
const config = new ConfigService({ VOICE_CONCURRENCY: '3', AUDIO_WORKER_POLL_MS: '200' });
const sounds: { kind: string; prompt: string; seconds: number }[] = [];
const plans: string[][] = [];

class ToneProvider extends GeminiStudioProvider {
  async render(_user: string, actor: Actor, segment: DialogueSegment, text: string) {
    calls.push({ text, voice: actor.voiceId, emotion: segment.emotion || actor.defaultEmotion });
    // Slow enough for a reload or a cancellation to land in the middle of a job.
    await new Promise((done) => setTimeout(done, text.includes('យឺត') ? 5000 : 150));
    if (text.includes('បរាជ័យ') && !text.includes('ជួសជុល')) throw new Error('Synthetic failure');
    const samples = Math.min(120000, 12000 + Array.from(text).length * 600);
    const pcm = Buffer.alloc(samples * 2);
    for (let i = 0; i < samples; i++)
      pcm.writeInt16LE(Math.round(9000 * Math.sin((i * Math.PI * (300 + actor.voiceId.length * 40)) / 12000)), i * 2);
    return pcm;
  }
}
/** Stands in for the paid sound services: a real WAV file whose pitch follows the kind of sound. */
class ToneSounds extends AudioProvider {
  readonly id = 'tones';
  readonly label = 'Test tones';
  readonly seconds = { sfx: { min: 0.5, max: 30 }, ambience: { min: 0.5, max: 30 }, music: { min: 3, max: 60 } };
  readonly loops = true;
  readonly license = 'Test tones, free to use';
  readonly licenseUrl = 'https://example.com/terms';
  readonly standalone = true;
  configured() {
    return true;
  }
  model() {
    return 'tone-1';
  }
  costUsd(request: AudioRequest) {
    return request.seconds * 0.002;
  }
  async generate(request: AudioRequest) {
    sounds.push({ kind: request.kind, prompt: request.prompt, seconds: request.seconds });
    await new Promise((done) => setTimeout(done, 150));
    if (request.prompt.includes('refuse')) throw new Error('Synthetic failure');
    const rate = 22050;
    const samples = Math.round(request.seconds * rate);
    const wav = Buffer.alloc(44 + samples * 2);
    wav.write('RIFF');
    wav.writeUInt32LE(36 + samples * 2, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(rate, 24);
    wav.writeUInt32LE(rate * 2, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(samples * 2, 40);
    const pitch = { sfx: 880, ambience: 110, music: 330 }[request.kind];
    for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(12000 * Math.sin((2 * Math.PI * pitch * i) / rate)), 44 + i * 2);
    return { bytes: wav, mimeType: 'audio/wav' };
  }
}
/** The model's answer is replaced. What the API does with an answer is the real code. */
class ScriptedPlanner extends AudioPlanner {
  configured() {
    return true;
  }
  async plan(_user: string, scenes: PlanSceneInput[], mode: GenerationMode) {
    plans.push(scenes.map((scene) => scene.title));
    return cleanPlan(
      scenes.map((scene) => ({
        id: scene.id,
        cues: [
          { kind: 'ambience', label: 'Rain', prompt: 'Steady rain on a tin roof', lineId: '', offsetMs: 0, seconds: 12, volume: 0.25 },
          { kind: 'sfx', label: 'Door', prompt: 'Old wooden door creaks', lineId: scene.lines[0]?.id ?? '', offsetMs: -200, seconds: 2, volume: 0.8 },
          { kind: 'sfx', label: 'Nowhere', prompt: 'A sound tied to no line', lineId: 'missing', offsetMs: 0, seconds: 2, volume: 0.8 },
        ],
      })),
      scenes,
      mode,
    );
  }
}
@SkipThrottle()
@Controller()
class TestController {
  @Get('auth/me') me() { return user; }
  @Get('feature-availability') features() { return { disabled: [] }; }
  @Get('calls') all() { return calls; }
  @Get('sounds') made() { return { sounds, plans }; }
}
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])],
  controllers: [TestController, StudioController, SpeechController, AudioStudioController],
  providers: [
    { provide: ConfigService, useValue: config },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    SpeechService,
    { provide: StudioProvider, useFactory: (speech: SpeechService) => new ToneProvider(config, speech), inject: [SpeechService] },
    StudioJobs,
    { provide: AudioStore, useClass: MemoryAudioStore },
    { provide: AUDIO_PROVIDERS, useValue: [new ToneSounds()] },
    AudioProviders,
    AudioBudget,
    AudioJobs,
    { provide: AudioPlanner, useClass: ScriptedPlanner },
  ],
})
class TestModule {}

JwtAuthGuard.prototype.canActivate = (context: ExecutionContext) => {
  context.switchToHttp().getRequest().user = user;
  return true;
};
void (async () => {
  const app = await NestFactory.create(TestModule, { logger: ['error', 'warn'] });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  await app.listen(Number(process.env.PORT), '127.0.0.1');
  console.log('ready');
})();
