import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AudioStore } from './audio-store';

export interface ProviderBudget {
  rpm: number;
  rpd: number;
  /** Units a minute: tokens for a text model, generated seconds for audio. 0 means no cap. */
  upm: number;
}
const DAY = 86400000;
export const startOfUtcDay = (now: number) => new Date(Math.floor(now / DAY) * DAY);

/**
 * Decides whether a provider may be called now. Counts come from the stored call log, so a restart
 * or a second API instance cannot spend an allowance twice.
 */
@Injectable()
export class AudioBudget {
  // Reservations in one process are made one at a time, so two workers cannot both take the last slot.
  private line: Promise<unknown> = Promise.resolve();
  constructor(
    private readonly store: AudioStore,
    private readonly config: ConfigService,
  ) {}

  limits(provider: string): ProviderBudget {
    const read = (unit: string, fallback: number) => {
      const value = Number(this.config.get('AUDIO_' + provider.toUpperCase().replace(/-/g, '_') + '_' + unit));
      return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
    };
    // Deliberately below what any paid plan allows. Raise them per deployment.
    return { rpm: read('RPM', 10), rpd: read('RPD', 200), upm: read('UPM', 0) };
  }

  /** The earliest time the provider has room for `units` more, or 0 when it has room now. */
  async waitUntil(provider: string, units: number, now = Date.now()) {
    const { rpm, rpd, upm } = this.limits(provider);
    const blocked = await this.store.blockedUntil(provider, new Date(now));
    if (blocked) return blocked.getTime();
    const day = await this.store.callsSince(provider, startOfUtcDay(now));
    if (day.count >= rpd) return startOfUtcDay(now).getTime() + DAY;
    const minute = await this.store.callsSince(provider, new Date(now - 60000));
    if (minute.count >= rpm || (upm && minute.count && minute.units + units > upm))
      return (minute.oldest?.getTime() ?? now) + 60000;
    return 0;
  }

  /** Records the call before it is made. Returns when to return instead if the budget is used up. */
  reserve(provider: string, userId: string, units: number, costUsd: number) {
    const turn = this.line.then(async (): Promise<{ wait: number } | { call: string }> => {
      const wait = await this.waitUntil(provider, units);
      if (wait) return { wait };
      return { call: await this.store.recordCall({ provider, userId, units, costUsd }) };
    });
    this.line = turn.catch(() => undefined);
    return turn;
  }
  failed(call: string) {
    return this.store.settleCall(call, 'failed');
  }
  limited(call: string, retryAt: number) {
    return this.store.settleCall(call, 'limited', new Date(retryAt));
  }

  async usage(provider: string, now = Date.now()) {
    const limits = this.limits(provider);
    const [minute, day, blocked] = await Promise.all([
      this.store.callsSince(provider, new Date(now - 60000)),
      this.store.callsSince(provider, startOfUtcDay(now)),
      this.store.blockedUntil(provider, new Date(now)),
    ]);
    return {
      id: provider,
      minute: minute.count,
      rpm: limits.rpm,
      day: day.count,
      rpd: limits.rpd,
      ...(blocked ? { blockedUntil: blocked.getTime() } : {}),
    };
  }
}
