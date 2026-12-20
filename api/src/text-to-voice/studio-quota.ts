import { HttpException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

export class GeminiQuotaError extends HttpException {
  constructor(
    readonly retryAt: number,
    readonly kind: 'daily' | 'provider' | 'minute' = 'provider',
  ) {
    super('Gemini quota reached', 429);
  }
}

type RetryInfo = { retryDelay?: string };
export type GeminiFailure = {
  status?: number;
  statusCode?: number;
  name?: string;
  message?: string;
  headers?: Headers;
  error?: { details?: RetryInfo[]; error?: { details?: RetryInfo[] } };
};

// This is the earliest retry time, never a promise that the provider quota resets then.
function retryTime(error: GeminiFailure) {
  const now = Date.now();
  const header = error.headers?.get('retry-after')?.trim();
  const details = error.error?.details ?? error.error?.error?.details;
  const delay = Array.isArray(details) ? details.find((d) => d?.retryDelay)?.retryDelay : undefined;
  const waits = [
    Number(error.headers?.get('retry-after-ms')),
    header && /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header || '') - now,
    delay && /^\d+(?:\.\d+)?s$/.test(delay) ? Number(delay.slice(0, -1)) * 1000 : 0,
  ].filter((ms) => Number.isFinite(ms) && ms > 0);
  return now + (waits.length ? Math.ceil(Math.max(...waits)) : 60000);
}

const pacific = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});
function nextReset(now: number) {
  // The next Pacific midnight is at 07:00 or 08:00 UTC, including DST transition days.
  const today = pacific.format(now);
  const start = Math.floor(now / 86400000) * 86400000;
  for (const hour of [7, 8, 31, 32]) {
    const candidate = start + hour * 3600000;
    if (candidate > now && pacific.format(candidate) !== today) return candidate;
  }
  throw new Error('Invalid Pacific date');
}

// One instance per speech model. Count actual attempts, including retries, never cache hits.
export class ModelQuota {
  private minute: number[] = [];
  private daily = 0;
  private reset = 0;
  private blocked?: GeminiQuotaError;
  private readonly rpm: number;
  private readonly rpd: number;
  constructor(config: ConfigService, model: 'TTS' | 'TRANSCRIBE') {
    const limit = (unit: string, fallback: number) => {
      const value = Number(config.get('VOICE_' + model + '_' + unit));
      return Number.isSafeInteger(value) && value > 0 ? value : fallback;
    };
    this.rpm = limit('RPM', 10);
    this.rpd = limit('RPD', 100);
  }
  reserve() {
    const now = Date.now();
    if (this.blocked && this.blocked.retryAt > now) throw this.blocked;
    if (now >= this.reset) {
      this.reset = nextReset(now);
      this.daily = 0;
    }
    if (this.daily >= this.rpd) throw new GeminiQuotaError(this.reset, 'daily');
    this.minute = this.minute.filter((at) => at > now - 60000);
    if (this.minute.length >= this.rpm)
      throw new GeminiQuotaError(this.minute[0] + 60000, 'minute');
    this.minute.push(now);
    this.daily++;
  }
  rejected(error: GeminiFailure) {
    const daily = /per[ _-]?day|daily[ _-]?quota|\brpd\b/i.test(
      JSON.stringify(error.error ?? {}) + ' ' + (error.message || ''),
    );
    const until = retryTime(error);
    const retryAt = daily ? Math.max(nextReset(Date.now()), until) : until;
    if (!this.blocked || this.blocked.retryAt < retryAt)
      this.blocked = new GeminiQuotaError(retryAt, daily ? 'daily' : 'provider');
    return this.blocked;
  }
}
