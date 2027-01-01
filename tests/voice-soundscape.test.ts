import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { modeSeconds, requestIdentity, type PlanScene } from "../api/src/audio-studio/audio-contract.ts";
import { mixScenes } from "../app/lib/voice-production/export.ts";
import { gainEnvelope, protect, toPcm16, wavFile } from "../app/lib/voice-production/mixdown.ts";
import {
  addTake, allScenes, createLine, createMember, createScene, hash, lineKey, parseProject, portableProject, type Project,
} from "../app/lib/voice-production/project.ts";
import {
  CueHistory, adoptAsset, allCues, applyPlan, buildTimeline, createCue, cueKey, cueRequest, cueState, pendingCues,
  planInput, scenesToPlan, timelineFile,
} from "../app/lib/voice-production/soundscape.ts";
import { blankProject } from "../app/lib/voice-production/templates.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const asset = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Two scenes of two recorded one-second lines each. */
function story() {
  const project = blankProject("me", "story", false);
  project.cast = [createMember({ name: "Sokha" })];
  const first = allScenes(project)[0]!;
  const second = createScene("Scene 2");
  project.chapters[0]!.scenes.push(second);
  const audio = new Map<string, Blob>();
  for (const [scene, words] of [[first, ["ទ្វារបើក", "ភ្លៀងធ្លាក់"]], [second, ["ចូលមក", "អរគុណ"]]] as const)
    for (const text of words) {
      const line = createLine(project, project.cast[0]!.id, { text });
      scene.lines.push(line);
      addTake(line, { id: line.id, audio: line.id, key: lineKey(project, line), at: 1, bytes: 48000 });
      audio.set(line.id, new Blob([new Int16Array(24000).fill(900)]));
    }
  return { project, first, second, audio };
}
const plan = (project: Project): PlanScene[] =>
  allScenes(project).map((scene) => ({
    id: scene.id,
    cues: [
      { kind: "ambience", label: "ភ្លៀង", prompt: "Steady rain on a tin roof", lineId: "", offsetMs: 0, seconds: 12, volume: 0.25 },
      { kind: "sfx", label: "ទ្វារ", prompt: "Old wooden door creaks", lineId: scene.lines[0]!.id, offsetMs: -300, seconds: 2, volume: 0.8 },
    ],
  }));

test("a cue is generated once and only what decides its sound makes it out of date", () => {
  const cue = createCue("sfx", "balanced", { prompt: "Door creaks" });
  assert.equal(cueState(createCue("sfx", "balanced")), "empty");
  assert.equal(cueState(cue), "missing");
  assert.deepEqual(cueRequest(cue, "balanced"), {
    kind: "sfx", prompt: "Door creaks", seconds: modeSeconds.balanced.sfx, loop: false, mode: "balanced", variation: 0, name: undefined,
  });
  adoptAsset(cue, asset(1));
  assert.equal(cueState(cue), "ready");
  assert.deepEqual(pendingCues([cue]), []);
  // Done locally in the mix, so none of these may ask for a new sound.
  Object.assign(cue, { volume: 0.3, rate: 1.2, fadeInMs: 200, fadeOutMs: 400, offsetMs: 900, lineId: "x", label: "Door" });
  assert.equal(cueState(cue), "ready");
  cue.prompt = "  door   CREAKS ";
  assert.equal(cueState(cue), "ready");
  cue.prompt = "Door slams";
  assert.equal(cueState(cue), "outdated");
  assert.deepEqual(pendingCues([cue]), [cue]);
  Object.assign(cue, { jobId: asset(9) });
  assert.equal(cueState(cue), "pending");
  assert.deepEqual(pendingCues([cue]), []);
  assert.equal(cueState(createCue("music", "balanced", { prompt: "Soft khim", proposed: true })), "proposed");
  assert.equal(createCue("ambience", "economy").seconds, modeSeconds.economy.ambience);
});

