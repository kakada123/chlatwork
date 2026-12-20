import type { Line } from "../../api/src/text-to-voice/studio-contract";
export function timecode(ms: number) {
  return new Date(ms).toISOString().slice(11, 23).replace(".", ",");
}
export function timeline(lines: Line[], audio: Blob[]) {
  let bytes = 0;
  const parts: BlobPart[] = [];
  const rows = lines.map((line, i) => {
    const pcm = audio[i]!;
    const before = line.pauseBeforeMs * 48,
      after = line.pauseAfterMs * 48;
    parts.push(new Uint8Array(before), pcm, new Uint8Array(after));
    const startMs = Math.round((bytes + before) / 48);
    bytes += before + pcm.size;
    const endMs = Math.round(bytes / 48);
    bytes += after;
    return { ...line, sequence: i + 1, startMs, endMs };
  });
  const srt = rows
    .map((v) =>
      [
        v.sequence,
        timecode(v.startMs) + " --> " + timecode(v.endMs),
        v.spokenText,
      ].join("\n"),
    )
    .join("\n\n");
  return { rows, pcm: new Blob(parts), srt };
}
