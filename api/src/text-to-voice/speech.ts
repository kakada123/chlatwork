import { GeminiQuotaError, ModelQuota, type GeminiFailure } from './studio-quota';
import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  GatewayTimeoutException,
  Header,
  HttpCode,
  HttpException,
  Injectable,
  Post,
  Res,
  ServiceUnavailableException,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { GoogleGenAI } from '@google/genai';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Matches,
  ValidateNested,
} from 'class-validator';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { configuredAiKey, useGemini } from '../config/ai-provider';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentAuthUser } from '../auth/current-user.decorator';
import type { CurrentUser } from '../auth/types';
import {
  Actor,
  DialogueSegment,
  Pronunciation,
  StudioRequest,
  voiceMatchesGender,
} from './studio.dto';
import { chunks, processTake, pronounce } from './studio-audio';
import { buildVoiceInstructions, pronunciation } from './voice-instructions';

const styles = {
  natural: 'Conversational narration with natural breathing and phrasing.',
  friendly: 'Welcoming and approachable, like a close friend.',
  professional: 'Polished, articulate and measured.',
  storytelling: 'Engaging narrative with expressive phrasing and dramatic pauses.',
  'children-education': `You are a warm, friendly Cambodian kindergarten teacher
teaching children aged 3–6 years.

Speak in natural native Cambodian Khmer with clear pronunciation.

Use a cheerful, playful, encouraging voice.
Speak slowly enough for children to repeat after you.

Pronounce every Khmer consonant and example word clearly.
Pause naturally between each letter and example word.

Read only the exact provided text.
Do not introduce yourself.
Do not explain the content.
Do not add extra words.
Do not translate or modify the original text.`,
  news: 'Neutral, precise news presenter with clear transitions.',
  advertisement: 'Persuasive advertising delivery with lively emphasis.',
  emotional: 'Heartfelt and expressive.',
  calm: 'Soft and soothing with relaxed breathing.',
  energetic: 'Animated and enthusiastic with rhythmic emphasis.',
};
const voices = ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir', 'Leda', 'Aoede', 'Iapetus'];
export class SpeechRequest {
  @IsIn(['gemini']) provider: 'gemini';
  @IsIn(['km', 'en']) lang: 'km' | 'en';
  @IsString() @Matches(/\S/) @MaxLength(240) text: string;
  @IsIn(voices) voice = 'Kore';
  @IsIn(Object.keys(styles)) style: keyof typeof styles = 'natural';
  @IsNumber() @Min(0.7) @Max(1.4) speed = 1;
  @IsInt() @Min(0) @Max(3000) pauseDuration = 0;
  @IsString() @MaxLength(40) tone = '';
  @IsString() @MaxLength(40) emotion = '';
  @IsString() @MaxLength(500) instructions = '';
  @IsIn(['pcm', 'wav', 'mp3']) format: 'pcm' | 'wav' | 'mp3' = 'wav';
  @IsString() @MaxLength(40) take = '';
  // Voice settings shared with AI Voice Studio. When present they replace the older
  // lang, voice, style, speed, tone, emotion and instructions fields above.
  @IsOptional() @ValidateNested() @Type(() => Actor) actor?: Actor;
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => Pronunciation)
  dictionary: Pronunciation[] = [];
}

export function direction(r: SpeechRequest) {
  return [
    styles[r.style],
    pronunciation(r.lang),
    'Keep all languages, numbers and punctuation as supplied. Read the transcript verbatim without additions or translation.',
    'Speaking rate: ' + r.speed + ' times normal.',
    r.pauseDuration && 'Pause about ' + r.pauseDuration + ' ms between sentences.',
    r.tone && 'Tone: ' + r.tone,
    r.emotion && 'Emotion: ' + r.emotion,
    r.instructions && 'Delivery only: ' + r.instructions,
  ]
    .filter(Boolean)
    .join('\n');
}

