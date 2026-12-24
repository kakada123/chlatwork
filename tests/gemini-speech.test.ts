import test from "node:test";
import assert from "node:assert/strict";
import { speechChunks, recording } from "../app/lib/gemini-speech.ts";

test("Khmer lessons, all consonants and mixed scripts retain sequence", () => {
  const sample = "ក។ កា។ ខ។ ខ្លា។ គ។ គោ។ ឃ។ ឃ្មុំ។ ង។ ងា។";
  const alphabet = Array.from("កខគឃងចឆជឈញដឋឌឍណតថទធនបផពភមយរលវសហឡអ").join("។ ");
  for (const [text, n] of [
    [sample, 10],
    [alphabet, 33],
  ] as const) {
    const parts = speechChunks(text, true);
    assert.equal(parts.length, n);
    assert.equal(parts.join(""), text);
  }
  const long = "  ឃ្មុំ។ ១២/០៣/២០២៦ Hello $3.50 ៤០០០៛៕\n".repeat(280);
  assert.ok(long.length > 10000);
  const parts = speechChunks(long, false);
  assert.equal(parts.join(""), long);
  assert.ok(parts.every((p) => Array.from(p).length <= 240));
  for (const cluster of ["ឃ្មុំ", "👨‍👩‍👧", "កា", "ខ្លា"]) {
    const text = "x".repeat(239) + cluster;
    assert.deepEqual(speechChunks(text, false), ["x".repeat(239), cluster]);
  }
});
test("WAV includes exact ordered PCM and 800ms of inserted silence", async () => {
  const audio = recording(
    [new Blob([Uint8Array.of(1, 2)]), new Blob([Uint8Array.of(3, 4)])],
    800,
  );
  const bytes = Buffer.from(await audio.arrayBuffer());
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.readUInt32LE(24), 24000);
  assert.equal(bytes.readUInt32LE(40), 38404);
  assert.deepEqual(
    bytes.subarray(44),
    Buffer.concat([
      Buffer.from([1, 2]),
      Buffer.alloc(38400),
      Buffer.from([3, 4]),
    ]),
  );
});
test("Google GET retains MP3, limits and refuses retired IDs", async () => {
  Object.assign(globalThis, {
    defineEventHandler: (fn: unknown) => fn,
    getQuery: (event: unknown) => event,
    createError: (error: unknown) => error,
    fetch: async () =>
      new Response("mp3", { headers: { "content-type": "audio/mpeg" } }),
  });
  const { default: handle } =
    await import("../server/api/text-to-voice.get.ts");
  const ok = await handle({ text: "កា".repeat(180), download: 1 });
  assert.equal(ok.headers.get("content-type"), "audio/mpeg");
  assert.match(ok.headers.get("content-disposition"), /khmer-default.mp3/);
  await assert.rejects(handle({ text: "កា".repeat(181) }), { statusCode: 413 });
  await assert.rejects(handle({ text: "ក", voice: "khmer-female-nisa" }), {
    statusCode: 400,
  });
});

test("Vue compiles both engines and exposes mobile and desktop layouts with localized controls", async () => {
  const { readFileSync } = await import("node:fs");
  const { parse, compileScript } = await import("vue/compiler-sfc");
  for (const path of [
    "app/pages/tools/text-to-voice.vue",
    "app/components/GeminiSpeech.vue",
  ]) {
    const { descriptor, errors } = parse(readFileSync(path, "utf8"));
    assert.deepEqual(errors, []);
    const script = compileScript(descriptor, {
      id: "speech",
      inlineTemplate: true,
    });
    assert.ok(script.content.includes("audio"));
    if (path.endsWith("GeminiSpeech.vue")) {
      const markup = descriptor.template!.content;
      assert.match(markup, /grid min-w-0.*lg:grid-cols-/);
      assert.match(markup, /flex flex-wrap/);
      assert.match(markup, /dark:bg-/);
      assert.match(markup, /បង្កើតសំឡេង/);
      assert.match(markup, /:download="fileName \+ '\.wav'"/);
      assert.match(markup, /run\('mp3'\)/);
    }
  }
});

test("overlapping MP3 blocks keep only one encoder delay and tail", async () => {
  const { encodeRecording } = await import("../app/lib/gemini-speech.ts");
  const pcm = new Blob([new Uint8Array(7000 * 1152)]);
  let calls = 0;
  const mp3 = await encodeRecording(pcm, async (part) => {
    calls++;
    assert.ok(part.size < 4000000);
    return new Blob([new Uint8Array((part.size / 1152 + 2) * 288)]);
  });
  assert.equal(calls, 3);
  assert.equal(mp3.size, 7002 * 288);
});
