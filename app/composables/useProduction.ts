import type { InjectionKey } from "vue";
import { useLanguage } from "~/composables/useLanguage";
import { usedPronunciations, voicePerformance, voiceSample } from "~/composables/useVoiceSettings";
import { encodeRecording, recording } from "~/lib/gemini-speech";
import { readPreview, writePreview } from "~/lib/voice-preview-cache";
import { approvedPreview, previewLine, type VoiceCharacter } from "~/lib/voice-characters";
import {
  StudioError,
  collect,
  findRecording,
  pendingLines,
  planBatches,
  runBatches,
  type Hooks,
  type JobStatus,
  type Outcome,
  type Transport,
} from "~/lib/voice-production/engine";
import { fileSlug, mixScenes, normalizePeak, planAssets, takeAudio, type Mix } from "~/lib/voice-production/export";
import {
  addTake,
  allLines,
  allScenes,
  chosenTake,
  createLine,
  lineKey,
  lineState,
  portableProject,
  uid,
  type CastMember,
  type DialogueLine,
  type Project,
  type Scene,
  type Take,
} from "~/lib/voice-production/project";
import { ConflictError, loadAudio, saveAudio, saveProject } from "~/lib/voice-production/store";
import { blankProject } from "~/lib/voice-production/templates";
import { createProductionSound } from "~/composables/useProductionSound";
import { timelineFile } from "~/lib/voice-production/soundscape";
import type { VoiceActor } from "../../api/src/text-to-voice/studio-contract";

const ROOT = "/api/text-to-voice/v2/";
const SAVE_DELAY_MS = 600;

async function request(path: string, body?: unknown) {
  const response = await fetch(ROOT + path, body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : {});
  if (!response.ok) {
    const message = (await response.json().catch(() => null))?.message;
    throw new StudioError(String(Array.isArray(message) ? message[0] : message || "Studio unavailable"), response.status);
  }
  return response;
}
export const studioTransport: Transport = {
  start: async (body) => (await request("jobs", body)).json(),
  status: async (id) => (await request("jobs/" + id)).json() as Promise<JobStatus>,
  audio: async (id) => (await request("jobs/" + id + "/audio")).blob(),
  cancel: (id) => request("jobs/" + id + "/cancel", {}),
};
export const analyzeScript = async (original: string) =>
  (await request("analyze", { original, mode: "multi" })).json();

export type Playing = { src: string; pcm?: Blob; label: string; mix?: Mix; scene?: string };
/** Stems of a production with sound: the dialogue alone, and everything else together. */
const STEMS = [
  { name: "voice", tracks: ["voice"] },
  { name: "sound", tracks: ["sfx", "ambience", "music"] },
] as const;

