/** An AudioStore that behaves like the database, for specs of the queue, the budget and the library. */
import { randomUUID } from 'node:crypto';
import {
  ACTIVE,
  AudioStore,
  type AssetFilter,
  type AssetRow,
  type CallRow,
  type JobPatch,
  type JobRow,
  type NewAsset,
  type NewJob,
} from '../src/audio-studio/audio-store';
import type { AudioJobState } from '../src/audio-studio/audio-contract';

type Call = CallRow & { id: string; outcome: string; retryAt?: Date; at: Date };

export class MemoryAudioStore extends AudioStore {
  assetRows: AssetRow[] = [];
  private contents = new Map<string, Buffer>();
  jobRows: JobRow[] = [];
  calls: Call[] = [];

  async assetByHash(userId: string, hash: string) {
    return this.assetRows.find((row) => row.userId === userId && row.contentHash === hash) ?? null;
  }
  async asset(userId: string, id: string) {
    return this.assetRows.find((row) => row.userId === userId && row.id === id) ?? null;
  }
  async assets(userId: string, filter: AssetFilter) {
    const search = filter.search?.trim().toLowerCase();
    return this.assetRows
      .filter(
        (row) =>
          row.userId === userId &&
          (!filter.kind || row.kind === filter.kind) &&
          (!filter.favorite || row.favorite) &&
          (!filter.collection || row.collection === filter.collection) &&
          (!search || (row.name + ' ' + row.prompt).toLowerCase().includes(search)),
      )
      .reverse();
  }
  async assetContent(userId: string, id: string) {
    return ((await this.asset(userId, id)) && this.contents.get(id)) || null;
  }
  async createAsset(asset: NewAsset, content: Buffer) {
    const row = { favorite: false, collection: '', ...asset, id: randomUUID(), createdAt: new Date() };
    this.assetRows.push(row);
    this.contents.set(row.id, content);
    return row;
  }
  async patchAsset(userId: string, id: string, patch: Partial<AssetRow>) {
    const row = await this.asset(userId, id);
    if (row) Object.assign(row, patch);
    return !!row;
  }
  async deleteAsset(userId: string, id: string) {
    const before = this.assetRows.length;
    this.assetRows = this.assetRows.filter((row) => !(row.userId === userId && row.id === id));
    return this.assetRows.length < before;
  }
  async storedBytes(userId: string) {
    return this.assetRows.filter((row) => row.userId === userId).reduce((sum, row) => sum + row.byteSize, 0);
  }

  async job(userId: string, id: string) {
    return this.jobRows.find((row) => row.userId === userId && row.id === id) ?? null;
  }
  async jobs(userId: string, ids?: string[]) {
    return this.jobRows.filter((row) => row.userId === userId && (!ids || ids.includes(row.id)));
  }
  async activeJob(userId: string, hash: string) {
    return this.jobRows.find((row) => row.userId === userId && row.contentHash === hash && ACTIVE.includes(row.status)) ?? null;
  }
  async activeCost(userId: string) {
    const rows = this.jobRows.filter((row) => row.userId === userId && ACTIVE.includes(row.status));
    return { count: rows.length, costUsd: rows.reduce((sum, row) => sum + row.costUsd, 0) };
  }
  async createJob(job: NewJob) {
    const row: JobRow = {
      ...job, id: randomUUID(), status: 'queued', attempts: 0, runAfter: new Date(0),
      errorMessage: null, assetId: null, createdAt: new Date(), startedAt: null,
    };
    this.jobRows.push(row);
    return row;
  }
  async patchJob(id: string, from: AudioJobState[], patch: JobPatch) {
    const row = this.jobRows.find((entry) => entry.id === id && from.includes(entry.status));
    if (row) Object.assign(row, patch);
    return !!row;
  }
  async claim(now: Date, busyProviders: string[]) {
    const row = this.jobRows
      .filter((entry) => ['queued', 'waiting'].includes(entry.status) && entry.runAfter <= now && !busyProviders.includes(entry.provider))
      .sort((a, b) => b.priority - a.priority || a.createdAt.getTime() - b.createdAt.getTime())[0];
    if (!row) return null;
    Object.assign(row, { status: 'running', startedAt: now });
    return { ...row };
  }
  async recover(startedBefore: Date) {
    const stale = this.jobRows.filter((row) => row.status === 'running' && row.startedAt! < startedBefore);
    for (const row of stale) row.status = 'queued';
    return stale.length;
  }

  async recordCall(call: CallRow) {
    const id = randomUUID();
    this.calls.push({ ...call, id, outcome: 'ok', at: new Date() });
    return id;
  }
  async settleCall(id: string, outcome: 'failed' | 'limited', retryAt?: Date) {
    Object.assign(this.calls.find((call) => call.id === id)!, { outcome, retryAt, costUsd: 0 });
  }
  async callsSince(provider: string, since: Date) {
    const rows = this.calls.filter((call) => call.provider === provider && call.at >= since);
    return {
      count: rows.length,
      units: rows.reduce((sum, call) => sum + call.units, 0),
      oldest: rows[0]?.at,
    };
  }
  async blockedUntil(provider: string, now: Date) {
    const blocks = this.calls
      .filter((call) => call.provider === provider && call.outcome === 'limited' && call.retryAt && call.retryAt > now)
      .map((call) => call.retryAt!.getTime());
    return blocks.length ? new Date(Math.max(...blocks)) : null;
  }
  async spentSince(userId: string, since: Date) {
    return this.calls.filter((call) => call.userId === userId && call.at >= since).reduce((sum, call) => sum + call.costUsd, 0);
  }
}
