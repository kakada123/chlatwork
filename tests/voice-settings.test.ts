import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { capabilities } from "../api/src/text-to-voice/studio-contract.ts";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const composable = read("app/composables/useVoiceSettings.ts");
const gemini = read("app/components/GeminiSpeech.vue");
const studio = read("app/components/VoiceStudio.vue");

test("Gemini AI and AI Voice Studio share one voice panel and no private option lists", () => {
  for (const source of [gemini, studio]) {
    assert.match(source, /<VoiceSettingsPanel/);
    assert.match(source, /<VoicePronunciations/);
    assert.match(source, /createVoice\(/);
    assert.match(source, /voiceSample\(/);
    assert.doesNotMatch(source, /Iapetus|យុវវ័យ/);
  }
});

test("every age, emotion, style and voice has a Khmer label", () => {
  for (const value of [
    ...capabilities.ages,
    ...capabilities.emotions,
    ...capabilities.styles,
  ])
    assert.match(
      composable,
      new RegExp(`(?:"${value}"|\\b${value}): "[^"]*[\\u1780-\\u17ff]`),
      value,
    );
  for (const id of Object.values(capabilities.voices).flat())
    assert.match(composable, new RegExp(`${id}: \\[".+", ".*[\\u1780-\\u17ff]`), id);
});

test("previews and final audio send the same voice through one request", () => {
  assert.equal(gemini.match(/provider: "gemini"/g)?.length, 1);
  assert.match(gemini, /speak\(voice\.value, queue\[i\]!, signal, take\)/);
  assert.match(gemini, /speak\(speaker, line, signal\)/);
  assert.match(gemini, /actor: \{ \.\.\.speaker/);
  assert.match(gemini, /count\.value > 12000/);
});

test("the voice panel exposes every shared setting and compiles", async () => {
  const { parse, compileScript } = await import("vue/compiler-sfc");
  const names = [
    "VoiceSettingsPanel", "VoiceSelector", "VoiceAdvancedSettings", "VoicePronunciations",
    "VoiceCharacterLibrary", "VoicePlayer",
  ];
  let markup = "";
  for (const name of names) {
    const { descriptor, errors } = parse(read(`app/components/voice/${name}.vue`));
    assert.deepEqual(errors, []);
    markup += descriptor.template!.content;
    assert.doesNotMatch(descriptor.scriptSetup!.content, /\bfetch\(/);
  }
  for (const field of [
    "name", "gender", "ageGroup", "language", "voiceId", "defaultEmotion", "speakingStyle",
    "speed", "pitch", "tone", "accent", "texture", "instructions",
  ])
    assert.match(markup, new RegExp(`v-model(?:\\.number)?="voice\\.${field}"`), field);
  compileScript(parse(read("app/components/VoiceStudio.vue")).descriptor, { id: "studio", inlineTemplate: true });
});
