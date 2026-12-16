// Khmer coeng links the following consonant even on older ICU versions.
export function speechChunks(text: string, separate: boolean) {
  const units: string[] = [];
  for (const { segment } of new Intl.Segmenter("km", {
    granularity: "grapheme",
  }).segment(text)) {
    if (units.at(-1)?.endsWith("្")) units[units.length - 1] += segment;
    else units.push(segment);
  }
  const chunks: string[] = [];
  let start = 0;
  while (start < units.length) {
    let end = start,
      sentence = start,
      word = start,
      size = 0;
    while (end < units.length) {
      const unit = units[end]!;
      size += Array.from(unit).length;
      if (size > 240) break;
      end++;
      if (/\s/u.test(unit)) word = end;
      if (
        /[។៕!?\n]/u.test(unit) ||
        (unit === "." && !/\d/u.test(units[end] || ""))
      ) {
        sentence = end;
        if (separate) break;
      }
    }
    if (end === start) throw new RangeError("Oversized cluster");
    const cut =
      end === units.length
        ? end
        : sentence > start
          ? sentence
          : word > start
            ? word
            : end;
    chunks.push(units.slice(start, cut).join(""));
    start = cut;
  }
  return chunks;
}

export function recording(parts: Blob[], pause: number) {
  const silence = new Uint8Array(pause * 48);
  const pcm = new Blob(
    parts.flatMap((part, i) => (i ? [silence, part] : [part])),
  );
  const header = new DataView(new ArrayBuffer(44));
  const label = (offset: number, value: string) =>
    new Uint8Array(header.buffer, offset, value.length).set(
      new TextEncoder().encode(value),
    );
  label(0, "RIFF");
  header.setUint32(4, 36 + pcm.size, true);
  label(8, "WAVEfmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, 24000, true);
  header.setUint32(28, 48000, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  label(36, "data");
  header.setUint32(40, pcm.size, true);
  return new Blob([header.buffer, pcm], { type: "audio/wav" });
}

// 24 kHz MPEG-2 Layer III at 96 kbps has 576 samples and 288 bytes per frame.
// Include context on both sides so encoder delay and padding occur only once.
export async function encodeRecording(
  pcm: Blob,
  encode: (part: Blob) => Promise<Blob>,
) {
  const inputFrame = 576 * 2,
    outputFrame = 288,
    block = 3300,
    overlap = 12;
  const frames = Math.ceil(pcm.size / inputFrame);
  const pieces: Blob[] = [];
  for (let i = 0; i < frames; i += block) {
    const first = Math.max(0, i - overlap);
    const last = Math.min(frames, i + block + overlap);
    const encoded = await encode(
      pcm.slice(first * inputFrame, last * inputFrame),
    );
    if (
      encoded.size % outputFrame ||
      encoded.size < (last - first) * outputFrame
    )
      throw new Error("Invalid MP3 frame size");
    // End the previous block at the same encoded frame where the next starts.
    pieces.push(
      encoded.slice(
        (i - first) * outputFrame,
        i + block >= frames ? undefined : (i + block - first) * outputFrame,
      ),
    );
  }
  return new Blob(pieces, { type: "audio/mpeg" });
}
