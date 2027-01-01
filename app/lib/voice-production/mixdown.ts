// Mixing with the Web Audio API. Placement, looping, fades, volume and speed are all done here in
// the browser, so none of them ever costs a generation request.
import type { Timeline, TimelineClip, TrackId } from "./soundscape.ts";

export const MIX_RATE = 44100;
const VOICE_RATE = 24000;

/** Volume over a clip's life as [milliseconds from its start, gain] points. */
export function gainEnvelope(clip: Pick<TimelineClip, "durationMs" | "volume" | "fadeInMs" | "fadeOutMs">) {
  const points: [number, number][] = [[0, clip.fadeInMs ? 0 : clip.volume]];
  if (clip.fadeInMs) points.push([clip.fadeInMs, clip.volume]);
  if (clip.fadeOutMs) points.push([clip.durationMs - clip.fadeOutMs, clip.volume], [clip.durationMs, 0]);
  return points;
}

/** Scales a mix down when its loudest sample would clip. Quiet mixes are left as they are. */
export function protect(channels: Float32Array[], ceiling = 0.98) {
  let peak = 0;
  for (const channel of channels) for (let i = 0; i < channel.length; i++) peak = Math.max(peak, Math.abs(channel[i]!));
  if (peak <= ceiling) return 1;
  const gain = ceiling / peak;
  for (const channel of channels) for (let i = 0; i < channel.length; i++) channel[i]! *= gain;
  return gain;
}

export function toPcm16(channels: Float32Array[]) {
  const frames = channels[0]?.length ?? 0;
  const out = new Int16Array(frames * channels.length);
  for (let c = 0; c < channels.length; c++) {
    const channel = channels[c]!;
    for (let i = 0; i < frames; i++)
      out[i * channels.length + c] = Math.round(Math.max(-1, Math.min(1, channel[i]!)) * 32767);
  }
  return out;
}
export function wavFile(channels: Float32Array[], rate: number) {
  const pcm = toPcm16(channels);
  const header = new DataView(new ArrayBuffer(44));
  const ascii = (at: number, text: string) => Array.from(text).forEach((letter, i) => header.setUint8(at + i, letter.charCodeAt(0)));
  ascii(0, "RIFF");
  header.setUint32(4, 36 + pcm.byteLength, true);
  ascii(8, "WAVEfmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, channels.length, true);
  header.setUint32(24, rate, true);
  header.setUint32(28, rate * channels.length * 2, true);
  header.setUint16(32, channels.length * 2, true);
  header.setUint16(34, 16, true);
  ascii(36, "data");
  header.setUint32(40, pcm.byteLength, true);
  return new Blob([header, pcm], { type: "audio/wav" });
}

// ---- Browser only below ----

/** Decodes a compressed library sound. No AudioContext has to be playing for this. */
export const decodeSound = (bytes: ArrayBuffer) => new OfflineAudioContext(2, 1, MIX_RATE).decodeAudioData(bytes);

/** A recorded line (24 kHz mono 16-bit) as a buffer the mixer can schedule. */
export async function voiceBuffer(pcm: Blob) {
  const samples = new Int16Array(await pcm.arrayBuffer(), 0, pcm.size >> 1);
  const buffer = new AudioBuffer({ length: Math.max(1, samples.length), sampleRate: VOICE_RATE });
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) channel[i] = samples[i]! / 32768;
  return buffer;
}

export interface RenderOptions {
  rate: number;
  channels: 1 | 2;
  /** Only these tracks, for a stem. */
  tracks?: readonly TrackId[];
}
/** `sources` holds a buffer for each voice line ID and library sound ID in the timeline. */
export async function renderTimeline(timeline: Timeline, sources: ReadonlyMap<string, AudioBuffer>, options: RenderOptions) {
  const context = new OfflineAudioContext(options.channels, Math.max(1, Math.ceil((timeline.durationMs / 1000) * options.rate)), options.rate);
  for (const clip of timeline.clips) {
    const buffer = sources.get(clip.lineId ?? clip.assetId ?? "");
    if (!buffer || !clip.durationMs || (options.tracks && !options.tracks.includes(clip.track))) continue;
    const source = new AudioBufferSourceNode(context, { buffer, loop: clip.loop, playbackRate: clip.rate });
    const gain = new GainNode(context, { gain: 0 });
    const start = clip.startMs / 1000;
    for (const [at, value] of gainEnvelope(clip)) {
      if (at === 0) gain.gain.setValueAtTime(value, start);
      else gain.gain.linearRampToValueAtTime(value, start + at / 1000);
    }
    source.connect(gain).connect(context.destination);
    source.start(start);
    source.stop(start + clip.durationMs / 1000);
  }
  const mixed = await context.startRendering();
  const channels = Array.from({ length: mixed.numberOfChannels }, (_, i) => mixed.getChannelData(i));
  protect(channels);
  return { channels, rate: options.rate };
}