@Injectable()
export class SpeechService {
  private readonly quota: ModelQuota;
  constructor(private readonly config: ConfigService) {
    this.quota = new ModelQuota(config, 'TTS');
  }
  private cache = new Map<string, { until: number; pcm: Buffer }>();
  private pending = new Map<string, Promise<Buffer>>();
  private usage = new Map<string, number>();
  private day = 0;

  /** Renders one passage the way AI Voice Studio renders a line, for previews and final audio alike. */
  async perform(user: string, r: SpeechRequest): Promise<{ pcm: Buffer; warning?: string }> {
    const actor = r.actor;
    if (!actor) return { pcm: await this.generate(user, r) };
    if (!voiceMatchesGender(actor)) throw new BadRequestException('Check actor voices');
    const style = buildVoiceInstructions(actor);
    const takes: Buffer[] = [];
    // Readings can lengthen a passage. The cap keeps one request to a few provider calls.
    for (const text of chunks(pronounce(r.text, r.dictionary, 1000)))
      takes.push(
        await this.generate(
          user,
          { ...r, lang: actor.language, voice: actor.voiceId, text },
          style,
        ),
      );
    return processTake(
      this.config.get<string>('FFMPEG_PATH') || 'ffmpeg',
      Buffer.concat(takes),
      actor,
      new DialogueSegment(),
      new StudioRequest(),
    );
  }

  async generate(user: string, r: SpeechRequest, style = direction(r)) {
    const key = configuredAiKey(this.config, 'GEMINI_API_KEY');
    const model = this.config.get<string>('GEMINI_TTS_MODEL')?.trim() || 'gemini-3.8-flash-tts';
    if (
      !key ||
      !useGemini(this.config) ||
      !['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'].includes(model)
    )
      throw new ServiceUnavailableException('Speech unavailable');
    const id = createHash('sha256')
      .update(JSON.stringify([user, model, r.voice, style, r.text, r.take]))
      .digest('hex');
    const now = Date.now();
    for (const [k, v] of this.cache) if (v.until <= now) this.cache.delete(k);
    const cached = this.cache.get(id)?.pcm || this.pending.get(id);
    if (cached) return cached;

    const day = Math.floor(now / 86400000);
    if (day !== this.day) {
      this.day = day;
      this.usage.clear();
    }
    const limit = Number(this.config.get('GEMINI_TTS_DAILY_CHARS') ?? 30000);
    const chars = Array.from(r.text).length;
    const count = (this.usage.get(user) || 0) + chars;
    if (!Number.isSafeInteger(limit) || count > limit || this.pending.size >= 8)
      throw new HttpException('Speech limit reached', 429);
    // Reserve before yielding so parallel misses cannot exceed this instance's budget.
    this.usage.set(user, count);
    const job = this.synthesize(key, model, r, style);
    this.pending.set(id, job);
    try {
      const pcm = await job;
      if (this.cache.size >= 32) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(id, { until: Date.now() + 600000, pcm });
      return pcm;
    } catch (error) {
      // A rejected quota request produced no speech. Release only this reservation.
      if (error instanceof GeminiQuotaError && this.day === day)
        this.usage.set(user, Math.max(0, (this.usage.get(user) || 0) - chars));
      throw error;
    } finally {
      this.pending.delete(id);
    }
  }

