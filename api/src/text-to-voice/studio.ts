import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpException,
  Injectable,
  NotFoundException,
  Param,
  Post,
  StreamableFile,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentAuthUser } from '../auth/current-user.decorator';
import type { CurrentUser } from '../auth/types';
import { AnalysisRequest, capabilities, StudioRequest } from './studio.dto';
import { GeminiQuotaError } from './studio-quota';
import { StudioProvider } from './studio-provider';
import { chunks, compareSpeech, processTake } from './studio-audio';

type Result = {
  id: string;
  pcm?: Buffer;
  backup?: Buffer;
  check?: string;
  heard?: string;
  error?: string;
  warning?: string;
};
class Job {
  results: Result[] = [];
  state: 'running' | 'finished' | 'cancelled' = 'running';
  size = 0;
  retryAt = 0;
  dailyLimit = false;
  waitingUntil = 0;
  pause(error: GeminiQuotaError) {
    this.retryAt = Math.max(this.retryAt, error.retryAt);
    this.dailyLimit ||= error.kind === 'daily';
  }
  constructor(readonly owner: string) {}
  finish() {
    if (this.state === 'running') this.state = 'finished';
  }
}
const limited = () => new HttpException('Studio limit reached', 429);
export function validatePlan(r: StudioRequest, review = false) {
  if (
    (r.mode === 'single' && r.actors.length !== 1) ||
    r.actors.some((a) => a.gender !== 'any' && !capabilities.voices[a.gender].includes(a.voiceId))
  )
    throw new BadRequestException('Check actor voices');
  let total = 0;
  return r.segments.map((s) => {
    const actor = r.actors.find((a) => a.id === s.actorId);
    if (!actor || (!review && r.mode === 'multi' && !s.confirmed))
      throw new BadRequestException('Confirm each speaker');
    let text = s.spokenText;
    total += text.length;
    for (const { word, reading } of r.dictionary) {
      text = text.replaceAll(word, () => reading);
      if (text.length > 12000) throw new BadRequestException();
    }
    if (total > 24000) throw new BadRequestException('Split the script');
    return { actor, s, parts: chunks(text) };
  });
}
@Injectable()
export class StudioJobs {
  private jobs = new Map<string, Job>();
  private budget = new Map<string, number>();
  private day = 0;
  private busy = 0;
  private analyses = 0;
  constructor(
    private provider: StudioProvider,
    private config: ConfigService,
  ) {}
  private charge(owner: string, units: number) {
    const day = Math.floor(Date.now() / 86400000);
    if (day !== this.day) {
      this.day = day;
      this.budget.clear();
    }
    const next = (this.budget.get(owner) || 0) + units;
    const limit = Number(this.config.get('VOICE_AI_DAILY_UNITS') ?? 60000);
    if (!Number.isSafeInteger(limit) || next > limit) throw limited();
    this.budget.set(owner, next);
  }
  async analyze(owner: string, r: AnalysisRequest) {
    if (this.analyses >= 3) throw limited();
    this.charge(owner, Math.max(1000, r.original.length));
    this.analyses++;
    try {
      return await this.provider.analyze(r);
    } finally {
      this.analyses--;
    }
  }
  get(owner: string, id: string) {
    const job = this.jobs.get(id);
    if (!job || job.owner !== owner) throw new NotFoundException();
    return job;
  }
  start(owner: string, r: StudioRequest) {
    const plan = validatePlan(r);
    const id = createHash('sha256')
      .update(JSON.stringify([owner, r]))
      .digest('hex');
    const prior = this.jobs.get(id);
    if (
      prior &&
      (prior.state === 'running' ||
        (prior.state === 'finished' &&
          (prior.retryAt > Date.now() ||
            (prior.results.length === plan.length && prior.results.every((v) => v.pcm)))))
    )
      return { id };
    const active = [...this.jobs.values()].filter((j) => j.state === 'running');
    if (active.length >= 8 || active.some((j) => j.owner === owner) || this.jobs.size >= 128)
      throw limited();
    const job = new Job(owner);
    this.jobs.set(id, job);
    // Keep completed takes available after a later failure.
    if (prior) job.results = prior.results.filter((v) => v.pcm);
    job.size = job.results.reduce((n, v) => n + (v.pcm?.length || 0) + (v.backup?.length || 0), 0);
    const pending = plan.filter((p) => !job.results.some((v) => v.id === p.s.id));
    const worker = async () => {
      while (job.state === 'running' && !job.retryAt && pending.length) {
        const p = pending.shift()!;
        try {
          const result = await this.process(job, r, p);
          const bytes = result.pcm!.length + (result.backup?.length || 0);
          if (
            job.size + bytes > 64000000 ||
            [...this.jobs.values()].reduce((n, j) => n + j.size, bytes) > 192000000
          )
            throw limited();
          job.size += bytes;
          job.results.push(result);
        } catch (e) {
          if (e instanceof GeminiQuotaError) {
            job.pause(e);
            return;
          }
          if (job.state === 'running')
            job.results.push({
              id: p.s.id,
              error: e instanceof HttpException ? e.message : 'Generation failed',
            });
        }
      }
    };
    const concurrency = Math.min(
      3,
      Math.max(1, Math.floor(Number(this.config.get('VOICE_CONCURRENCY')) || 1)),
    );
    void Promise.all(Array.from({ length: concurrency }, worker)).finally(() => {
      job.finish();
      setTimeout(() => {
        if (this.jobs.get(id) === job) this.jobs.delete(id);
      }, 600000).unref();
    });
    return { id };
  }
  private async process(
    job: Job,
    r: StudioRequest,
    { actor, s, parts }: ReturnType<typeof validatePlan>[number],
  ): Promise<Result> {
    const checkActive = () => {
      if (job.state !== 'running') throw new Error('Cancelled');
    };
    // Only wait automatically for our own local pacing window, before any provider request.
    const paced = async <T>(call: () => Promise<T>) => {
      for (;;) {
        checkActive();
        if (job.retryAt) throw new GeminiQuotaError(job.retryAt);
        try {
          return await call();
        } catch (e) {
          if (!(e instanceof GeminiQuotaError) || e.kind !== 'minute') throw e;
          job.waitingUntil = Math.max(job.waitingUntil, e.retryAt);
          while (Date.now() < e.retryAt && !job.retryAt) {
            checkActive();
            await delay(Math.min(1000, e.retryAt - Date.now()));
          }
        }
      }
    };
    while (this.busy >= 3) {
      checkActive();
      await delay(100);
    }
    this.busy++;
    try {
      const generate = async (repair: boolean) => {
        const buffers: Buffer[] = [];
        let size = 0;
        for (const part of parts) {
          const pcm = await paced(() => this.provider.render(job.owner, actor, s, part, repair));
          size += pcm.length;
          if (size > 18000000) throw new BadRequestException('Split long dialogue');
          buffers.push(pcm);
        }
        checkActive();
        return processTake(
          this.config.get<string>('FFMPEG_PATH') || 'ffmpeg',
          Buffer.concat(buffers),
          actor,
          s,
          r,
        );
      };
      const result: Result = { id: s.id, ...(await generate(false)) };
      if (r.verify) {
        const expected = parts.join('');
        const verify = async () => {
          checkActive();
          if (job.retryAt) {
            result.check = 'Verification incomplete';
            return;
          }
          this.charge(job.owner, Math.max(250, Math.ceil(result.pcm!.length / 480)));
          try {
            result.heard = await paced(() => this.provider.transcribe(result.pcm!));
          } catch (error) {
            // Transcription has a separate quota and must not stop speech generation.
            if (error instanceof GeminiQuotaError)
              throw new HttpException('Transcription quota reached', 429);
            throw error;
          }
          result.check = compareSpeech(expected, result.heard);
        };
        try {
          await verify();
          if (result.check === 'possible extra speech' || result.check === 'possible repeat') {
            result.backup = result.pcm;
            const repaired = await generate(true);
            result.pcm = repaired.pcm;
            result.warning = repaired.warning;
            result.heard = undefined;
            await verify();
          }
        } catch (error) {
          if (error instanceof GeminiQuotaError) job.pause(error);
          result.check =
            error instanceof HttpException && error.message === 'Transcription quota reached'
              ? 'Transcription quota reached. Verification incomplete'
              : 'Verification incomplete';
        }
      }
      checkActive();
      return result;
    } finally {
      this.busy--;
    }
  }
}
@Controller('text-to-voice/v2')
@UseGuards(JwtAuthGuard)
export class StudioController {
  constructor(private jobs: StudioJobs) {}
  @Get('options') options() {
    return capabilities;
  }
  @Post('analyze')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  analyze(@CurrentAuthUser() u: CurrentUser, @Body() r: AnalysisRequest) {
    return this.jobs.analyze(u.id, r);
  }
  @Post('review')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  review(@Body() r: StudioRequest) {
    validatePlan(r, true);
    return r;
  }
  @Post('jobs')
  @HttpCode(202)
  start(@CurrentAuthUser() u: CurrentUser, @Body() r: StudioRequest) {
    return this.jobs.start(u.id, r);
  }
  @Get('jobs/:id')
  @Header('Cache-Control', 'private, no-store')
  status(@CurrentAuthUser() u: CurrentUser, @Param('id') id: string) {
    const j = this.jobs.get(u.id, id);
    return {
      state: j.state,
      waitingMs: Math.max(0, j.waitingUntil - Date.now()),
      dailyLimit: j.dailyLimit,
      retryAfterMs: j.retryAt ? Math.max(0, j.retryAt - Date.now()) : undefined,
      results: j.results.map(({ pcm, backup, ...v }) => ({
        ...v,
        bytes: pcm?.length || 0,
        backupBytes: backup?.length || 0,
      })),
    };
  }
  @Post('jobs/:id/cancel')
  @HttpCode(200)
  cancel(@CurrentAuthUser() u: CurrentUser, @Param('id') id: string) {
    const j = this.jobs.get(u.id, id);
    if (j.state === 'running') j.state = 'cancelled';
    return { state: j.state };
  }
  @Get('jobs/:id/audio')
  @Header('Cache-Control', 'private, no-store')
  audio(@CurrentAuthUser() u: CurrentUser, @Param('id') id: string) {
    const j = this.jobs.get(u.id, id);
    if (j.state === 'running') throw new BadRequestException();
    return new StreamableFile(
      Readable.from(
        j.results.flatMap((v) => (v.pcm ? [v.pcm, ...(v.backup ? [v.backup] : [])] : [])),
      ),
    );
  }
}
