import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { capabilities } from "../api/src/text-to-voice/studio-contract.ts";
import {
  approvedPreview,
  characterCategories,
  characterVoice,
  createCustomCharacter,
  filterCharacters,
  findCharacter,
  isPlaceholderName,
  parseLibrary,
  presetProblems,
  previewLine,
  samePreset,
  touchRecent,
  voiceCharacters,
} from "../app/lib/voice-characters.ts";
import { readPreview, writePreview } from "../app/lib/voice-preview-cache.ts";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
// The bounds the API enforces in studio.dto.ts, which the editors mirror in voiceLimits.
const limits = {
  name: 80,
  tone: 40,
  trait: 60,
  instructions: 500,
  speed: { min: 0.7, max: 1.4 },
  pitch: { min: -3, max: 3 },
};
const khmer = /[\u1780-\u17ff]/u;
const byId = (id: string) => voiceCharacters.find((c) => c.id === id)!;

test("the editors use the limits the presets are validated against", () => {
  const composable = read("app/composables/useVoiceSettings.ts");
  const dto = read("api/src/text-to-voice/studio.dto.ts");
  for (const [key, max] of [["name", 80], ["tone", 40], ["trait", 60], ["instructions", 500]])
    assert.match(composable, new RegExp(`${key}: ${max},`));
  assert.match(composable, /speed: \{ min: 0\.7, max: 1\.4,/);
  assert.match(composable, /pitch: \{ min: -3, max: 3,/);
  assert.match(dto, /@Min\(0\.7\) @Max\(1\.4\) speed/);
  assert.match(dto, /@Min\(-3\) @Max\(3\) pitch/);
});

test("the library offers the named originals for every kind of production", () => {
  assert.ok(voiceCharacters.length >= 16);
  for (const name of ["Sokha", "Rotha", "Pu Jek", "Pu Jorm", "Ming Tha", "Nita", "Mimi"])
    assert.ok(voiceCharacters.some((c) => c.name[0] === name), name);
  assert.equal(byId("pu-jek").category, "comedy");
  assert.equal(byId("pu-jorm").category, "horror");
  assert.equal(byId("dana").preset.speakingStyle, "children education");
  for (const category of Object.keys(characterCategories))
    assert.ok(voiceCharacters.some((c) => c.category === category), category);
  for (const label of Object.values(characterCategories)) assert.match(label[1], khmer);
});

test("every character is distinct, bilingual and complete", () => {
  for (const field of ["id", "avatar"] as const)
    assert.equal(new Set(voiceCharacters.map((c) => c[field])).size, voiceCharacters.length, field);
  for (const index of [0, 1])
    assert.equal(new Set(voiceCharacters.map((c) => c.name[index])).size, voiceCharacters.length);
  for (const c of voiceCharacters) {
    assert.match(c.id, /^[a-z-]+$/);
    assert.ok(c.name[0].length <= limits.name && c.name[1].length <= limits.name, c.id);
    for (const pair of [c.name, c.personality, ...c.tags]) {
      assert.ok(pair[0].trim() && !khmer.test(pair[0]), c.id);
      assert.match(pair[1], khmer, c.id);
    }
    assert.ok(c.tags.length, c.id);
    assert.match(c.sample, khmer, c.id);
    // One preview is a single speech request.
    assert.ok(Array.from(c.sample).length <= 240, c.id);
    if (c.preview) {
      assert.match(c.preview, /^\/voice-previews\/[\w-]+\.(?:wav|mp3)$/);
      assert.ok(existsSync(new URL(`../public${c.preview}`, import.meta.url)), c.preview);
    }
  }
});

test("every preset uses only values the API accepts", () => {
  const voices = [...capabilities.voices.male, ...capabilities.voices.female];
  for (const c of voiceCharacters) {
    assert.deepEqual(presetProblems(c.preset, limits), [], c.id);
    // A character names its real gender, so its base voice comes from the matching list.
    assert.ok(capabilities.voices[c.preset.gender as "male" | "female"].includes(c.preset.voiceId), c.id);
    // Values sit on the sliders' steps, so opening Advanced settings never shifts them.
    assert.ok(Number.isInteger(Math.round(c.preset.speed * 2000) / 100), c.id);
    assert.ok(Number.isInteger(c.preset.pitch * 2), c.id);
    assert.ok(c.preset.tone && c.preset.instructions, c.id);
  }
  // Characters outnumber base voices, and no two are the same performance.
  assert.ok(voiceCharacters.length > voices.length);
  for (const voice of voices)
    assert.ok(voiceCharacters.some((c) => c.preset.voiceId === voice), voice);
  for (const [i, a] of voiceCharacters.entries())
    for (const b of voiceCharacters.slice(i + 1))
      assert.ok(!samePreset(a.preset, b.preset), `${a.id} = ${b.id}`);
});

test("invalid values are reported by field", () => {
  const { preset } = byId("sokha");
  assert.deepEqual(presetProblems({ ...preset, voiceId: "Kore" }, limits), ["voiceId"]);
  assert.deepEqual(
    presetProblems({ ...preset, ageGroup: "ancient", speed: 2, tone: "x".repeat(41) }, limits),
    ["ageGroup", "tone", "speed"],
  );
  assert.deepEqual(presetProblems({ ...preset, gender: "any", voiceId: "Kore" }, limits), []);
});

test("choosing a character copies its preset and leaves the registry untouched", () => {
  const sokha = byId("sokha");
  const before = JSON.stringify(voiceCharacters);
  const voice = { id: "speaker", ...characterVoice(sokha, true) };
  assert.equal(voice.name, "សុខា");
  assert.equal(findCharacter(voice, voiceCharacters), sokha);
  voice.speed = 1.2;
  voice.instructions = "Faster.";
  assert.equal(JSON.stringify(voiceCharacters), before);
  // A customized voice is still recognised by name, and no longer counts as the reviewed preset.
  assert.equal(findCharacter(voice, voiceCharacters), sokha);
  assert.ok(!samePreset(voice, sokha.preset));
  assert.equal(findCharacter({ ...voice, name: "Me" }, voiceCharacters), undefined);
  assert.equal(approvedPreview(voice, { ...sokha, preview: "/voice-previews/sokha.wav" }), undefined);
  assert.equal(
    approvedPreview(sokha.preset, { ...sokha, preview: "/voice-previews/sokha.wav" }),
    "/voice-previews/sokha.wav",
  );
});

test("names from the user or the script survive casting, placeholders do not", () => {
  for (const name of ["", "Narrator", "Actor 3", "Pu Jek", "ពូជេក"])
    assert.ok(isPlaceholderName(name, voiceCharacters), name);
  for (const name of ["ម៉ាក់", "Grandfather", "Actor"])
    assert.ok(!isPlaceholderName(name, voiceCharacters), name);
});

test("previews use the character's line only where it can be spoken", () => {
  const jek = byId("pu-jek");
  assert.equal(previewLine({ language: "km" }, jek, "sample"), jek.sample);
  assert.equal(previewLine({ language: "en" }, jek, "sample"), "sample");
  assert.equal(previewLine({ language: "km" }, undefined, "sample"), "sample");
});

test("search, categories, favourites and recently used narrow the list", () => {
  const library = { favorites: ["bopha"], recent: ["vichet", "mimi"] };
  const ids = (filter: Parameters<typeof filterCharacters>[2], query = "") =>
    filterCharacters(voiceCharacters, library, filter, query).map((c) => c.id);
  assert.deepEqual(ids("all").slice(0, 4), ["bopha", "vichet", "mimi", "sokha"]);
  assert.equal(ids("all").length, voiceCharacters.length);
  assert.deepEqual(ids("favorites"), ["bopha"]);
  assert.deepEqual(ids("recent"), ["vichet", "mimi"]);
  assert.deepEqual(ids("horror"), ["pu-jorm", "ta-sao", "chantha"]);
  assert.deepEqual(ids("all", "ពូជេក"), ["pu-jek"]);
  assert.deepEqual(ids("all", " GHOST "), ["pu-jorm"]);
  assert.ok(ids("all", "charon").every((id) => byId(id).preset.voiceId === "Charon"));
  assert.deepEqual(ids("comedy", "news"), []);
  assert.deepEqual(touchRecent(["a", "b", "c", "d", "e", "f"], "c"), ["c", "a", "b", "d", "e", "f"]);
  assert.equal(touchRecent(["a", "b", "c", "d", "e", "f"], "g").length, 6);
});

test("own characters are saved from the current voice and checked when restored", () => {
  const voice = { id: "x", ...characterVoice(byId("nita"), false), speed: 1.2 };
  const mine = createCustomCharacter("1a-2b", { name: " Shop Girl ", personality: "", category: "advertisement" }, voice);
  assert.equal(mine.id, "custom-1a-2b");
  assert.equal(mine.avatar, "S");
  assert.ok(!("id" in mine.preset) && !("name" in mine.preset));
  assert.equal(mine.preset.speed, 1.2);
  assert.deepEqual(filterCharacters([mine, ...voiceCharacters], { favorites: [], recent: [] }, "mine", ""), [mine]);

  const stored = JSON.stringify({
    favorites: ["sokha", 7, "sokha"],
    recent: ["a", "b", "c", "d", "e", "f", "g"],
    custom: [
      mine,
      mine,
      { ...mine, id: "custom-bad", preset: { ...mine.preset, voiceId: "Nobody" } },
      { ...mine, id: "sokha" },
      { ...mine, id: "custom-long", name: ["x".repeat(81)] },
      { ...mine, id: "custom-cat", category: "__proto__" },
      null,
    ],
  });
  const library = parseLibrary(stored, limits);
  assert.deepEqual(library.favorites, ["sokha"]);
  assert.equal(library.recent.length, 6);
  assert.deepEqual(library.custom, [mine]);
  for (const broken of [null, "", "{", "[]", "null", '{"custom":{}}'])
    assert.deepEqual(parseLibrary(broken, limits), { favorites: [], recent: [], custom: [] });
});

test("a preview heard once is replayed without another request", async () => {
  const sound = [byId("sokha").preset, [], "សួស្តី"];
  assert.equal(await readPreview(sound), undefined);
  const pcm = new Blob([new Uint8Array(4)]);
  await writePreview(sound, pcm);
  assert.equal(await readPreview(structuredClone(sound)), pcm);
  assert.equal(await readPreview([{ ...byId("sokha").preset, speed: 1.1 }, [], "សួស្តី"]), undefined);
});

test("both editors cast characters through the shared panel and cache their previews", () => {
  const panel = read("app/components/voice/VoiceSettingsPanel.vue");
  assert.match(panel, /<VoiceCharacterLibrary/);
  // Characters lead, the four everyday controls follow, and everything else is under Advanced settings.
  const order = ["<VoiceCharacterLibrary", "<VoiceSelector", "voice.speed", "<template #manual>", "voice.ageGroup"];
  assert.deepEqual([...order].sort((a, b) => panel.indexOf(a) - panel.indexOf(b)), order);
  assert.ok(order.every((part) => panel.includes(part)));
  assert.match(read("app/components/voice/VoiceAdvancedSettings.vue"), /<slot name="manual" \/>/);
  for (const path of ["app/components/GeminiSpeech.vue", "app/components/VoiceStudio.vue"]) {
    const source = read(path);
    assert.match(source, /voiceOf\(defaultCharacter\)/);
    assert.match(source, /approvedPreview\(/);
    assert.match(source, /await readPreview\(sound\)/);
    assert.match(source, /writePreview\(sound, pcm\)/);
    assert.doesNotMatch(source, /Pu Jek|ពូជេក/);
  }
});

test("the waveform shows the real loudness of the recording", async () => {
  const { clock, waveformPeaks } = await import("../app/lib/voice-waveform.ts");
  const samples = new Int16Array(400);
  samples.fill(1000, 100, 200);
  samples.fill(-4000, 300, 400);
  assert.deepEqual(waveformPeaks(samples, 4), [0, 0.25, 0, 1]);
  assert.deepEqual(waveformPeaks(new Int16Array(0), 3), [0, 0, 0]);
  assert.equal(clock(83.9), "1:23");
  assert.equal(clock(Number.NaN), "0:00");
});
