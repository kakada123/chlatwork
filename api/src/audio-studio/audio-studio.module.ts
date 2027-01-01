import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AudioBudget } from './audio-budget';
import { AudioJobs } from './audio-jobs.service';
import { AudioPlanner } from './audio-plan.service';
import { AUDIO_PROVIDERS, AudioProviders } from './audio-provider';
import { AudioStore, PrismaAudioStore } from './audio-store';
import { AudioStudioController } from './audio-studio.controller';
import { ElevenLabsAudioProvider, LyriaAudioProvider } from './providers';

@Module({
  controllers: [AudioStudioController],
  providers: [
    { provide: AudioStore, useClass: PrismaAudioStore },
    {
      // A new service is one more entry here. Nothing else knows the providers by name.
      provide: AUDIO_PROVIDERS,
      useFactory: (config: ConfigService) => [new ElevenLabsAudioProvider(config), new LyriaAudioProvider(config)],
      inject: [ConfigService],
    },
    AudioProviders,
    AudioBudget,
    AudioJobs,
    AudioPlanner,
  ],
})
export class AudioStudioModule {}
