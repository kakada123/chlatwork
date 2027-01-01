import { execFile } from 'node:child_process';

export const PEAKS = 64;

/** Loudest sample in each of `bars` equal parts, from 0 to 1. */
export function peaksOf(samples: Int16Array, bars = PEAKS) {
  const size = Math.max(1, Math.ceil(samples.length / bars));
  const peaks: number[] = [];
  for (let start = 0; start < samples.length; start += size) {
    let peak = 0;
    for (let i = start; i < Math.min(samples.length, start + size); i++)
      peak = Math.max(peak, Math.abs(samples[i]));
    peaks.push(Math.round((peak / 32768) * 100) / 100);
  }
  return peaks;
}

const RATE = 8000;
/**
 * Length and outline of a compressed file, measured once with FFmpeg when it is stored. Nothing is
 * returned where FFmpeg is missing: the browser measures the file itself when it is first played.
 */
export function measure(ffmpeg: string, bytes: Buffer) {
  return new Promise<{ durationMs: number; peaks: number[] } | undefined>((resolve) => {
    const decoder = execFile(
      ffmpeg,
      ['-v', 'error', '-i', 'pipe:0', '-f', 's16le', '-ac', '1', '-ar', String(RATE), 'pipe:1'],
      // Ten minutes of 8 kHz mono, the longest piece a provider returns.
      { timeout: 20000, maxBuffer: RATE * 2 * 620, encoding: 'buffer' },
      (error, out) => {
        if (error || out.length < 2) return resolve(undefined);
        // A pooled buffer can start at an odd offset, which a 16-bit view cannot.
        const even = out.length - (out.length % 2);
        const samples = new Int16Array(Uint8Array.from(out.subarray(0, even)).buffer);
        resolve({ durationMs: Math.round((samples.length / RATE) * 1000), peaks: peaksOf(samples) });
      },
    );
    decoder.stdin?.on('error', () => resolve(undefined)).end(bytes);
  });
}
