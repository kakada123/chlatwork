import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { AudioJobState, AudioKind, AudioRequest } from './audio-contract';

export interface AssetRow {
  id: string;
  userId: string;
  kind: AudioKind;
  name: string;
  prompt: string;
  provider: string;
  model: string;
  contentHash: string;
  mimeType: string;
  byteSize: number;
  durationMs: number;
  loop: boolean;
  favorite: boolean;
  collection: string;
  license: string;
  peaks: number[];
  costUsd: number;
  createdAt: Date;
}
export interface JobRow {
  id: string;
  userId: string;
  kind: AudioKind;
  provider: string;
  model: string;
  contentHash: string;
  request: AudioRequest;
  status: AudioJobState;
  priority: number;
  attempts: number;
  runAfter: Date;
  errorMessage: string | null;
  costUsd: number;
  assetId: string | null;
  createdAt: Date;
  startedAt: Date | null;
}
export type NewAsset = Omit<AssetRow, 'id' | 'createdAt' | 'favorite' | 'collection'> &
  Partial<Pick<AssetRow, 'favorite' | 'collection'>>;
export type NewJob = Pick<
  JobRow,
  'userId' | 'kind' | 'provider' | 'model' | 'contentHash' | 'request' | 'priority' | 'costUsd'
>;
export type JobPatch = Partial<
  Pick<JobRow, 'status' | 'attempts' | 'runAfter' | 'errorMessage' | 'assetId' | 'priority'>
>;
export interface AssetFilter {
  kind?: AudioKind;
  search?: string;
  favorite?: boolean;
  collection?: string;
}
export interface CallRow {
  provider: string;
  userId: string;
  units: number;
  costUsd: number;
}
export const ACTIVE: AudioJobState[] = ['queued', 'running', 'waiting'];

/**
 * Everything the queue and the library keep. The seam exists so the queue's promises (no second
 * request for a finished sound, budgets that hold across restarts) are tested against a store that
 * behaves like the database without needing one.
 */
export abstract class AudioStore {
  abstract assetByHash(userId: string, hash: string): Promise<AssetRow | null>;
  abstract asset(userId: string, id: string): Promise<AssetRow | null>;
  abstract assets(userId: string, filter: AssetFilter): Promise<AssetRow[]>;
  abstract assetContent(userId: string, id: string): Promise<Buffer | null>;
  abstract createAsset(asset: NewAsset, content: Buffer): Promise<AssetRow>;
  abstract patchAsset(
    userId: string,
    id: string,
    patch: Partial<Pick<AssetRow, 'name' | 'favorite' | 'collection'>>,
  ): Promise<boolean>;
  abstract deleteAsset(userId: string, id: string): Promise<boolean>;
  abstract storedBytes(userId: string): Promise<number>;

  abstract job(userId: string, id: string): Promise<JobRow | null>;
  abstract jobs(userId: string, ids?: string[]): Promise<JobRow[]>;
  abstract activeJob(userId: string, hash: string): Promise<JobRow | null>;
  abstract activeCost(userId: string): Promise<{ count: number; costUsd: number }>;
  abstract createJob(job: NewJob): Promise<JobRow>;
  /** Changes a job only while it is in one of the given states. False when it had moved on. */
  abstract patchJob(id: string, from: AudioJobState[], patch: JobPatch): Promise<boolean>;
  /** Takes the most urgent due job whose provider has room, marking it running. */
  abstract claim(now: Date, busyProviders: string[]): Promise<JobRow | null>;
  /** Returns jobs a stopped process left running to the queue. */
  abstract recover(startedBefore: Date): Promise<number>;

  abstract recordCall(call: CallRow): Promise<string>;
  abstract settleCall(id: string, outcome: 'failed' | 'limited', retryAt?: Date): Promise<void>;
  abstract callsSince(provider: string, since: Date): Promise<{ count: number; units: number; oldest?: Date }>;
  abstract blockedUntil(provider: string, now: Date): Promise<Date | null>;
  abstract spentSince(userId: string, since: Date): Promise<number>;
}

const meta = {
  id: true,
  userId: true,
  kind: true,
  name: true,
  prompt: true,
  provider: true,
  model: true,
  contentHash: true,
  mimeType: true,
  byteSize: true,
  durationMs: true,
  loop: true,
  favorite: true,
  collection: true,
  license: true,
  peaks: true,
  costUsd: true,
  createdAt: true,
} as const;
type AssetRecord = Prisma.AudioAssetGetPayload<{ select: typeof meta }>;
const asset = (row: AssetRecord | null): AssetRow | null =>
  row && {
    ...row,
    kind: row.kind as AudioKind,
    peaks: Array.isArray(row.peaks) ? (row.peaks as number[]) : [],
    costUsd: Number(row.costUsd),
  };
type JobRecord = Prisma.AudioJobGetPayload<object>;
const job = (row: JobRecord | null): JobRow | null =>
  row && {
    ...row,
    kind: row.kind as AudioKind,
    status: row.status as AudioJobState,
    request: row.request as unknown as AudioRequest,
    costUsd: Number(row.costUsd),
  };

