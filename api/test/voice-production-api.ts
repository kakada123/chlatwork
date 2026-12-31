/**
 * A disposable Voice Studio API for tests/e2e/voice-production.e2e.mjs. Controllers, validation, the job
 * queue, the rate limit and FFmpeg are the real ones. Only sign-in and the paid Gemini call are replaced:
 * every line becomes a tone whose length follows its text.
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

const calls: { text: string; voice: string; emotion: string }[] = [];
const user = { id: 'e2e-user', email: null, phone: null, name: 'Tester', avatarUrl: null, role: 'USER', providers: [] };
const config = new ConfigService({ VOICE_CONCURRENCY: '3' });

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
@SkipThrottle()
@Controller()
class TestController {
  @Get('auth/me') me() { return user; }
  @Get('feature-availability') features() { return { disabled: [] }; }
  @Get('calls') all() { return calls; }
}
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])],
  controllers: [TestController, StudioController, SpeechController],
  providers: [
    { provide: ConfigService, useValue: config },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    SpeechService,
    { provide: StudioProvider, useFactory: (speech: SpeechService) => new ToneProvider(config, speech), inject: [SpeechService] },
    StudioJobs,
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
