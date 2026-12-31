import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { capabilities } from "../api/src/text-to-voice/studio-contract.ts";
import {
  BATCH_LINES, StudioError, estimateRequests, findRecording, pendingLines, planBatches, runBatches,
  type Hooks, type JobStatus, type Transport,
} from "../app/lib/voice-production/engine.ts";
import { fileSlug, mixScenes, normalizePeak, planAssets } from "../app/lib/voice-production/export.ts";
import {
  addTake, allLines, allScenes, apiLimits, approveTake, createLine, createMember, dialogueProblems,
  duplicateLine, lineKey, lineState, lineVoice, parseProject, portableProject, type Project,
} from "../app/lib/voice-production/project.ts";
import { parseScript, suggestCharacters } from "../app/lib/voice-production/script-parser.ts";
import { blankProject, fromTemplate, productionTemplates } from "../app/lib/voice-production/templates.ts";
import { presetProblems, voiceCharacters } from "../app/lib/voice-characters.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const room13 = `ពូសៅ: ឯងមករកបន្ទប់ជួលមែនទេ?

តួឯក: បាទពូ! នៅមានបន្ទប់ទំនេរទេ?

ពូសៅ: មាន... តែបន្ទប់លេខ ១៣។`;

/** A project with one line per cast member. */
function crowd(size: number) {
  const project = blankProject("me", "story", false);
  project.cast = Array.from({ length: size }, (_, i) => createMember({ name: "A" + i, tone: "t" + i }));
  allScenes(project)[0]!.lines = project.cast.map((m, i) => createLine(project, m.id, { text: "បន្ទាត់ " + i }));
  return project;
}
const pcm = (ms: number, level = 1000) => new Blob([new Int16Array(ms * 24).fill(level)]);
/** Records every line, each `ms` long. */
function record(project: Project, ms = 1000) {
  const audio = new Map<string, Blob>();
  for (const line of allLines(project)) {
    const key = lineKey(project, line);
    addTake(line, { id: line.id, audio: line.id, key, at: 1, bytes: ms * 48 });
    audio.set(line.id, pcm(ms));
  }
  return audio;
}

test("the project uses the limits the API enforces", () => {
  const dto = read("api/src/text-to-voice/studio.dto.ts");
  const actor = dto.slice(dto.indexOf("class Actor "), dto.indexOf("class DialogueSegment"));
  assert.match(actor, new RegExp(`@MaxLength\\(${apiLimits.name}\\) name`));
  assert.match(actor, new RegExp(`@MaxLength\\(${apiLimits.tone}\\) tone`));
  assert.match(actor, new RegExp(`@MaxLength\\(${apiLimits.trait}\\) accent`));
  assert.match(actor, new RegExp(`@MaxLength\\(${apiLimits.instructions}\\) instructions`));
  assert.match(actor, /@Min\(0\.7\) @Max\(1\.4\) speed/);
  assert.match(actor, /@Min\(-3\) @Max\(3\) pitch/);
  assert.match(dto, /@MaxLength\(300\) actingInstructions/);
  assert.match(dto, new RegExp(`@ArrayMaxSize\\(${apiLimits.dictionary}\\)`));
  assert.ok(BATCH_LINES <= 20);
});

test("a pasted Khmer script becomes exact lines with their speakers", () => {
  const { scenes, speakers, skipped } = parseScript(room13);
  assert.deepEqual(speakers, [{ name: "ពូសៅ", lines: 2 }, { name: "តួឯក", lines: 1 }]);
  assert.deepEqual(scenes[0]!.lines.map((l) => l.text), [
    "ឯងមករកបន្ទប់ជួលមែនទេ?", "បាទពូ! នៅមានបន្ទប់ទំនេរទេ?", "មាន... តែបន្ទប់លេខ ១៣។",
  ]);
  assert.deepEqual(skipped, []);
});

test("chapters, scenes, directions and narration are told apart", () => {
  const source = `ជំពូកទី ១
