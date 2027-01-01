import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { configuredAiKey, useGemini } from '../config/ai-provider';
import type { AudioKind, AudioRequest, GenerationMode } from './audio-contract';
import { AudioProvider, ProviderLimited, ProviderRejected, type ProviderAudio } from './audio-provider';

const key = (config: ConfigService, name: string) => {
  const value = config.get<string>(name)?.trim();
  return value && !/^(dummy_|replace_)/i.test(value) ? value : null;
};
const price = (config: ConfigService, name: string, fallback: number) => {
  const value = Number(config.get(name));
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};
/** Neither provider documents a Retry-After header, so the wait is ours unless one is sent. */
function retryAt(response: Response, fallbackMs: number) {
  const seconds = Number(response.headers.get('retry-after'));
  return Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : fallbackMs);
}
const nextUtcDay = () => (Math.floor(Date.now() / 86400000) + 1) * 86400000;

/**
 * ElevenLabs sound effects and Eleven Music. Checked against the API reference on 2026-12-31:
 * POST /v1/sound-generation and POST /v1/music, both answering with the audio file itself.
 */
@Injectable()
export class ElevenLabsAudioProvider extends AudioProvider {
  readonly id = 'elevenlabs';
  readonly label = 'ElevenLabs';
  // The Music API is for paid plans only, so it is offered only when the deployment says so.
  get seconds() {
    const effect = { min: 0.5, max: 30 };
    return {
      sfx: effect,
      ambience: effect,
      ...(String(this.config.get('ELEVENLABS_MUSIC_ENABLED')).toLowerCase() === 'true'
        ? { music: { min: 3, max: 300 } }
        : {}),
    };
  }
  readonly loops = true;
  readonly license =
    'ElevenLabs paid plan: royalty-free in a finished production, not as isolated files or a library.';
  readonly licenseUrl = 'https://elevenlabs.io/creative-terms';
  readonly standalone = false;

  constructor(private readonly config: ConfigService) {
    super();
  }
  configured() {
    return !!key(this.config, 'ELEVENLABS_API_KEY');
  }
  model(kind: AudioKind, _mode: GenerationMode) {
    return kind === 'music'
      ? this.config.get<string>('ELEVENLABS_MUSIC_MODEL')?.trim() || 'music_v2_5'
      : this.config.get<string>('ELEVENLABS_SFX_MODEL')?.trim() || 'eleven_text_to_sound_v3';
  }
  costUsd(request: AudioRequest) {
    const perMinute =
      request.kind === 'music'
        ? price(this.config, 'ELEVENLABS_MUSIC_USD_PER_MINUTE', 0.15)
        : price(this.config, 'ELEVENLABS_SFX_USD_PER_MINUTE', 0.12);
    return (request.seconds / 60) * perMinute;
  }
  async generate(request: AudioRequest, model: string, signal: AbortSignal): Promise<ProviderAudio> {
    const music = request.kind === 'music';
    const response = await fetch(
      'https://api.elevenlabs.io/v1/' + (music ? 'music' : 'sound-generation') + '?output_format=mp3_44100_128',
      {
        method: 'POST',
        signal,
        headers: { 'xi-api-key': key(this.config, 'ELEVENLABS_API_KEY')!, 'Content-Type': 'application/json' },
        body: JSON.stringify(
          music
            ? {
                prompt: request.prompt,
                music_length_ms: Math.round(request.seconds * 1000),
                model_id: model,
                // A bed under dialogue must not sing over it.
                force_instrumental: true,
              }
            : {
                text: request.prompt,
                duration_seconds: request.seconds,
                loop: request.loop,
                model_id: model,
                // A different variation of one prompt is a looser reading of it.
                prompt_influence: request.variation ? 0.2 : 0.3,
              },
        ),
      },
    );
    if (response.ok) return { bytes: Buffer.from(await response.arrayBuffer()), mimeType: 'audio/mpeg' };
    const detail = ((await response.json().catch(() => null)) as { detail?: { code?: string; status?: string } } | null)
      ?.detail;
    const code = (!Array.isArray(detail) && (detail?.code || detail?.status)) || '';
    // Out of credits (402) and the daily cap do not clear in a minute. Come back tomorrow.
    if (response.status === 402 || code === 'daily_generation_limit_reached')
      throw new ProviderLimited(nextUtcDay());
    if (response.status === 429) throw new ProviderLimited(retryAt(response, 30000));
    if (response.status === 401 || response.status === 403)
      throw new ProviderRejected('The sound provider refused this account or plan');
    if (response.status === 400 || response.status === 422)
      throw new ProviderRejected(
        code === 'bad_prompt' ? 'The prompt was refused. Describe the sound without names.' : 'The sound request was refused',
      );
    throw new Error('ElevenLabs ' + response.status);
  }
}

type Interaction = {
  steps?: { type?: string; content?: { type?: string; data?: string; mime_type?: string }[] }[];
  error?: { code?: string };
};

/**
 * Lyria music through the Gemini API key the deployment already has. Checked against
 * ai.google.dev/gemini-api/docs/music-generation on 2026-12-31. Google has no sound effect model.
 */
@Injectable()
export class LyriaAudioProvider extends AudioProvider {
  readonly id = 'lyria';
  readonly label = 'Google Lyria';
  // The clip model always returns 30 seconds. Anything shorter is cut locally.
  readonly seconds = { music: { min: 30, max: 30 } };
  readonly loops = false;
  readonly license = 'Google does not claim the output. It carries a SynthID watermark. Say it is AI-generated.';
  readonly licenseUrl = 'https://ai.google.dev/gemini-api/terms';
  readonly standalone = true;

  constructor(private readonly config: ConfigService) {
    super();
  }
  configured() {
    // Lyria has no free tier, so the key alone does not mean it may be billed.
    return (
      String(this.config.get('LYRIA_ENABLED')).toLowerCase() === 'true' &&
      useGemini(this.config) &&
      !!configuredAiKey(this.config, 'GEMINI_API_KEY')
    );
  }
  model() {
    return this.config.get<string>('LYRIA_MODEL')?.trim() || 'lyria-3-clip-preview';
  }
  costUsd() {
    return price(this.config, 'LYRIA_USD_PER_CLIP', 0.04);
  }
  async generate(request: AudioRequest, model: string, signal: AbortSignal): Promise<ProviderAudio> {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'Api-Revision': '2026-05-20',
        'x-goog-api-key': configuredAiKey(this.config, 'GEMINI_API_KEY')!,
      },
      // Lyria has no instrumental switch. The docs ask for it in the prompt.
      body: JSON.stringify({ model, input: request.prompt + '. Instrumental only, no vocals.' }),
    });
    const body = (await response.json().catch(() => null)) as Interaction | null;
    if (response.status === 429) throw new ProviderLimited(retryAt(response, 60000));
    if (response.status === 400) throw new ProviderRejected('The music prompt was refused');
    if (response.status === 401 || response.status === 403)
      throw new ProviderRejected('The music provider refused this account');
    const audio = body?.steps
      ?.filter((step) => step.type === 'model_output')
      .flatMap((step) => step.content ?? [])
      .find((part) => part.type === 'audio' && part.data);
    if (!response.ok || !audio?.data) throw new Error('Lyria ' + response.status);
    return { bytes: Buffer.from(audio.data, 'base64'), mimeType: audio.mime_type || 'audio/mpeg' };
  }
}