test("the client and the API agree that spacing and letter case do not make a new sound", () => {
  const a = { kind: "sfx", prompt: "Door  Creaks ", seconds: 3, loop: false, mode: "balanced" } as const;
  assert.equal(requestIdentity(a, "p", "m"), requestIdentity({ ...a, prompt: "door creaks", mode: "economy", name: "x" }, "p", "m"));
  assert.notEqual(requestIdentity(a, "p", "m"), requestIdentity({ ...a, variation: 1 }, "p", "m"));
  assert.notEqual(requestIdentity(a, "p", "m"), requestIdentity(a, "p", "m2"));
});

test("a story is analysed once, and again only where its text changed", () => {
  const { project, first } = story();
  const scenes = allScenes(project);
  assert.equal(scenesToPlan(scenes, "balanced", hash).length, 2);
  assert.deepEqual(planInput(project, scenes)[0]!.lines.map((line) => [line.speaker, line.text]), [["Sokha", "ទ្វារបើក"], ["Sokha", "ភ្លៀងធ្លាក់"]]);
  applyPlan(project, plan(project), "balanced", hash);
  assert.equal(scenesToPlan(scenes, "balanced", hash).length, 0);
  first.lines[0]!.text = "ទ្វារបិទ";
  assert.deepEqual(scenesToPlan(scenes, "balanced", hash), [first]);
  assert.equal(scenesToPlan(scenes, "quality", hash).length, 2);
});

test("a plan arrives as proposals and repeats share one generation", () => {
  const { project, first, second } = story();
  applyPlan(project, plan(project), "balanced", hash);
  const cues = allCues(project);
  assert.equal(cues.length, 4);
  assert.ok(cues.every((cue) => cue.proposed && cueState(cue) === "proposed"));
  // Nothing proposed is ever sent for generation.
  assert.deepEqual(pendingCues(cues), []);
  const doors = cues.filter((cue) => cue.kind === "sfx");
  assert.equal(cueKey(doors[0]!), cueKey(doors[1]!));
  assert.notEqual(doors[0]!.rate, doors[1]!.rate);
  assert.equal(cueKey(first.cues[0]!), cueKey(second.cues[0]!));
  assert.equal(first.cues[0]!.seconds, modeSeconds.balanced.ambience);

  // Accepted and generated, the sounds are found again by a later analysis instead of being asked for.
  for (const cue of first.cues) {
    cue.proposed = false;
    adoptAsset(cue, asset(cue.kind === "sfx" ? 1 : 2));
  }
  second.cues = [];
  second.planKey = "";
  applyPlan(project, plan(project), "balanced", hash);
  assert.deepEqual(second.cues.map((cue) => cue.assetId), [asset(2), asset(1)]);
  assert.equal(first.cues.length, 2);

  const quality = story();
  applyPlan(quality.project, plan(quality.project), "quality", hash);
  const separate = allCues(quality.project).filter((cue) => cue.kind === "sfx");
  assert.deepEqual(separate.map((cue) => [cue.variation, cue.rate]), [[0, 1], [1, 1]]);
});