ឈុតទី ១
យប់នោះ ភ្លៀងធ្លាក់ខ្លាំង។
ពូសៅ (ខ្សឹប)៖ កុំងាកក្រោយ។
បន្តដើរទៅមុខ។

គាត់ឮគេហៅថា៖ មកនេះ!
[សំឡេងទ្វារ]
SFX: door
ឈុតទី ២
តួឯក: ម៉ោង 10:30 ហើយ (ភ័យ) ទៅវិញសិន។
ម៉ោង 11:00 យប់។`;
  const { scenes, speakers, skipped } = parseScript(source);
  assert.deepEqual(scenes.map((s) => [s.chapter, s.title]), [["ជំពូកទី ១", "ឈុតទី ១"], ["ជំពូកទី ១", "ឈុតទី ២"]]);
  assert.deepEqual(scenes[0]!.lines.map((l) => l.speaker), ["អ្នកនិទាន", "ពូសៅ", "ពូសៅ", "អ្នកនិទាន"]);
  assert.equal(scenes[0]!.lines[1]!.emotion, "whispering");
  assert.equal(scenes[0]!.lines[3]!.text, "គាត់ឮគេហៅថា៖ មកនេះ!");
  assert.deepEqual(scenes[1]!.lines.map((l) => l.text), ["ម៉ោង 10:30 ហើយ", "ទៅវិញសិន។", "ម៉ោង 11:00 យប់។"]);
  assert.equal(scenes[1]!.lines[0]!.emotion, "afraid");
  assert.deepEqual(speakers.map((s) => s.name), ["អ្នកនិទាន", "ពូសៅ", "តួឯក"]);
  assert.deepEqual(skipped, ["[សំឡេងទ្វារ]", "SFX: door"]);
  for (const line of scenes.flatMap((s) => s.lines)) assert.ok(source.includes(line.text), line.text);
  for (const { emotion } of scenes.flatMap((s) => s.lines))
    assert.ok(!emotion || capabilities.emotions.includes(emotion));
});

test("a script without labels is narration and an empty one is nothing", () => {
  assert.deepEqual(parseScript("Once upon a time.\nThe end.").speakers, [{ name: "Narrator", lines: 2 }]);
  assert.deepEqual(parseScript(" \n\n").scenes, []);
  assert.equal(parseScript("Visit https://chlatwork.com today").scenes[0]!.lines[0]!.speaker, "Narrator");
});

test("suggested characters fit the names and do not repeat while others are free", () => {
  const names = ["អ្នកនិទាន", "ពូសៅ", "យាយ", "ក្មេងស្រី", "តួឯក", "មីង", "X", "Y"];
  const picks = suggestCharacters(names);
  assert.equal(picks.get("យាយ"), "yeay-phal");
  assert.equal(picks.get("ក្មេងស្រី"), "mimi");
  assert.equal(picks.get("មីង"), "ming-tha");
  // The narrator already has Pu Jorm's base voice, so the uncle gets one that sounds different.
  assert.equal(picks.get("ពូសៅ"), "pu-jek");
  assert.equal(suggestCharacters(["ពូសៅ"]).get("ពូសៅ"), "pu-jorm");
  assert.equal(new Set(picks.values()).size, names.length);
  assert.equal(suggestCharacters(["ពូ", "ពូជុំ"]).get("ពូជុំ"), "pu-jorm");
  const many = Array.from({ length: 40 }, (_, i) => "S" + i);
  assert.equal(suggestCharacters(many).size, 40);
});

test("only what changes the sound makes a line out of date", () => {
  const project = crowd(3);
  record(project);
  const lines = allLines(project);
  const states = () => lines.map((line) => lineState(project, line));
  assert.deepEqual(states(), ["ready", "ready", "ready"]);

  lines[0]!.pauseAfterMs = 500;
  lines[0]!.trimStartMs = 100;
  lines[0]!.dialogueId = "intro";
  project.cast[0]!.name = "Renamed";
  project.verify = true;
  project.dictionary = [{ word: "មិនមាន", reading: "x" }];
  assert.deepEqual(states(), ["ready", "ready", "ready"]);

  lines[1]!.emotion = "sad";
  assert.deepEqual(states(), ["ready", "outdated", "ready"]);
  assert.deepEqual(pendingLines(project, lines), [lines[1]]);
  lines[1]!.emotion = "";
  assert.deepEqual(states(), ["ready", "ready", "ready"]);

  project.cast[2]!.speed = 1.2;
  assert.deepEqual(states(), ["ready", "ready", "outdated"]);
  project.dictionary = [{ word: "បន្ទាត់ 0", reading: "សូន្យ" }];
  assert.deepEqual(states(), ["outdated", "ready", "outdated"]);
});

test("an explicit emotion is not disturbed by a new character default", () => {
  const project = crowd(1);
  const [line] = allLines(project);
  line!.emotion = "sad";
  const key = lineKey(project, line!);
  project.cast[0]!.defaultEmotion = "happy";
  assert.equal(lineKey(project, line!), key);
  line!.emotion = "";
  assert.notEqual(lineKey(project, line!), key);
});

test("an earlier take can be approved for the line as it is now", () => {
  const project = crowd(1);
  const [line] = allLines(project);
  record(project);
  const first = line!.takeId;
  line!.emotion = "angry";
  addTake(line!, { id: "second", audio: "b", key: lineKey(project, line!), at: 2, bytes: 48 });
  approveTake(project, line!, first);
  assert.equal(lineState(project, line!), "ready");
  assert.equal(line!.takeId, first);
  line!.text += "!";
  assert.equal(lineState(project, line!), "outdated");
});

test("line overrides reach one line and never an impossible voice", () => {
  const project = crowd(1);
  const [line] = allLines(project);
  Object.assign(project.cast[0]!, { gender: "male", voiceId: "Puck" });
  line!.override = { voiceId: "Charon", speed: 0.8 };
  assert.equal(lineVoice(project, line!)!.voiceId, "Charon");
  line!.override = { voiceId: "Kore", speed: 0.8 };
  assert.deepEqual([lineVoice(project, line!)!.voiceId, lineVoice(project, line!)!.speed], ["Puck", 0.8]);
  assert.equal(project.cast[0]!.speed, 1);
});

test("a cast of fifty is sent as batches the API accepts", () => {
  const project = crowd(50);
  const batches = planBatches(project, allLines(project));
  assert.equal(batches.reduce((n, b) => n + b.lines.length, 0), 50);
  for (const { body } of batches) {
    const actors = body.actors as { id: string }[];
    const segments = body.segments as { actorId: string; confirmed: boolean }[];
    assert.ok(actors.length <= 20 && segments.length <= BATCH_LINES);
    assert.ok(segments.every((s) => s.confirmed && actors.some((a) => a.id === s.actorId)));
    assert.ok(actors.every((a) => !("avatar" in a)));
  }
});

test("identical lines are recorded once, and long ones cost more requests", () => {
  const project = crowd(1);
  const [line] = allLines(project);
  allScenes(project)[0]!.lines.push(duplicateLine(project, line!));
  assert.equal(planBatches(project, allLines(project)).flatMap((b) => b.lines).length, 1);
  assert.equal(estimateRequests(project, allLines(project)), 1);
  line!.text = "ក".repeat(900);
  assert.equal(estimateRequests(project, allLines(project)), 4);
  assert.notEqual(allLines(project)[0]!.dialogueId, allLines(project)[1]!.dialogueId);
  record(project);
  assert.ok(findRecording(project, lineKey(project, line!)));
});

/** An API stand-in: it runs one job at a time and answers after two polls. */
function studio(outcome: (id: string, job: number) => Partial<JobStatus["results"][number]> = () => ({})) {
  const log: string[] = [];
  let jobs = 0;
  let polls = 0;
  let current: { id: string }[] = [];
  let cancelled = false;
  const extra: Partial<JobStatus> = {};
  const transport: Transport = {
    async start(body) {
      jobs++;
      polls = 0;
      cancelled = false;
      current = (body as { segments: { id: string }[] }).segments;
      log.push("start " + current.length);
      return { id: "j" + jobs };
    },
    async status() {
      const running = !cancelled && ++polls < 2;
      const done = cancelled ? current.slice(0, 1) : running ? [] : current;
      return {
        state: running ? "running" : cancelled ? "cancelled" : "finished",
        results: done.map(({ id }) => ({ id, bytes: 96, backupBytes: 48, ...outcome(id, jobs) })),
        ...extra,
      };
    },
    async audio() {
      const results = (await transport.status("")).results;
      return new Blob([new Uint8Array(results.reduce((n, r) => n + r.bytes + r.backupBytes, 0))]);
    },
    async cancel() {
      cancelled = true;
      log.push("cancel");
    },
  };
  return { transport, log, extra };
}
function hooks(overrides: Partial<Hooks> = {}) {
  const seen = { clips: [] as string[], failed: [] as string[], jobs: [] as (string | undefined)[] };
  const value: Hooks = {
    signal: new AbortController().signal,
    sleep: async () => {},
    onJob: (job) => void seen.jobs.push(job?.id),
    onClip: (line, clip) => {
      assert.equal(clip.size, 96);
      seen.clips.push(line.id);
    },
    onFailed: (line, message) => void seen.failed.push(line.id + " " + message),
    onProgress: () => {},
    ...overrides,
  };
  return { seen, value };
}

test("batches run one after another and remember the running job", async () => {
  const project = crowd(8);
  const { transport, log } = studio();
  const { seen, value } = hooks();
  assert.deepEqual(await runBatches(planBatches(project, allLines(project)), transport, value), { state: "done" });
  assert.deepEqual(log, ["start 6", "start 2"]);
  assert.equal(seen.clips.length, 8);
  assert.deepEqual(seen.jobs, ["j1", undefined, "j2", undefined]);
});

test("cancelling keeps the lines that were finished", async () => {
  const project = crowd(8);
  const { transport, log } = studio();
  const abort = new AbortController();
  const { seen, value } = hooks({ signal: abort.signal, sleep: async () => abort.abort() });
  assert.deepEqual(await runBatches(planBatches(project, allLines(project)), transport, value), { state: "cancelled" });
  assert.deepEqual(log, ["start 6", "cancel"]);
  assert.equal(seen.clips.length, 1);
});

test("quota ends the run with its waiting time, and a failed line does not stop the others", async () => {
  const project = crowd(8);
  const first = allLines(project)[0]!.id;
  const failing = studio((id) => (id === first ? { bytes: 0, backupBytes: 0, error: "Generation failed" } : {}));
  let run = hooks();
  assert.equal((await runBatches(planBatches(project, allLines(project)), failing.transport, run.value)).state, "done");
  assert.equal(run.seen.clips.length, 7);
  assert.deepEqual(run.seen.failed, [first + " Generation failed"]);

  const limited = studio();
  Object.assign(limited.extra, { retryAfterMs: 5000, dailyLimit: true });
  run = hooks();
  assert.deepEqual(await runBatches(planBatches(project, allLines(project)), limited.transport, run.value), {
    state: "quota", retryAfterMs: 5000, daily: true,
  });
  assert.deepEqual(limited.log, ["start 6"]);

  const spent = studio(() => ({ bytes: 0, backupBytes: 0, error: "Speech limit reached" }));
  const outcome = await runBatches(planBatches(project, allLines(project)), spent.transport, hooks().value);
  assert.equal(outcome.state, "stopped");
  assert.equal(spent.log.length, 1);
});

test("a busy account is retried, a lost job restarts once, other errors surface", async () => {
  const project = crowd(1);
  const batches = planBatches(project, allLines(project));
  const { transport } = studio();
  let refusals = 2;
  const busy: Transport = {
    ...transport,
    start: (body) => (refusals-- > 0 ? Promise.reject(new StudioError("busy", 429)) : transport.start(body)),
  };
  assert.equal((await runBatches(batches, busy, hooks().value)).state, "done");

  let lost = 1;
  const restarted: Transport = {
    ...transport,
    status: (id) => (lost-- > 0 ? Promise.reject(new StudioError("gone", 404)) : transport.status(id)),
  };
  assert.equal((await runBatches(batches, restarted, hooks().value)).state, "done");
  await assert.rejects(
    runBatches(batches, { ...transport, status: () => Promise.reject(new StudioError("gone", 404)) }, hooks().value),
    /gone/,
  );
  await assert.rejects(
    runBatches(batches, { ...transport, start: () => Promise.reject(new StudioError("bad", 400)) }, hooks().value),
    /bad/,
  );
});

test("the mix places every pause, cut and gap to the millisecond", async () => {
  const project = fromTemplate(productionTemplates[0]!, "me", true);
  Object.assign(project.export, { lineGapMs: 200, sceneGapMs: 700 });
  for (const line of allLines(project)) line.pauseAfterMs = 0;
  const audio = record(project);
  const lines = allLines(project);
  lines[1]!.trimStartMs = 250;
  lines[2]!.pauseBeforeMs = 100;
  const mix = mixScenes(project, allScenes(project), audio);
  assert.deepEqual(mix.rows.slice(0, 4).map((r) => [r.startMs, r.endMs]), [
    [0, 1000], [1200, 1950], [2250, 3250], [3950, 4950],
  ]);
  assert.equal(mix.pcm.size, mix.durationMs * 48);
  assert.match(mix.srt, /^1\n00:00:00,000 --> 00:00:01,000\nកាលពីព្រេងនាយ/);
  lines[0]!.text += "!";
  assert.equal(mixScenes(project, allScenes(project), audio).skipped, 1);

  const loud = new Int16Array(await (await normalizePeak(pcm(10, 500))).arrayBuffer());
  assert.equal(loud[0], Math.round(32767 * 10 ** (-1 / 20)));
});

test("the game package matches its manifest", () => {
  const project = fromTemplate(productionTemplates.find((t) => t.id === "horror-game")!, "me", true);
  project.title = "Room 13";
  const audio = record(project);
  const plan = planAssets(project, audio);
  assert.equal(plan.root, "room-13");
  assert.equal(plan.clips[0]!.path.replace(/-[a-z-]+\.wav$/, ""), "chapter-01/scene-01/001");
  assert.equal(new Set(plan.clips.map((c) => c.path)).size, 6);
  type Row = { id: string; file: string | null; next: string[]; eventKey: string | null };
  const chapters = plan.manifest.chapters as { scenes: { lines: Row[] }[] }[];
  const rows = chapters.flatMap((c) => c.scenes).flatMap((s) => s.lines);
  assert.deepEqual(rows.map((r) => r.file), plan.clips.map((c) => c.path));
  assert.deepEqual(rows[3]!.next, [rows[4]!.id, rows[5]!.id]);
  assert.deepEqual((plan.manifest.events as Record<string, string[]>)["door.choice"], [rows[3]!.id]);
  allLines(project)[0]!.text = "ថ្មី";
  assert.equal(planAssets(project, audio).clips.length, 5);
  assert.deepEqual(dialogueProblems(project), { duplicates: [], dangling: [] });
  allLines(project)[0]!.next = ["nowhere"];
  assert.equal(dialogueProblems(project).dangling.length, 1);
});

test("file names stay readable for Khmer, unknown scripts and clashes", () => {
  assert.equal(fileSlug("ពូសៅ", "x"), "pusao");
  assert.equal(fileSlug("ពូជេក", "x"), "pu-jek");
  assert.equal(fileSlug("Room 13!", "x"), "room-13");
  assert.equal(fileSlug("បន្ទប់ ១៣", "x").endsWith("-13"), true);
  assert.equal(fileSlug("../../", "voice-1"), "voice-1");
  assert.equal(fileSlug("日本", "voice-1"), "voice-1");
});

test("every template is castable, editable and silent", () => {
  assert.equal(productionTemplates.length, 6);
  for (const template of productionTemplates) {
    const project = fromTemplate(template, "me", true);
    assert.ok(allLines(project).length, template.id);
    assert.ok(allLines(project).every((line) => !line.takes.length && line.text));
    for (const [, id] of template.cast) assert.ok(voiceCharacters.some((c) => c.id === id), id);
    for (const member of project.cast) assert.deepEqual(presetProblems(member, apiLimits), []);
    assert.deepEqual(dialogueProblems(project), { duplicates: [], dangling: [] });
    assert.deepEqual(parseProject(JSON.parse(JSON.stringify(project)), "me"), project, template.id);
  }
});

test("saved projects are repaired, not trusted", () => {
  const project = fromTemplate(productionTemplates[1]!, "me", true);
  record(project);
  const raw = JSON.parse(JSON.stringify(project));
  raw.cast[0].voiceId = "Nobody";
  raw.cast[1].speed = 99;
  raw.chapters[0].scenes[0].lines[0].emotion = "hungry";
  raw.chapters[0].scenes[0].lines[1].actorId = "ghost";
  raw.chapters[0].scenes[0].lines[2].override = { speed: 9, pitch: 1, voiceId: "Kore" };
  raw.chapters[0].scenes[1].lines[0].takeId = "lost";
  const fixed = parseProject(raw, "someone");
  const lines = allLines(fixed);
  assert.equal(fixed.owner, "someone");
  for (const member of fixed.cast) assert.deepEqual(presetProblems(member, apiLimits), []);
  assert.equal(lines[0]!.emotion, "");
  assert.equal(lines[1]!.actorId, fixed.cast[0]!.id);
  assert.deepEqual(lines[2]!.override, { pitch: 1, voiceId: "Kore" });
  assert.equal(lines[3]!.takeId, "");
  for (const bad of [null, [], "x", {}, { format: "chlatwork-voice-project", version: 2 }])
    assert.throws(() => parseProject(bad, "me"));
});

test("projects from the earlier studio JSON open with their scenes, timing and voices", () => {
  const actor = { ...createMember({ name: "ពូសៅ", id: "a0", gender: "male", voiceId: "Charon" }), avatar: undefined };
  const segment = (id: string, sceneId: string) => ({
    id, sceneId, actorId: "a0", spokenText: "សួស្តី " + id, emotion: "sad", actingInstructions: "slowly",
    pauseBeforeMs: 10, pauseAfterMs: 20, trimStartMs: 30, trimEndMs: 40, confirmed: true, take: "",
  });
  const project = parseProject({
    original: "x", mode: "multi", notes: [], actors: [actor], dictionary: [], trim: true, compress: false, verify: false,
    segments: [segment("s0", "1"), segment("s1", "1"), segment("s2", "2")],
  }, "me", "Old");
  assert.equal(project.title, "Old");
  assert.deepEqual(allScenes(project).map((s) => s.lines.length), [2, 1]);
  const [line] = allLines(project);
  assert.deepEqual(
    [line!.text, line!.emotion, line!.delivery, line!.pauseBeforeMs, line!.pauseAfterMs, line!.trimStartMs, line!.trimEndMs],
    ["សួស្តី s0", "sad", "slowly", 10, 20, 30, 40],
  );
  assert.equal(project.cast[0]!.voiceId, "Charon");
  assert.equal(new Set(allLines(project).map((l) => l.dialogueId)).size, 3);
});

test("a shared project file holds no account or recording", () => {
  const project = fromTemplate(productionTemplates[0]!, "secret-user", true);
  record(project);
  const file = JSON.stringify(portableProject(project));
  assert.ok(!file.includes("secret-user"));
  assert.ok(allLines(parseProject(JSON.parse(file), "me")).every((line) => !line.takes.length));
  assert.ok(allLines(project).every((line) => line.takes.length));
});