  private async synthesize(key: string, model: string, r: SpeechRequest, style: string) {
    const client = new GoogleGenAI({
      apiKey: key,
      httpOptions: { apiVersion: 'v1beta' },
    });
    const deadline = Date.now() + 45000;
    for (let attempt = 0; ; attempt++) {
      this.quota.reserve();
      try {
        const result = await client.interactions.create(
          {
            model,
            store: false,
            input: r.text,
            response_format: {
              type: 'audio',
              mime_type: 'audio/l16',
              sample_rate: 24000,
            },
            generation_config: { speech_config: [{ voice: r.voice }] },
          },
          {
            // Installed SDK predates the speech_metadata annotation union.
            extra_body: {
              input: [
                {
                  type: 'user_input',
                  content: [
                    {
                      type: 'text',
                      text: r.text,
                      annotations: [{ type: 'speech_metadata', style }],
                    },
                  ],
                },
              ],
            },
            timeout_ms: Math.max(1, deadline - Date.now()),
            retries: { strategy: 'none' },
          },
        );
        if (
          !('status' in result) ||
          result.status !== 'completed' ||
          !result.output_audio?.data ||
          result.output_audio.mime_type?.split(';')[0]?.toLowerCase() !== 'audio/l16'
        )
          throw new BadGatewayException();
        const pcm = Buffer.from(result.output_audio.data, 'base64');
        if (!pcm.length || pcm.length % 2 || pcm.length > 4000000)
          throw new BadGatewayException('Split this passage into shorter parts');
        return pcm;
      } catch (e) {
        if (e instanceof HttpException) throw e;
        const error = e as GeminiFailure;
        const status = error.status ?? error.statusCode;
        if (status === 429) {
          throw this.quota.rejected(error);
        }
        if (
          status === 408 ||
          status === 504 ||
          /timeout|abort/i.test(error.name || '') ||
          Date.now() >= deadline
        )
          throw new GatewayTimeoutException();
        if (status === 400) throw new BadRequestException('Speech request rejected');
        if (
          attempt >= 2 ||
          Date.now() + 1500 >= deadline ||
          !(status && [500, 502, 503].includes(status))
        )
          throw new BadGatewayException();
        await delay(350 * 2 ** attempt);
      }
    }
  }

  private encoders = 0;

  async mp3(pcm: Buffer) {
    if (!pcm?.length || pcm.length % 2 || pcm.length > 4000000) throw new BadRequestException();
    if (this.encoders >= 3) throw new HttpException('Encoder busy', 429);
    this.encoders++;
    try {
      return await new Promise<Buffer>((resolve, reject) => {
        const encoder = execFile(
          this.config.get<string>('FFMPEG_PATH')?.trim() || 'ffmpeg',
          [
            '-v',
            'error',
            '-f',
            's16le',
            '-ar',
            '24000',
            '-ac',
            '1',
            '-i',
            'pipe:0',
            '-c:a',
            'libmp3lame',
            '-b:a',
            '96k',
            // Independent frames allow safe trimming at overlapping export boundaries.
          '-reservoir',
          '0',
          '-write_xing',
            '0',
            '-id3v2_version',
            '0',
            '-f',
            'mp3',
            'pipe:1',
          ],
          { timeout: 15000, maxBuffer: 2000000, encoding: 'buffer' },
          (err, out) =>
            err || !out.length
              ? reject(new ServiceUnavailableException('Encoder unavailable'))
              : resolve(out),
        );
        encoder.stdin?.on('error', () => reject(new ServiceUnavailableException())).end(pcm);
      });
    } finally {
      this.encoders--;
    }
  }
}

export function wav(pcm: Buffer) {
  const header = Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(pcm.length + 36, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

@Controller('text-to-voice')
@UseGuards(JwtAuthGuard)
export class SpeechController {
  constructor(private readonly service: SpeechService) {}
  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async generate(
    @CurrentAuthUser() user: CurrentUser,
    @Body() request: SpeechRequest,
    @Res({ passthrough: true }) response: { setHeader(name: string, value: string): unknown },
  ) {
    const { pcm, warning } = await this.service.perform(user.id, request);
    // The body is raw audio, so a skipped speed or pitch change is reported beside it.
    if (warning) response.setHeader('X-Speech-Warning', 'unprocessed');
    if (request.format === 'mp3')
      return new StreamableFile(await this.service.mp3(pcm), {
        type: 'audio/mpeg',
      });
    return new StreamableFile(request.format === 'pcm' ? pcm : wav(pcm), {
      type: request.format === 'pcm' ? 'application/octet-stream' : 'audio/wav',
    });
  }
  @Post('encode')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @UseInterceptors(
    FileInterceptor('pcm', {
      limits: { fileSize: 4000000, files: 1, fields: 0 },
    }),
  )
  async encode(@UploadedFile() file: { buffer: Buffer }) {
    return new StreamableFile(await this.service.mp3(file?.buffer), {
      type: 'audio/mpeg',
    });
  }
}