test("the timeline keeps sound in step with dialogue and loops one bed across scenes", () => {
  const { project, first, second, audio } = story();
  applyPlan(project, plan(project), "balanced", hash);
  const lengths = new Map([[asset(1), 2000], [asset(2), 12000]]);
  for (const cue of allCues(project)) {
    cue.proposed = false;
    adoptAsset(cue, asset(cue.kind === "sfx" ? 1 : 2));
  }
  const build = () => {
    const scenes = allScenes(project);
    const mix = mixScenes(project, scenes, audio);
    return { mix, timeline: buildTimeline(scenes, mix.rows, lengths, mix.durationMs) };
  };
  const { mix, timeline } = build();
  assert.equal(timeline.skipped, 0);
  assert.equal(timeline.clips.filter((clip) => clip.track === "voice").length, 4);
  // One rain loop from the first line to the end of the last scene, not one per scene.
  const beds = timeline.clips.filter((clip) => clip.track === "ambience");
  assert.equal(beds.length, 1);
  assert.deepEqual([beds[0]!.startMs, beds[0]!.loop], [0, true]);
  assert.equal(beds[0]!.startMs + beds[0]!.durationMs, mix.durationMs + beds[0]!.fadeOutMs);
  const doors = timeline.clips.filter((clip) => clip.track === "sfx");
  const secondStart = mix.rows[2]!.startMs;
  // 300 ms before its line, and never before the start of the mix.
  assert.deepEqual(doors.map((clip) => clip.startMs), [0, secondStart - 300]);
  assert.equal(doors[1]!.durationMs, Math.round(2000 / second.cues[1]!.rate));

  // A longer pause moves the line, and the effect tied to it follows without any regeneration.
  second.lines[0]!.pauseBeforeMs = 700;
  assert.equal(build().timeline.clips.filter((clip) => clip.track === "sfx")[1]!.startMs, secondStart + 700 - 300);
  assert.ok(allCues(project).every((cue) => cueState(cue) === "ready"));

  // A sound without audio is counted, never mixed as silence.
  first.cues[1]!.assetId = "";
  assert.equal(build().timeline.skipped, 1);
});

test("the timeline file names every clip, and gives no path to a sound that may not stand alone", () => {
  const { project, audio } = story();
  applyPlan(project, plan(project), "balanced", hash);
  for (const cue of allCues(project)) {
    cue.proposed = false;
    adoptAsset(cue, asset(cue.kind === "sfx" ? 1 : 2));
  }
  const scenes = allScenes(project);
  const mix = mixScenes(project, scenes, audio);
  const timeline = buildTimeline(scenes, mix.rows, new Map([[asset(1), 2000], [asset(2), 12000]]), mix.durationMs);
  const line = scenes[0]!.lines[0]!;
  const file = timelineFile(project, timeline, new Map([[line.id, "chapter-01/scene-01/001-sokha.wav"], [asset(2), "sounds/ambience/rain.mp3"]]));
  assert.deepEqual(file.tracks.map((track) => [track.id, track.clips.length]), [["voice", 4], ["sfx", 2], ["ambience", 1], ["music", 0]]);
  const voice = file.tracks[0]!.clips[0]!;
  assert.deepEqual([voice.id, voice.actor, voice.text, voice.path, voice.sceneId], [line.dialogueId, "Sokha", "ទ្វារបើក", "chapter-01/scene-01/001-sokha.wav", scenes[0]!.id]);
  assert.equal(file.tracks[2]!.clips[0]!.path, "sounds/ambience/rain.mp3");
  const effect = file.tracks[1]!.clips[0]!;
  assert.equal(effect.path, null);
  for (const key of ["startMs", "durationMs", "volume", "fadeInMs", "fadeOutMs", "rate", "loop", "assetId", "cueId"])
    assert.ok(key in effect, key);
});

test("sound edits can be undone and redone", () => {
  const { project, first } = story();
  const history = new CueHistory();
  history.record(project);
  first.cues.push(createCue("sfx", "balanced", { prompt: "Thunder" }));
  history.record(project);
  first.cues[0]!.volume = 0.2;
  assert.ok(history.undo(project));
  assert.equal(first.cues[0]!.volume, 0.8);
  assert.ok(history.undo(project));
  assert.equal(first.cues.length, 0);
  assert.ok(!history.undo(project));
  assert.ok(history.redo(project) && history.redo(project));
  assert.equal(first.cues[0]!.volume, 0.2);
  assert.ok(!history.canRedo);
});

