import { execFile } from 'node:child_process';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { Actor, capabilities, StudioRequest, DialogueSegment } from './studio.dto';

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

export async function master(
  path: string,
  input: Buffer,
  a: Actor,
  s: DialogueSegment,
  r: StudioRequest,
) {
  if ((s.trimStartMs + s.trimEndMs) * 48 >= input.length)
    throw new BadRequestException('Trim exceeds recording');
  const ratio = 2 ** (a.pitch / 12);
  const filters = [
    'atrim=start_sample=' +
      s.trimStartMs * 24 +
      ':end_sample=' +
      (input.length / 2 - s.trimEndMs * 24),
    'asetpts=PTS-STARTPTS',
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
    'aresample=24000',
    'alimiter=limit=0.9:level=false:latency=true',
    'afade=t=in:d=0.005',
    'areverse',
    'afade=t=in:d=0.005',
    'areverse',
  ];
  return new Promise<Buffer>((resolve, reject) => {
    const fail = () => reject(new ServiceUnavailableException('Check FFmpeg and trim range'));
    const proc = execFile(
      path,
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
      (err, out) => (err || !out.length ? fail() : resolve(out)),
    );
    proc.stdin?.on('error', fail).end(input);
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