@Injectable()
export class PrismaAudioStore extends AudioStore {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async assetByHash(userId: string, contentHash: string) {
    return asset(
      await this.prisma.audioAsset.findFirst({
        where: { userId, contentHash },
        orderBy: { createdAt: 'asc' },
        select: meta,
      }),
    );
  }
  async asset(userId: string, id: string) {
    return asset(await this.prisma.audioAsset.findFirst({ where: { userId, id }, select: meta }));
  }
  async assets(userId: string, filter: AssetFilter) {
    const search = filter.search?.trim();
    const rows = await this.prisma.audioAsset.findMany({
      where: {
        userId,
        ...(filter.kind ? { kind: filter.kind } : {}),
        ...(filter.favorite ? { favorite: true } : {}),
        ...(filter.collection ? { collection: filter.collection } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { prompt: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      // The whole library of one account: its size is bounded by the storage allowance.
      take: 1000,
      select: meta,
    });
    return rows.map((row) => asset(row)!);
  }
  async assetContent(userId: string, id: string) {
    const row = await this.prisma.audioAsset.findFirst({
      where: { userId, id },
      select: { content: true },
    });
    return row && Buffer.from(row.content);
  }
  async createAsset(data: NewAsset, content: Buffer) {
    return asset(
      await this.prisma.audioAsset.create({
        data: { ...data, id: randomUUID(), content: Uint8Array.from(content) },
        select: meta,
      }),
    )!;
  }
  async patchAsset(
    userId: string,
    id: string,
    patch: Partial<Pick<AssetRow, 'name' | 'favorite' | 'collection'>>,
  ) {
    return (await this.prisma.audioAsset.updateMany({ where: { userId, id }, data: patch })).count === 1;
  }
  async deleteAsset(userId: string, id: string) {
    return (await this.prisma.audioAsset.deleteMany({ where: { userId, id } })).count === 1;
  }
  async storedBytes(userId: string) {
    const total = await this.prisma.audioAsset.aggregate({
      where: { userId },
      _sum: { byteSize: true },
    });
    return total._sum.byteSize ?? 0;
  }

  async job(userId: string, id: string) {
    return job(await this.prisma.audioJob.findFirst({ where: { userId, id } }));
  }
  async jobs(userId: string, ids?: string[]) {
    const rows = await this.prisma.audioJob.findMany({
      where: { userId, ...(ids ? { id: { in: ids } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((row) => job(row)!);
  }
  async activeJob(userId: string, contentHash: string) {
    return job(
      await this.prisma.audioJob.findFirst({
        where: { userId, contentHash, status: { in: ACTIVE } },
      }),
    );
  }
  async activeCost(userId: string) {
    const total = await this.prisma.audioJob.aggregate({
      where: { userId, status: { in: ACTIVE } },
      _sum: { costUsd: true },
      _count: true,
    });
    return { count: total._count, costUsd: Number(total._sum.costUsd ?? 0) };
  }
  async createJob(data: NewJob) {
    return job(
      await this.prisma.audioJob.create({
        data: {
          ...data,
          id: randomUUID(),
          request: data.request as unknown as Prisma.InputJsonValue,
        },
      }),
    )!;
  }
  async patchJob(id: string, from: AudioJobState[], patch: JobPatch) {
    const done = patch.status === 'completed' || patch.status === 'failed' || patch.status === 'cancelled';
    const changed = await this.prisma.audioJob.updateMany({
      where: { id, status: { in: from } },
      data: { ...patch, ...(done ? { completedAt: new Date() } : {}) },
    });
    return changed.count === 1;
  }
  async claim(now: Date, busyProviders: string[]) {
    const candidates = await this.prisma.audioJob.findMany({
      where: {
        status: { in: ['queued', 'waiting'] },
        runAfter: { lte: now },
        provider: { notIn: busyProviders },
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      take: 10,
    });
    for (const candidate of candidates) {
      // Another API instance may be reading the same rows. Only one update can match.
      const claimed = await this.prisma.audioJob.updateMany({
        where: { id: candidate.id, status: candidate.status },
        data: { status: 'running', startedAt: now },
      });
      if (claimed.count === 1) return job({ ...candidate, status: 'running', startedAt: now });
    }
    return null;
  }
  async recover(startedBefore: Date) {
    const result = await this.prisma.audioJob.updateMany({
      where: { status: 'running', startedAt: { lt: startedBefore } },
      data: { status: 'queued' },
    });
    return result.count;
  }

  async recordCall(call: CallRow) {
    const id = randomUUID();
    await this.prisma.audioProviderCall.create({ data: { ...call, id } });
    return id;
  }
  async settleCall(id: string, outcome: 'failed' | 'limited', retryAt?: Date) {
    // A refused or failed request is not billed, so it stops counting towards the day's spending.
    await this.prisma.audioProviderCall.update({
      where: { id },
      data: { outcome, retryAt, costUsd: 0 },
    });
  }
  async callsSince(provider: string, since: Date) {
    const total = await this.prisma.audioProviderCall.aggregate({
      where: { provider, at: { gte: since } },
      _count: true,
      _sum: { units: true },
      _min: { at: true },
    });
    return { count: total._count, units: total._sum.units ?? 0, oldest: total._min.at ?? undefined };
  }
  async blockedUntil(provider: string, now: Date) {
    const row = await this.prisma.audioProviderCall.findFirst({
      where: { provider, outcome: 'limited', retryAt: { gt: now } },
      orderBy: { retryAt: 'desc' },
      select: { retryAt: true },
    });
    return row?.retryAt ?? null;
  }
  async spentSince(userId: string, since: Date) {
    const total = await this.prisma.audioProviderCall.aggregate({
      where: { userId, at: { gte: since } },
      _sum: { costUsd: true },
    });
    return Number(total._sum.costUsd ?? 0);
  }
}
