import { StudioJobs, StudioController } from './text-to-voice/studio';
import { StudioProvider, GeminiStudioProvider } from './text-to-voice/studio-provider';
import { SpeechController, SpeechService } from './text-to-voice/speech';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { ExpensesModule } from './expenses/expenses.module';
import { PaybackModule } from './payback/payback.module';
import { validateEnvironment } from './config/environment';
import { ToolUsageModule } from './tool-usage/tool-usage.module';
import { MomentsModule } from './moments/moments.module';
import { AdminModule } from './admin/admin.module';
import { FavoritesModule } from './favorites/favorites.module';
import { NotificationsModule } from './notifications/notifications.module';
import { TelegramBotModule } from './telegram-bot/telegram-bot.module';
import { CreatorAiModule } from './creator-ai/creator-ai.module';
import { CreatorTelegramModule } from './creator-telegram/creator-telegram.module';
import { MemberKhqrModule } from './member-khqr/member-khqr.module';
import { PersonalAssistantModule } from './personal-assistant/personal-assistant.module';
import { FeatureAvailabilityModule } from './feature-availability/feature-availability.module';
import { ProfilesModule } from './profiles/profiles.module';
import { YoutubeDownloaderModule } from './youtube-downloader/youtube-downloader.module';
import { FoodModule } from './food/food.module';
import { RosterModule } from './roster/roster.module';
import { PrepHubModule } from './prephub/prephub.module';
import { WorkTasksModule } from './work-tasks/work-tasks.module';
import { AudioStudioModule } from './audio-studio/audio-studio.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AuthModule,
    FeatureAvailabilityModule,
    ProfilesModule,
    YoutubeDownloaderModule,
    ExpensesModule,
    PaybackModule,
    ToolUsageModule,
    MomentsModule,
    AdminModule,
    FavoritesModule,
    NotificationsModule,
    TelegramBotModule,
    CreatorAiModule,
    CreatorTelegramModule,
    MemberKhqrModule,
    PersonalAssistantModule,
    FoodModule,
    RosterModule,
    PrepHubModule,
    WorkTasksModule,
    AudioStudioModule,
  ],
  controllers: [SpeechController, StudioController],
  providers: [
    SpeechService,
    StudioJobs,
    { provide: StudioProvider, useClass: GeminiStudioProvider },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
