import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  clampSeconds,
  requestIdentity,
  type AudioKind,
  type AudioProviderInfo,
  type AudioRequest,
  type GenerationMode,
} from './audio-contract';

/** The provider refused for quota. `retryAt` is the earliest moment worth trying again. */
export class ProviderLimited extends Error {
  constructor(readonly retryAt: number) {
    super('Provider quota reached');
  }
}
/** The provider will never accept this request, so repeating it would only spend quota. */
export class ProviderRejected extends Error {}

export interface ProviderAudio {
  bytes: Buffer;
  mimeType: string;
}

/**
 * One generation service for sound effects, ambience or music. Speech stays with StudioProvider:
 * a speech model asked to imitate a door or a song produces neither.
 */
export abstract class AudioProvider {
  abstract readonly id: string;
  abstract readonly label: string;
  abstract readonly seconds: AudioProviderInfo['seconds'];
  abstract readonly loops: boolean;
  abstract readonly license: string;
  abstract readonly licenseUrl: string;
  abstract readonly standalone: boolean;
  /** False until the deployment has credentials. An unconfigured provider is never offered. */
  abstract configured(): boolean;
  abstract model(kind: AudioKind, mode: GenerationMode): string;
  /** Published list price for the request in US dollars. */
  abstract costUsd(request: AudioRequest, model: string): number;
  abstract generate(request: AudioRequest, model: string, signal: AbortSignal): Promise<ProviderAudio>;

  get kinds() {
    return Object.keys(this.seconds) as AudioKind[];
  }
  info(): AudioProviderInfo {
    return {
      id: this.id,
      label: this.label,
      kinds: this.kinds,
      configured: this.configured(),
      seconds: this.seconds,
      loops: this.loops,
      license: this.license,
      licenseUrl: this.licenseUrl,
      standalone: this.standalone,
    };
  }
}

export const AUDIO_PROVIDERS = Symbol('AUDIO_PROVIDERS');

export interface Resolved {
  provider: AudioProvider;
  model: string;
  request: AudioRequest;
  hash: string;
  costUsd: number;
}

@Injectable()
export class AudioProviders {
  constructor(@Inject(AUDIO_PROVIDERS) private readonly list: AudioProvider[]) {}

  all() {
    return this.list;
  }
  get(id: string) {
    return this.list.find((provider) => provider.id === id);
  }

  /**
   * Fixes everything that decides the sound and its price. The named provider is used when it can
   * make the kind, otherwise the cheapest configured one.
   */
  resolve(input: AudioRequest): Resolved | string {
    const able = this.list.filter(
      (provider) => provider.configured() && provider.kinds.includes(input.kind),
    );
    if (!able.length) return 'No provider is configured for ' + input.kind;
    const priced = able
      .filter((provider) => !input.provider || provider.id === input.provider)
      .map((provider) => {
        const model = provider.model(input.kind, input.mode);
        const request: AudioRequest = {
          ...input,
          prompt: input.prompt.trim(),
          seconds: clampSeconds(input.seconds, provider.seconds[input.kind]!),
          loop: input.loop && provider.loops,
          provider: provider.id,
        };
        return { provider, model, request, costUsd: provider.costUsd(request, model) };
      })
      .sort((a, b) => a.costUsd - b.costUsd);
    const chosen = priced[0];
    if (!chosen) return 'That provider cannot make ' + input.kind;
    const hash = createHash('sha256')
      .update(requestIdentity(chosen.request, chosen.provider.id, chosen.model))
      .digest('hex');
    return { ...chosen, hash };
  }
}