/** One open project: its edits, saving, generation and playback. */
export function createProduction(initial: Project) {
  const { isKhmer } = useLanguage();
  const l = (en: string, km: string) => (isKhmer.value ? km : en);
  const project = ref<Project>(initial);
  const audio = shallowReactive(new Map<string, Blob>());
  const loaded = ref(false);

  const sceneId = ref(allScenes(initial)[0]?.id ?? "");
  const lineId = ref("");
  const memberId = ref(initial.cast[0]?.id ?? "");
  const inspecting = ref<"line" | "voice" | "cue">("line");
  const scene = computed(
    () => allScenes(project.value).find((entry) => entry.id === sceneId.value) ?? allScenes(project.value)[0]!,
  );
  const line = computed(() => scene.value.lines.find((entry) => entry.id === lineId.value));
  const member = computed(
    () => project.value.cast.find((entry) => entry.id === memberId.value) ?? project.value.cast[0]!,
  );
  function selectLine(next: DialogueLine) {
    lineId.value = next.id;
    memberId.value = next.actorId;
    inspecting.value = "line";
  }

  const sound = createProductionSound({ project, scene, audio, inspecting, l });

  // ---- Saving ----
  const saving = ref<"saved" | "saving" | "failed" | "conflict">("saved");
  let timer: ReturnType<typeof setTimeout> | undefined;
  let edits = 0;
  let writing: Promise<void> | undefined;
  async function write() {
    // Revision and time are bookkeeping. Changing them through the proxy would count as an edit.
    const raw = toRaw(project.value);
    let written = -1;
    while (written !== edits && saving.value !== "conflict") {
      written = edits;
      raw.updatedAt = Date.now();
      try {
        raw.revision = await saveProject(raw);
        if (written === edits) {
          saving.value = "saved";
          // This write already holds the edit the timer was waiting for. Writing it again would only
          // raise the revision, and a tab opened in between would wrongly report a conflict.
          clearTimeout(timer);
        }
      } catch (error) {
        saving.value = error instanceof ConflictError ? "conflict" : "failed";
        return;
      }
    }
  }
  function save(): Promise<void> {
    clearTimeout(timer);
    writing ??= write().finally(() => (writing = undefined));
    return writing;
  }
  const stopWatching = watch(
    project,
    () => {
      edits++;
      if (saving.value === "conflict") return;
      saving.value = "saving";
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_DELAY_MS);
    },
    { deep: true },
  );
  const flush = () => {
    if (saving.value === "saving" || saving.value === "failed") void save();
  };
  const hidden = () => document.visibilityState === "hidden" && flush();

  // ---- Playback: a single player, so two recordings can never overlap ----
  const playing = shallowRef<Playing>({ src: "", label: "" });
  function release() {
    if (playing.value.src.startsWith("blob:")) URL.revokeObjectURL(playing.value.src);
  }
  function play(pcm: Blob, label: string, extra: Pick<Playing, "mix" | "scene"> = {}) {
    release();
    playing.value = { src: URL.createObjectURL(recording([pcm], 0)), pcm, label, ...extra };
  }
  /** Plays a file by address, such as a library sound. */
  function listen(src: string, label: string) {
    release();
    playing.value = { src, label };
  }
  function lineLabel(entry: DialogueLine) {
    return project.value.cast.find((actor) => actor.id === entry.actorId)?.name ?? "";
  }
  function playTake(entry: DialogueLine, take: Take | undefined = chosenTake(entry)) {
    const pcm = take && takeAudio(entry, audio.get(take.audio));
    if (pcm) play(pcm, lineLabel(entry));
  }
  const playable = (entry: DialogueLine) => {
    const take = chosenTake(entry);
    return !!take && audio.has(take.audio);
  };
  function playScenes(scenes: Scene[], label: string) {
    const mix = mixScenes(project.value, scenes, audio);
    if (!mix.rows.length) return;
    notice.value = mix.skipped
      ? l(`${mix.skipped} lines have no current audio and were skipped.`, `${mix.skipped} ឃ្លាមិនទាន់មានសំឡេងថ្មី ហើយត្រូវបានរំលង។`)
      : "";
    const extra = { mix, scene: scenes.length === 1 ? scenes[0]!.id : undefined };
    if (!sound.hasSound(scenes)) return play(mix.pcm, label, extra);
    // With sound the scene is mixed first. Nothing is requested: every part is already here.
    return perform("preview", async () => {
      const { file } = await sound.wav(scenes);
      release();
      playing.value = { src: URL.createObjectURL(file), label, ...extra };
    });
  }

  // ---- Generation ----
  const task = ref<"" | "generate" | "preview" | "export">("");
  const busy = computed(() => task.value !== "");
  const progress = reactive({ done: 0, total: 0, waitingMs: 0 });
  const error = ref("");
  const notice = ref("");
  const cooldown = ref(0);
  let ticker: ReturnType<typeof setInterval> | undefined;
  let abort: AbortController | undefined;

  function explain(problem: unknown) {
    const status = problem instanceof StudioError ? problem.status : 0;
    if (status === 401) return l("Sign in again to continue. Your project is saved.", "សូមចូលគណនីម្ដងទៀត។ គម្រោងត្រូវបានរក្សាទុកហើយ។");
    if (status === 429) return l("The studio is busy or a limit was reached. Try again shortly.", "ស្ទូឌីយោកំពុងរវល់ ឬដល់កម្រិតប្រើប្រាស់។ សូមសាកម្ដងទៀតបន្តិចក្រោយ។");
    if (problem instanceof TypeError) return l("Connection lost. Finished audio is saved.", "ដាច់ការតភ្ជាប់។ សំឡេងដែលរួចរាល់ត្រូវបានរក្សាទុក។");
    return (problem as Error).message;
  }
  function settle(outcome: Outcome) {
    if (outcome.state === "stopped")
      error.value = l("Your daily generation allowance is used up. Finished audio is saved.", "អស់កម្រិតបង្កើតសំឡេងប្រចាំថ្ងៃ។ សំឡេងដែលរួចរាល់ត្រូវបានរក្សាទុក។");
    if (outcome.state !== "quota") return;
    const until = Date.now() + outcome.retryAfterMs;
    const time = new Date(until).toLocaleString(isKhmer.value ? "km-KH" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
    error.value = l("Gemini quota reached. Finished audio is saved. Resume after ", "Gemini ដល់កម្រិតប្រើប្រាស់។ សំឡេងដែលរួចត្រូវបានរក្សាទុក។ បន្តបានក្រោយ ") + time;
    clearInterval(ticker);
    const tick = () => {
      cooldown.value = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      if (!cooldown.value) clearInterval(ticker);
    };
    ticker = setInterval(tick, 1000);
    tick();
  }
  async function perform(kind: "generate" | "preview" | "export", work: (signal: AbortSignal) => Promise<void>) {
    if (busy.value) return;
    task.value = kind;
    error.value = notice.value = "";
    abort = new AbortController();
    try {
      await work(abort.signal);
    } catch (problem) {
      if (!abort.signal.aborted) error.value = explain(problem);
    } finally {
      task.value = "";
      Object.assign(progress, { done: 0, total: 0, waitingMs: 0 });
    }
  }
  // Leaving a project stops the waiting, not the job. The saved job is collected on return, so
  // nothing here may touch the project after it was closed and possibly opened again.
  let closed = false;
  function stillOpen() {
    if (closed) throw new Error("Project closed");
  }
  const sleep = async (ms: number) => {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
    stillOpen();
  };

  function hooks(signal: AbortSignal, only?: string): Hooks {
    return {
      signal,
      sleep,
      onJob: async (job) => {
        stillOpen();
        project.value.job = job;
        await save();
      },
      onClip: async ({ id, key }, pcm, result) => {
        stillOpen();
        const recordingId = uid();
        audio.set(recordingId, pcm);
        await saveAudio(project.value.id, recordingId, pcm).catch(() => {
          error.value = l("This browser could not store the audio. Export it before closing the tab.", "កម្មវិធីរុករកមិនអាចរក្សាទុកសំឡេងបានទេ។ សូមទាញយកមុនពេលបិទផ្ទាំង។");
        });
        const take = (): Take => ({
          id: uid(), audio: recordingId, key, at: Date.now(), bytes: result.bytes,
          ...(result.warning ? { warning: result.warning } : {}),
          ...(result.check ? { check: result.check } : {}),
          ...(result.heard ? { heard: result.heard } : {}),
        });
        for (const entry of allLines(project.value))
          if (entry.id === id) addTake(entry, take());
          // The same words in the same voice were requested once. A deliberate new take stays with its line.
          else if (!only && lineState(project.value, entry) !== "ready" && lineKey(project.value, entry) === key)
            addTake(entry, take());
      },
      onFailed: ({ id }, message) => {
        const entry = allLines(project.value).find((item) => item.id === id);
        if (entry) entry.error = message;
      },
      onProgress: (done, waitingMs) => Object.assign(progress, { done, waitingMs }),
    };
  }
  /** Generates what is missing or out of date. With `fresh`, records one more take of a finished line. */
  function generate(lines: DialogueLine[], { fresh = false, listen = false } = {}) {
    return perform("generate", async (signal) => {
      // Asked once there is something worth keeping. Browsers may otherwise clear storage when space is low.
      void navigator.storage?.persist?.().catch(() => {});
      let pending = lines.filter((entry) => entry.text.trim());
      if (!fresh) {
        pending = pendingLines(project.value, lines);
        for (const entry of pending) {
          entry.error = "";
          const earlier = findRecording(project.value, lineKey(project.value, entry));
          if (earlier && audio.has(earlier.audio)) addTake(entry, { ...earlier, id: uid() });
        }
        pending = pendingLines(project.value, pending);
      }
      const batches = planBatches(project.value, pending, fresh ? uid() : "");
      progress.total = batches.reduce((sum, batch) => sum + batch.lines.length, 0);
      if (batches.length)
        settle(await runBatches(batches, studioTransport, hooks(signal, fresh ? lines[0]?.id : undefined)));
      if (listen && lines[0] && !signal.aborted && lineState(project.value, lines[0]) === "ready") playTake(lines[0]);
    });
  }
  const cancel = () => abort?.abort();

  /** After a reload the API may still hold a job that was already paid for. */
  async function recover() {
    const job = project.value.job;
    if (!job) return;
    await perform("generate", async (signal) => {
      progress.total = job.lines.length;
      try {
        settle(await collect(job, studioTransport, hooks(signal)));
      } catch (problem) {
        // Jobs live for ten minutes. Afterwards the lines simply still need generating.
        if (!(problem instanceof StudioError) || problem.status !== 404) throw problem;
        project.value.job = undefined;
      }
    });
  }

  /** Plays a voice with its sample line. A voice heard before never makes a second request. */
  function previewVoice(voice: VoiceActor, character?: VoiceCharacter) {
    return perform("preview", async (signal) => {
      const dictionary = usedPronunciations(project.value.dictionary);
      const approved = !dictionary.length && approvedPreview(voice, character);
      if (approved) {
        release();
        playing.value = { src: "", label: "" };
        await nextTick();
        playing.value = { src: approved, label: voice.name };
        return;
      }
      const text = previewLine(voice, character, voiceSample(voice.language));
      const settings = { trim: project.value.trim, compress: project.value.compress, verify: false, dictionary };
      const { avatar: _avatar, ...performance } = voicePerformance(voice) as ReturnType<typeof voicePerformance> & { avatar?: string };
      const sound = [performance, settings, text];
      const heard = await readPreview(sound);
      if (heard) return play(heard, voice.name);
      const audition = blankProject("", "story", false);
      Object.assign(audition, settings, { cast: [{ avatar: "", ...voice }] });
      const sample = createLine(audition, voice.id, { text });
      allScenes(audition)[0]!.lines.push(sample);
      let failure = "";
      settle(await runBatches(planBatches(audition, [sample]), studioTransport, {
        signal,
        sleep,
        onJob: () => {},
        onProgress: (_done, waitingMs) => (progress.waitingMs = waitingMs),
        onFailed: (_line, message) => (failure = message),
        onClip: (_line, pcm, result) => {
          // Audio that skipped processing is not what this voice sounds like, so it is not kept.
          if (result.warning) notice.value = result.warning;
          else void writePreview(sound, pcm);
          play(pcm, voice.name);
        },
      }));
      if (failure) throw new Error(failure);
    });
  }

  // ---- Files ----
  async function encodePart(pcm: Blob, signal: AbortSignal) {
    for (let attempt = 1; ; attempt++) {
      signal.throwIfAborted();
      const body = new FormData();
      body.append("pcm", pcm);
      const response = await fetch("/api/text-to-voice", { method: "POST", body, signal });
      if (response.ok) return response.blob();
      // The API allows 60 requests a minute, and a package can hold more files than that.
      if (response.status !== 429 || attempt >= 6)
        throw new Error(l("MP3 export failed. Choose WAV instead.", "មិនអាចបង្កើត MP3 បានទេ។ សូមជ្រើស WAV ជំនួស។"));
      await sleep(12_000);
    }
  }
  const encode = (pcm: Blob, signal: AbortSignal) =>
    project.value.export.format === "mp3"
      ? encodeRecording(pcm, (part) => encodePart(part, signal))
      : Promise.resolve(recording([pcm], 0));
  function download(blob: Blob, name: string) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  }
  const jsonFile = (value: unknown) => new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const textFile = (value: string) => new Blob([value], { type: "text/plain;charset=utf-8" });
  const root = () => planAssets(project.value, new Map()).root;
  const finish = async (mix: Mix) => (project.value.export.normalize ? normalizePeak(mix.pcm) : mix.pcm);

  /** The file for these scenes: dialogue alone, or the full mix once the scenes have sound. */
  async function sceneFile(scenes: Scene[], signal: AbortSignal) {
    if (!sound.hasSound(scenes)) return encode(await finish(mixScenes(project.value, scenes, audio)), signal);
    return project.value.export.format === "mp3" ? encode(await sound.pcm(scenes), signal) : (await sound.wav(scenes)).file;
  }
  const exportScenes = (scenes: Scene[], name: string) =>
    perform("export", async (signal) => {
      if (mixScenes(project.value, scenes, audio).rows.length)
        download(await sceneFile(scenes, signal), `${root()}-${name}.${project.value.export.format}`);
    });
  /** Where each clip's file sits in the package. A sound that may not be handed over alone has none. */
  function clipPaths(plan: ReturnType<typeof planAssets>) {
    const paths = new Map<string, string>();
    const lines = new Map(allLines(project.value).map((entry) => [entry.dialogueId, entry.id]));
    for (const chapter of plan.manifest.chapters as { scenes: { lines: { id: string; file: string | null }[] }[] }[])
      for (const entry of chapter.scenes.flatMap((item) => item.lines))
        if (entry.file && lines.has(entry.id)) paths.set(lines.get(entry.id)!, entry.file);
    const sounds = [...sound.studio.assets.value.values()].filter((asset) => asset.standalone);
    for (const asset of sounds) paths.set(asset.id, `sounds/${asset.kind}/${fileSlug(asset.name, asset.kind)}-${asset.id.slice(0, 8)}.mp3`);
    return paths;
  }
  const exportTimeline = () => {
    const scenes = allScenes(project.value);
    download(jsonFile(timelineFile(project.value, sound.timeline(scenes).timeline, clipPaths(planAssets(project.value, audio)))), root() + "-timeline.json");
  };
  const exportStems = () =>
    perform("export", async () => {
      const scenes = allScenes(project.value);
      for (const stem of STEMS) download((await sound.wav(scenes, stem.tracks)).file, `${root()}-${stem.name}.wav`);
    });
  const exportLine = (entry: DialogueLine) =>
    perform("export", async (signal) => {
      const pcm = takeAudio(entry, audio.get(chosenTake(entry)?.audio ?? ""));
      if (pcm) download(await encode(pcm, signal), `${root()}-${entry.dialogueId}.${project.value.export.format}`);
    });
  const exportSubtitles = () =>
    download(textFile(mixScenes(project.value, allScenes(project.value), audio).srt), root() + ".srt");
  const exportProject = () => download(jsonFile(portableProject(project.value)), root() + ".json");
  const exportPackage = () =>
    perform("export", async (signal) => {
      const { Zip, ZipPassThrough } = await import("fflate");
      const plan = planAssets(project.value, audio);
      const whole = mixScenes(project.value, allScenes(project.value), audio);
      const scenes = allScenes(project.value);
      const built = sound.timeline(scenes).timeline;
      const paths = clipPaths(plan);
      const used = new Set(built.clips.flatMap((clip) => (clip.assetId && paths.has(clip.assetId) ? [clip.assetId] : [])));
      const files: [string, () => Blob | Promise<Blob>][] = [
        ["manifest.json", () => jsonFile(plan.manifest)],
        ["timeline.json", () => jsonFile(timelineFile(project.value, built, paths))],
        ["subtitles.srt", () => textFile(whole.srt)],
        ["project.json", () => jsonFile(portableProject(project.value))],
        [`full.${project.value.export.format}`, () => sceneFile(scenes, signal)],
        ...(sound.hasSound(scenes)
          ? STEMS.map(({ name, tracks }) => [`stems/${name}.wav`, async () => (await sound.wav(scenes, tracks)).file] as [string, () => Promise<Blob>])
          : []),
        ...[...used].map((id) => [paths.get(id)!, async () => (await fetch(sound.studio.url(id))).blob()] as [string, () => Promise<Blob>]),
        ...plan.clips.map(({ path, pcm }) => [path, () => encode(pcm, signal)] as [string, () => Promise<Blob>]),
        ...plan.scenes.map(
          ({ path, scene: entry }) =>
            [path, () => sceneFile([entry], signal)] as [string, () => Promise<Blob>],
        ),
      ];
      progress.total = files.length;
      // Written as a stream of blobs, so a long project never has to fit in memory twice.
      const parts: BlobPart[] = [];
      const zip = new Zip((problem, chunk) => {
        if (problem) throw problem;
        parts.push(new Blob([new Uint8Array(chunk)]));
      });
      for (const [path, make] of files) {
        signal.throwIfAborted();
        const entry = new ZipPassThrough(`${plan.root}/${path}`);
        zip.add(entry);
        entry.push(new Uint8Array(await (await make()).arrayBuffer()), true);
        progress.done++;
      }
      zip.end();
      download(new Blob(parts, { type: "application/zip" }), plan.root + ".zip");
    });

  async function open() {
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    const used = new Set(allLines(project.value).flatMap((entry) => entry.takes.map((take) => take.audio)));
    try {
      for (const [id, pcm] of await loadAudio(project.value.id, used)) audio.set(id, pcm);
      // Storage can be cleared by the browser. A take without its recording must not count as finished.
      for (const entry of allLines(project.value)) {
        if (entry.takes.every((take) => audio.has(take.audio))) continue;
        entry.takes = entry.takes.filter((take) => audio.has(take.audio));
        if (!chosenTake(entry)) entry.takeId = entry.approvedKey = "";
      }
    } catch {
      error.value = l("Saved audio could not be read.", "មិនអាចអានសំឡេងដែលបានរក្សាទុកទេ។");
    }
    loaded.value = true;
    void sound.open();
    await recover();
  }
  async function close() {
    // A running job is remembered in the project and collected when it is opened again.
    closed = true;
    sound.close();
    clearInterval(ticker);
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", hidden);
    release();
    stopWatching();
    if (saving.value === "saving" || saving.value === "failed") await save();
  }

  return {
    sound, exportTimeline, exportStems,
    l, project, audio, loaded, scene, sceneId, line, lineId, member, memberId, inspecting, selectLine,
    saving, save, open, close,
    playing, play, listen, playTake, playable, playScenes,
    task, busy, progress, error, notice, cooldown, generate, cancel, previewVoice,
    exportScenes, exportLine, exportSubtitles, exportProject, exportPackage,
  };
}
export type Production = ReturnType<typeof createProduction>;
export const productionKey: InjectionKey<Production> = Symbol("production");
export function useProduction() {
  const production = inject(productionKey);
  if (!production) throw new Error("No open production");
  return production;
}
export type { CastMember };
