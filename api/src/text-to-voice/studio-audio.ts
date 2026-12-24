import { execFile, type ExecFileException } from 'node:child_process';
import { BadRequestException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Actor, capabilities, StudioRequest, DialogueSegment, Pronunciation } from './studio.dto';

export function chunks(text: string) {
  const units: string[] = [];
  for (const { segment } of new Intl.Segmenter('km', { granularity: 'grapheme' }).segment(text)) {
    if (units.at(-1)?.endsWith('្')) units[units.length - 1] += segment;
    else units.push(segment);
  }
  const words = new Set(
    Array.from(
      new Intl.Segmenter('km', { granularity: 'word' }).segment(text),
      (w) => w.index + w.segment.length,
    ),
  );
  const parts: string[] = [];
  let start = 0,
    offset = 0;
  while (start < units.length) {
    let end = start,
      size = 0,
      sentence = start,
      word = start,
      pos = offset;
    while (end < units.length) {
      const u = units[end];
      size += Array.from(u).length;
      if (size > capabilities.chunkLimit) break;
      end++;
      pos += u.length;
      if (words.has(pos)) word = end;
      if (/[។៕!?\n]/u.test(u) || (u === '.' && !/[០-៩0-9]/u.test(units[end] || ''))) sentence = end;
    }
    if (end === start) throw new BadRequestException('Oversized grapheme');
    const cut =
      end === units.length ? end : sentence > start ? sentence : word > start ? word : end;
    const part = units.slice(start, cut).join('');
    parts.push(part);
    offset += part.length;
    start = cut;
  }
  return parts.filter((p) => p.trim());
}

// Substitutions reach only the synthesized text. The script on screen keeps its original spelling.
export function pronounce(text: string, dictionary: Pronunciation[], limit: number) {
  for (const { word, reading } of dictionary) {
    text = text.replaceAll(word, () => reading);
    if (text.length > limit)
      throw new BadRequestException('Pronunciations make this passage too long');
  }
  return text;
}

function trimRecording(input: Buffer, s: DialogueSegment) {
  if (!input.length || input.length % 2) throw new BadRequestException('Invalid speech recording');
  // 24 kHz mono signed 16-bit PCM has exactly 48 bytes per millisecond.
  const start = s.trimStartMs * 48;
  const end = input.length - s.trimEndMs * 48;
  if (start >= end) throw new BadRequestException('Trim exceeds recording');
  return input.subarray(start, end);
}

// Do not expose process arguments, server paths or raw diagnostics to clients.
function failureReason(error: ExecFileException, stderr: Buffer) {
  if (error.code === 'ENOENT') return 'FFmpeg not found on the API server.';
  if (error.code === 'EACCES') return 'FFmpeg cannot run on the API server.';
  if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')
    return 'Processed clip exceeds the size limit.';
  if (error.killed) return 'FFmpeg processing timed out.';
  if (/No such filter|Option .* not found|Error applying option/i.test(stderr.toString()))
    return 'FFmpeg lacks a required filter or option.';
  return 'FFmpeg could not process the clip.';
}

const logger = new Logger('VoiceStudioAudio');

class EmptyTrim extends ServiceUnavailableException {}
class MasteringFailure extends ServiceUnavailableException {}

// Keep explicit cuts even if the host lacks audio filters. Never request a second paid take.
export async function processTake(
  path: string,
  input: Buffer,
  a: Actor,
  s: DialogueSegment,
  r: StudioRequest,
): Promise<{ pcm: Buffer; warning?: string }> {
  try {
    try {
      return { pcm: await master(path, input, a, s, r) };
    } catch (error) {
      if (!(error instanceof EmptyTrim)) throw error;
      return {
        pcm: await master(path, input, a, s, { ...r, trim: false }),
        warning: 'Silence trimming removed the entire clip. Kept the edges.',
      };
    }
  } catch (error) {
    if (!(error instanceof MasteringFailure)) throw error;
    return {
      pcm: Buffer.from(trimRecording(input, s)),
      warning:
        error.message +
        ' Using original audio with manual cuts only. Speed, pitch and mastering skipped.',
    };
  }
}

export async function master(
  path: string,
  input: Buffer,
  a: Actor,
  s: DialogueSegment,
  r: StudioRequest,
) {
  const pcm = trimRecording(input, s);
  const ratio = 2 ** (a.pitch / 12);
  const filters = [
    // Reverse for trailing trim so interior dramatic pauses survive.
    ...(r.trim
      ? [
          'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-60dB:start_silence=0.08',
          'areverse',
          'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-60dB:start_silence=0.08',
          'areverse',
        ]
      : []),
    ...(a.pitch ? ['asetrate=' + Math.round(24000 * ratio), 'aresample=24000'] : []),
    ...(a.speed !== ratio ? ['atempo=' + a.speed / ratio] : []),
    ...(r.compress ? ['acompressor=threshold=0.2:ratio=1.5:attack=15:release=160'] : []),
    'loudnorm=I=-18:TP=-2:LRA=11',
    // FFmpeg 5.1 (Debian 12) cannot infer the layout after loudnorm and rejects every clip.
    'aformat=channel_layouts=mono',
    'aresample=24000',
    'alimiter=limit=0.9:level=false:latency=true',
    'afade=t=in:d=0.005',
    'areverse',
    'afade=t=in:d=0.005',
    'areverse',
  ];
  return new Promise<Buffer>((resolve, reject) => {
    const proc = execFile(
      path.trim() || 'ffmpeg',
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
        '-af',
        filters.join(','),
        '-f',
        's16le',
        '-ar',
        '24000',
        'pipe:1',
      ],
      { encoding: 'buffer', maxBuffer: 24000000, timeout: 30000 },
      (err, out, stderr) => {
        if (err) {
          // Clients get a generic reason, so keep the actual diagnostic for operators.
          logger.warn(`FFmpeg failed (${err.code ?? err.signal}): ${stderr.toString().slice(0, 500)}`);
          return reject(new MasteringFailure(failureReason(err, stderr)));
        }
        if (!out.length) {
          if (r.trim) return reject(new EmptyTrim('Silence trimming removed the entire clip.'));
          return reject(new MasteringFailure('FFmpeg returned no audio.'));
        }
        resolve(out);
      },
    );
    // An early FFmpeg exit can close stdin first. Let the callback report the actual failure.
    proc.stdin
      ?.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code !== 'EPIPE') reject(new MasteringFailure('FFmpeg input failed.'));
      })
      .end(pcm);
  });
}
export function compareSpeech(expected: string, heard: string) {
  const clean = (v: string) => v.replace(/[\p{P}\s\u200b]/gu, '').toLowerCase();
  const a = clean(expected),
    b = clean(heard);
  if (!a || !b) return 'uncertain';
  if (a === b) return 'text match';
  if (b.includes(a + a)) return 'possible repeat';
  if (b.includes(a)) return 'possible extra speech';
  if (a.includes(b)) return 'possible omission';
  return 'review differences';
}
