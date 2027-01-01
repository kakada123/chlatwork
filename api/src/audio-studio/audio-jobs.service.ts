import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type {
  AudioAssetView,
  AudioEstimate,
  AudioJobView,
  AudioRequest,
  AudioTicket,
  AudioUsage,
} from './audio-contract';
import { measure } from './audio-analysis';
import { AudioBudget, startOfUtcDay } from './audio-budget';
import { AudioProviders, ProviderLimited, ProviderRejected, type Resolved } from './audio-provider';
import { ACTIVE, AudioStore, type AssetFilter, type AssetRow, type JobRow } from './audio-store';

const MAX_ATTEMPTS = 4;
const STALE_MS = 180000;
const REQUEST_MS = 150000;
const ASSET_BYTES = 16_000_000;

/** Seconds until attempt `n` is repeated: 5, 10, 20… capped at five minutes. */
export const backoffMs = (attempts: number) => Math.min(300000, 5000 * 2 ** Math.max(0, attempts - 1));

@Injectable()
export class AudioJobs implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AudioJobs.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly running = new Map<string, { provider: string; abort: AbortController }>();
  private ticking = false;

  constructor(
    private readonly store: AudioStore,
    private readonly providers: AudioProviders,
    private readonly budget: AudioBudget,
    private readonly config: ConfigService,
  ) {}

  private number(name: string, fallback: number) {
    const value = Number(this.config.get(name));
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  }
  private get dailyBudgetUsd() {
    return this.number('AUDIO_DAILY_BUDGET_USD', 1);
  }
  private get storageBytes() {
    return this.number('AUDIO_STORAGE_MB', 200) * 1_000_000;
  }
  private get concurrency() {
    return Math.max(1, Math.min(4, Math.floor(this.number('AUDIO_CONCURRENCY', 2))));
  }

  onModuleInit() {
    if (String(this.config.get('AUDIO_STUDIO_WORKER')).toLowerCase() === 'false') return;
    this.timer = setInterval(() => void this.tick(), this.number('AUDIO_WORKER_POLL_MS', 2000) || 2000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    // The rows stay "running" and are returned to the queue by the next process.
    for (const { abort } of this.running.values()) abort.abort();
  }

  // ---- Asking for sounds ----

  /** What each request would cost, and which need no request at all. Nothing is spent or queued. */
  async estimate(userId: string, requests: AudioRequest[]) {
    return (await this.plan(userId, requests)).estimate;
  }

  private async plan(userId: string, requests: AudioRequest[]) {
    const tickets: AudioTicket[] = [];
    const fresh = new Map<string, Resolved>();
    let cached = 0;
    let savedUsd = 0;
    for (const input of requests) {
      const resolved = this.providers.resolve(input);
      if (typeof resolved === 'string') {
        tickets.push({ hash: '', provider: '', costUsd: 0, problem: resolved });
        continue;
      }
      const ticket: AudioTicket = {
        hash: resolved.hash,
        provider: resolved.provider.id,
        costUsd: resolved.costUsd,
      };
      tickets.push(ticket);
      const asset = await this.store.assetByHash(userId, resolved.hash);
      if (asset) {
        ticket.assetId = asset.id;
        cached++;
        savedUsd += resolved.costUsd;
        continue;
      }
      const waiting = await this.store.activeJob(userId, resolved.hash);
      if (waiting) ticket.jobId = waiting.id;
      // The same sound asked for twice in one batch is one request.
      else if (fresh.has(resolved.hash)) savedUsd += resolved.costUsd;
      else fresh.set(resolved.hash, resolved);
    }
    const costUsd = [...fresh.values()].reduce((sum, item) => sum + item.costUsd, 0);
    const estimate: AudioEstimate = { tickets, requests: fresh.size, cached, costUsd, savedUsd };
    return { estimate, fresh };
  }

  /** Queues what the library does not hold yet. A sound already owned or already queued is reused. */
  async enqueue(userId: string, requests: AudioRequest[], priority = 0): Promise<AudioEstimate> {
    const { estimate, fresh } = await this.plan(userId, requests);
    if (!fresh.size) return estimate;
    const [spent, active, stored] = await Promise.all([
      this.store.spentSince(userId, startOfUtcDay(Date.now())),
      this.store.activeCost(userId),
      this.store.storedBytes(userId),
    ]);
    if (stored >= this.storageBytes)
      throw new HttpException('Your sound library is full. Delete sounds you no longer use.', 413);
    if (active.count + fresh.size > 80) throw new HttpException('Too many sounds are waiting', 429);
    if (spent + active.costUsd + estimate.costUsd > this.dailyBudgetUsd)
      throw new HttpException('Daily sound budget reached', 429);
    for (const [hash, item] of fresh) {
      const job = await this.store.createJob({
        userId,
        kind: item.request.kind,
        provider: item.provider.id,
        model: item.model,
        contentHash: hash,
        request: item.request,
        priority,
        costUsd: item.costUsd,
      });
      for (const ticket of estimate.tickets)
        if (ticket.hash === hash && !ticket.assetId && !ticket.problem) ticket.jobId = job.id;
    }
    void this.tick();
    return estimate;
  }

  async list(userId: string, ids?: string[]) {
    return (await this.store.jobs(userId, ids)).map(jobView);
  }
  async cancel(userId: string, id: string) {
    const job = await this.store.job(userId, id);
    if (!job) throw new NotFoundException();
    if (await this.store.patchJob(id, ACTIVE, { status: 'cancelled' })) this.running.get(id)?.abort.abort();
    return jobView((await this.store.job(userId, id))!);
  }
  async retry(userId: string, id: string) {
    const job = await this.store.job(userId, id);
    if (!job) throw new NotFoundException();
    if (!(await this.store.patchJob(id, ['failed', 'cancelled'], {
      status: 'queued', attempts: 0, runAfter: new Date(), errorMessage: null,
    })))
      throw new BadRequestException('Only a failed or cancelled sound can be retried');
    void this.tick();
    return jobView((await this.store.job(userId, id))!);
  }

  async usage(userId: string): Promise<AudioUsage> {
    const [spentTodayUsd, storedBytes, providers] = await Promise.all([
      this.store.spentSince(userId, startOfUtcDay(Date.now())),
      this.store.storedBytes(userId),
      Promise.all(this.providers.all().filter((p) => p.configured()).map((p) => this.budget.usage(p.id))),
    ]);
    return { spentTodayUsd, dailyBudgetUsd: this.dailyBudgetUsd, storedBytes, storageBytes: this.storageBytes, providers };
  }

  // ---- The library ----

  view = (asset: AssetRow): AudioAssetView => {
    const { userId: _user, contentHash, byteSize, createdAt, ...rest } = asset;
    return {
      ...rest,
      hash: contentHash,
      bytes: byteSize,
      createdAt: createdAt.getTime(),
      standalone: this.providers.get(asset.provider)?.standalone ?? false,
    };
  };
  async assets(userId: string, filter: AssetFilter) {
    return (await this.store.assets(userId, filter)).map(this.view);
  }
  async asset(userId: string, id: string) {
    const asset = await this.store.asset(userId, id);
    if (!asset) throw new NotFoundException();
    return asset;
  }
  async content(userId: string, id: string) {
    const [asset, bytes] = await Promise.all([this.asset(userId, id), this.store.assetContent(userId, id)]);
    if (!bytes) throw new NotFoundException();
    return { asset, bytes };
  }
  async patch(userId: string, id: string, patch: Partial<Pick<AssetRow, 'name' | 'favorite' | 'collection'>>) {
    // A field the request did not carry must not reach the store as an empty value.
    const changes = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    if (!(await this.store.patchAsset(userId, id, changes))) throw new NotFoundException();
    return this.view(await this.asset(userId, id));
  }
  /** A second entry for the same audio, for a variation kept under another name. */
  async duplicate(userId: string, id: string) {
    const { asset, bytes } = await this.content(userId, id);
    if ((await this.store.storedBytes(userId)) + bytes.length > this.storageBytes)
      throw new HttpException('Your sound library is full. Delete sounds you no longer use.', 413);
    const { id: _id, createdAt: _at, ...copy } = asset;
    return this.view(
      await this.store.createAsset(
        // Its own hash, so a later request for the original sound still finds exactly one answer.
        { ...copy, name: (asset.name + ' 2').slice(0, 120), costUsd: 0, contentHash: randomUUID().replace(/-/g, '').padEnd(64, '0') },
        bytes,
      ),
    );
  }
  async remove(userId: string, id: string) {
    if (!(await this.store.deleteAsset(userId, id))) throw new NotFoundException();
  }

  // ---- The worker ----

  /** Starts every due job the providers have room for. Safe to call at any time. */
  async tick() {
    if (this.ticking) return;
    this.ticking = true;
    try {
      await this.store.recover(new Date(Date.now() - STALE_MS));
      for (;;) {
        const load = new Map<string, number>();
        for (const { provider } of this.running.values()) load.set(provider, (load.get(provider) ?? 0) + 1);
        const busy = [...load].filter(([, count]) => count >= this.concurrency).map(([id]) => id);
        const job = await this.store.claim(new Date(), busy);
        if (!job) break;
        const abort = new AbortController();
        this.running.set(job.id, { provider: job.provider, abort });
        void this.run(job, abort.signal)
          .catch(() => this.logger.error('Audio job failed unexpectedly'))
          .finally(() => {
            this.running.delete(job.id);
            void this.tick();
          });
      }
    } catch {
      this.logger.error('Audio worker cycle failed');
    } finally {
      this.ticking = false;
    }
  }
  /** Resolves once nothing is running. For tests and a clean shutdown. */
  async idle() {
    while (this.ticking || this.running.size) await new Promise((done) => setTimeout(done, 5));
  }

  private async run(job: JobRow, signal: AbortSignal) {
    // Another job, device or an earlier attempt may have delivered this sound in the meantime.
    const owned = await this.store.assetByHash(job.userId, job.contentHash);
    if (owned) return void (await this.store.patchJob(job.id, ['running'], { status: 'completed', assetId: owned.id }));
    const provider = this.providers.get(job.provider);
    if (!provider?.configured())
      return void (await this.store.patchJob(job.id, ['running'], { status: 'failed', errorMessage: 'The sound provider is not available' }));

    const reserved = await this.budget.reserve(job.provider, job.userId, Math.ceil(job.request.seconds), job.costUsd);
    if ('wait' in reserved)
      return void (await this.store.patchJob(job.id, ['running'], { status: 'waiting', runAfter: new Date(reserved.wait) }));

    const timeout = AbortSignal.any([signal, AbortSignal.timeout(REQUEST_MS)]);
    try {
      const audio = await provider.generate(job.request, job.model, timeout);
      if (!audio.bytes.length || audio.bytes.length > ASSET_BYTES) throw new Error('Unusable audio');
      const measured = await measure(this.config.get<string>('FFMPEG_PATH')?.trim() || 'ffmpeg', audio.bytes);
      const asset = await this.store.createAsset(
        {
          userId: job.userId,
          kind: job.kind,
          name: (job.request.name?.trim() || job.request.prompt).slice(0, 120),
          prompt: job.request.prompt,
          provider: job.provider,
          model: job.model,
          contentHash: job.contentHash,
          mimeType: audio.mimeType,
          byteSize: audio.bytes.length,
          durationMs: measured?.durationMs ?? Math.round(job.request.seconds * 1000),
          loop: job.request.loop,
          license: provider.license,
          peaks: measured?.peaks ?? [],
          costUsd: job.costUsd,
        },
        audio.bytes,
      );
      // A job cancelled while the provider worked keeps its paid result in the library.
      await this.store.patchJob(job.id, ['running', 'cancelled'], { status: 'completed', assetId: asset.id });
    } catch (error) {
      if (error instanceof ProviderLimited) {
        await this.budget.limited(reserved.call, error.retryAt);
        await this.store.patchJob(job.id, ['running'], { status: 'waiting', runAfter: new Date(error.retryAt) });
        return;
      }
      await this.budget.failed(reserved.call);
      if (signal.aborted) return;
      const attempts = job.attempts + 1;
      const final = error instanceof ProviderRejected || attempts >= MAX_ATTEMPTS;
      await this.store.patchJob(job.id, ['running'], final
        ? { status: 'failed', attempts, errorMessage: (error instanceof ProviderRejected ? error.message : 'Generation failed').slice(0, 200) }
        : { status: 'waiting', attempts, runAfter: new Date(Date.now() + backoffMs(attempts)) });
    }
  }
}

export function jobView(job: JobRow): AudioJobView {
  return {
    id: job.id,
    kind: job.kind,
    prompt: job.request.prompt,
    provider: job.provider,
    state: job.status,
    costUsd: job.costUsd,
    ...(job.status === 'waiting' ? { retryAt: job.runAfter.getTime() } : {}),
    ...(job.errorMessage ? { error: job.errorMessage } : {}),
    ...(job.assetId ? { assetId: job.assetId } : {}),
  };
}
