import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { CurrentAuthUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { CurrentUser } from '../auth/types';
import { audioLimits } from './audio-contract';
import { AudioJobs } from './audio-jobs.service';
import { AudioPlanner } from './audio-plan.service';
import { AudioProviders } from './audio-provider';
import { AssetPatch, AssetQuery, JobQuery, PlanRequest, SoundBatch } from './audio.dto';

@Controller('audio-studio')
@UseGuards(JwtAuthGuard)
export class AudioStudioController {
  constructor(
    private readonly jobs: AudioJobs,
    private readonly providers: AudioProviders,
    private readonly planner: AudioPlanner,
  ) {}

  @Get('options')
  @Header('Cache-Control', 'private, no-store')
  async options(@CurrentAuthUser() user: CurrentUser) {
    return {
      providers: this.providers.all().map((provider) => provider.info()),
      planning: this.planner.configured(),
      usage: await this.jobs.usage(user.id),
    };
  }

  @Post('plan')
  @HttpCode(200)
  plan(@CurrentAuthUser() user: CurrentUser, @Body() body: PlanRequest) {
    const size = body.scenes.reduce((sum, scene) => sum + scene.lines.reduce((n, line) => n + line.text.length, 0), 0);
    if (size > audioLimits.planText) throw new BadRequestException('Analyse fewer scenes at a time');
    return this.planner.plan(user.id, body.scenes, body.mode);
  }

  @Post('estimate')
  @HttpCode(200)
  estimate(@CurrentAuthUser() user: CurrentUser, @Body() body: SoundBatch) {
    return this.jobs.estimate(user.id, body.requests);
  }
  @Post('jobs')
  @HttpCode(202)
  enqueue(@CurrentAuthUser() user: CurrentUser, @Body() body: SoundBatch) {
    return this.jobs.enqueue(user.id, body.requests, body.priority);
  }
  @Get('jobs')
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentAuthUser() user: CurrentUser, @Query() query: JobQuery) {
    return this.jobs.list(user.id, query.ids);
  }
  @Post('jobs/:id/cancel')
  @HttpCode(200)
  cancel(@CurrentAuthUser() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.cancel(user.id, id);
  }
  @Post('jobs/:id/retry')
  @HttpCode(200)
  retry(@CurrentAuthUser() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.retry(user.id, id);
  }

  @Get('assets')
  @Header('Cache-Control', 'private, no-store')
  assets(@CurrentAuthUser() user: CurrentUser, @Query() query: AssetQuery) {
    return this.jobs.assets(user.id, query);
  }
  @Get('assets/:id/audio')
  // The bytes behind an ID never change, so the browser may keep them for the signed-in user.
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  async audio(@CurrentAuthUser() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string) {
    const { asset, bytes } = await this.jobs.content(user.id, id);
    return new StreamableFile(bytes, { type: asset.mimeType, length: bytes.length });
  }
  @Patch('assets/:id')
  patch(@CurrentAuthUser() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: AssetPatch) {
    return this.jobs.patch(user.id, id, body);
  }
  @Post('assets/:id/duplicate')
  duplicate(@CurrentAuthUser() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.duplicate(user.id, id);
  }
  @Delete('assets/:id')
  @HttpCode(204)
  remove(@CurrentAuthUser() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.remove(user.id, id);
  }
}