test("cues survive saving, are repaired on reading and leave the account's library behind in a shared file", () => {
  const { project, first } = story();
  project.sound.mode = "economy";
  const cue = createCue("sfx", "economy", { prompt: "Door", lineId: first.lines[0]!.id, jobId: asset(7) });
  adoptAsset(cue, asset(1));
  first.cues.push(cue, createCue("ambience", "economy", { prompt: "Rain" }));
  const saved = JSON.parse(JSON.stringify(project));
  const again = parseProject(saved, "me");
  assert.deepEqual(allScenes(again)[0]!.cues, first.cues);
  assert.equal(again.sound.mode, "economy");

  saved.sound = { mode: "turbo" };
  saved.chapters[0].scenes[0].cues.push(
    { kind: "speech", prompt: "not a sound" },
    { kind: "sfx", prompt: "x".repeat(900), volume: 99, rate: -4, offsetMs: 1e12, lineId: "gone", assetId: "<script>", seconds: "long" },
  );
  const repaired = parseProject(saved, "me");
  const bad = allScenes(repaired)[0]!.cues.at(-1)!;
  assert.equal(allScenes(repaired)[0]!.cues.length, 3);
  assert.deepEqual([bad.prompt.length, bad.volume, bad.rate, bad.offsetMs, bad.lineId, bad.assetId, bad.seconds], [400, 1.5, 0.5, 600000, "", "", modeSeconds.balanced.sfx]);
  assert.equal(repaired.sound.mode, "balanced");
  // A project saved before sound existed opens with none.
  delete saved.chapters[0].scenes[0].cues;
  delete saved.sound;
  assert.deepEqual(allScenes(parseProject(saved, "me"))[0]!.cues, []);

  const shared = portableProject(project);
  assert.deepEqual(shared.chapters[0]!.scenes[0]!.cues.map((entry) => [entry.prompt, entry.assetId, entry.jobId]), [["Door", "", ""], ["Rain", "", ""]]);
});

test("fades, clipping protection and WAV output are computed locally", async () => {
  assert.deepEqual(gainEnvelope({ durationMs: 4000, volume: 0.5, fadeInMs: 800, fadeOutMs: 1500 }), [[0, 0], [800, 0.5], [2500, 0.5], [4000, 0]]);
  assert.deepEqual(gainEnvelope({ durationMs: 900, volume: 0.8, fadeInMs: 0, fadeOutMs: 0 }), [[0, 0.8]]);
  const loud = [new Float32Array([0.5, -2, 1]), new Float32Array([0.25, 1, -0.5])];
  assert.equal(protect(loud), 0.49);
  assert.ok(Math.abs(loud[0]![1]! + 0.98) < 1e-6);
  assert.equal(protect([new Float32Array([0.2, -0.4])]), 1);
  assert.deepEqual([...toPcm16([new Float32Array([1, -1]), new Float32Array([0, 0.5])])], [32767, 0, -32767, 16384]);
  const wav = new DataView(await wavFile([new Float32Array(4410), new Float32Array(4410)], 44100).arrayBuffer());
  assert.deepEqual([wav.byteLength, wav.getUint16(22, true), wav.getUint32(24, true), wav.getUint32(40, true)], [44 + 4410 * 4, 2, 44100, 4410 * 4]);
});

test("the sound contract ships to Vercel and the proxy only forwards known routes", () => {
  assert.match(read(".vercelignore"), /!\/api\/src\/audio-studio\/audio-contract\.ts/);
  assert.doesNotMatch(read("api/src/audio-studio/audio-contract.ts"), /^import /m);
  const proxy = read("server/api/audio-studio/[...path].ts");
  assert.match(proxy, /getFreshAccessToken/);
  assert.match(proxy, /statusCode: 400/);
  // Keys stay on the API. Nothing in the app may name one.
  for (const path of ["app/composables/useSoundStudio.ts", "app/composables/useProductionSound.ts", "server/api/audio-studio/[...path].ts"])
    assert.doesNotMatch(read(path), /API_KEY|xi-api-key|x-goog-api-key/);
});
