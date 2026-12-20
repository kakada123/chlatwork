import test from "node:test";
import assert from "node:assert/strict";
import { timeline } from "../app/lib/studio-export.ts";
import type { Line } from "../api/src/text-to-voice/studio-contract.ts";
test("SRT uses actual final PCM lengths and preserves pauses after reordering", async () => {
  const lines = ["គ្រូ", "កូន"].map(
    (spokenText) =>
      ({ spokenText, pauseBeforeMs: 50, pauseAfterMs: 100 }) as Line,
  );
  const mix = timeline(lines.reverse(), [
    new Blob([new Uint8Array(48000)]),
    new Blob([new Uint8Array(24000)]),
  ]);
  assert.equal(mix.pcm.size, 1800 * 48);
  assert.deepEqual(
    mix.rows.map((x) => x.startMs),
    [50, 1200],
  );
  assert.match(mix.srt, /00:00:00,050 --> 00:00:01,050\nកូន/);
  assert.equal(mix.rows[1]?.endMs, 1700);
});
