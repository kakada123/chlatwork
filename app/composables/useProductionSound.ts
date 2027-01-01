import type { Ref } from "vue";
import type { AudioEstimate, AudioKind } from "../../api/src/audio-studio/audio-contract";
import { useSoundStudio } from "~/composables/useSoundStudio";
import { StudioError } from "~/lib/voice-production/engine";
import { lineAudio, mixScenes } from "~/lib/voice-production/export";
import { MIX_RATE, renderTimeline, voiceBuffer, wavFile, toPcm16, type RenderOptions } from "~/lib/voice-production/mixdown";
import { allScenes, hash, type Project, type Scene } from "~/lib/voice-production/project";
import {
  CueHistory, adoptAsset, allCues, applyPlan, buildTimeline, createCue, cueKey, cueRequest, cueState, pendingCues,
  planInput, scenesToPlan, type SoundCue, type TrackId,
} from "~/lib/voice-production/soundscape";

interface Host {
  project: Ref<Project>;
  scene: Ref<Scene>;
  audio: ReadonlyMap<string, Blob>;
  inspecting: Ref<"line" | "voice" | "cue">;
  l: (en: string, km: string) => string;
}

/** The sound side of an open production: cues, their generation, the multi-track mix and undo. */
export function createProductionSound({ project, scene, audio, inspecting, l }: Host) {
  const studio = useSoundStudio();
  const error = ref("");
  const planning = ref(false);
  const working = ref(0);
  const cueId = ref("");
  const cue = computed(() => scene.value.cues.find((entry) => entry.id === cueId.value));
  function selectCue(next: SoundCue) {
    cueId.value = next.id;
    inspecting.value = "cue";
  }
  const sceneOf = (target: SoundCue) => allScenes(project.value).find((entry) => entry.cues.some((item) => item.id === target.id));

  function explain(problem: unknown) {
    const status = problem instanceof StudioError ? problem.status : 0;
    if (status === 401) return l("Sign in again to continue.", "សូមចូលគណនីម្ដងទៀត។");
    if (status === 413) return l("Your sound library is full. Delete sounds you no longer use.", "បណ្ណាល័យសំឡេងពេញហើយ។ សូមលុបសំឡេងដែលលែងប្រើ។");
    if (status === 429) return l("A sound limit was reached. Finished sounds are kept. Try again later.", "ដល់កម្រិតបង្កើតសំឡេង។ សំឡេងដែលរួចត្រូវបានរក្សាទុក។ សូមសាកម្ដងទៀតពេលក្រោយ។");
    if (status === 503 || status === 404) return l("Sound generation is not set up on this site yet.", "មុខងារបង្កើតសំឡេងមិនទាន់បានដំឡើងនៅឡើយទេ។");
    if (problem instanceof TypeError) return l("Connection lost. Finished sounds are kept.", "ដាច់ការតភ្ជាប់។ សំឡេងដែលរួចត្រូវបានរក្សាទុក។");
    return (problem as Error).message;
  }

  // ---- Undo ----
  const history = new CueHistory();
  const steps = ref(0);
  /** Call before changing cues, so the change can be taken back. */
  function record() {
    history.record(toRaw(project.value));
    steps.value++;
  }
  const canUndo = computed(() => (void steps.value, history.canUndo));
  const canRedo = computed(() => (void steps.value, history.canRedo));
  function travel(step: "undo" | "redo") {
    // Through the proxy, so the editor and the autosave both see the restored cues.
    if (history[step](project.value)) steps.value++;
  }

  function addCue(kind: AudioKind, details: Partial<SoundCue> = {}) {
    record();
    const added = createCue(kind, project.value.sound.mode, details);
    scene.value.cues.push(added);
    selectCue(scene.value.cues.at(-1)!);
    return scene.value.cues.at(-1)!;
  }
  function removeCue(target: SoundCue) {
    const home = sceneOf(target);
    if (!home) return;
    record();
    if (target.jobId) void studio.cancelJob(target.jobId).catch(() => {});
    home.cues = home.cues.filter((entry) => entry.id !== target.id);
  }
  function accept(targets: SoundCue[]) {
    record();
    for (const target of targets) target.proposed = false;
  }

  // ---- Generation ----
  let abort = new AbortController();
  const requestsOf = (cues: readonly SoundCue[]) => cues.map((entry) => cueRequest(entry, project.value.sound.mode));
  /** Requests, cost and cache savings for these cues, before anything is spent. */
  const estimate = (cues: readonly SoundCue[]): Promise<AudioEstimate> => studio.estimate(requestsOf(cues));

  /** Collects queued sounds into their cues. Also run after a reload, for jobs started earlier. */
  async function collect() {
    const waiting = allCues(project.value).filter((entry) => entry.jobId);
    if (!waiting.length) return;
    working.value++;
    try {
      await studio.follow([...new Set(waiting.map((entry) => entry.jobId))], abort.signal, (jobs) => {
        for (const entry of allCues(project.value)) {
          if (!entry.jobId) continue;
          const job = jobs.find((item) => item.id === entry.jobId);
          if (job && ["queued", "running", "waiting"].includes(job.state)) continue;
          // The request it was queued for decides whether the cue is current, not the cue as edited since.
          if (job?.state === "completed" && job.assetId) Object.assign(entry, { assetId: job.assetId, jobId: "", error: "" });
          else Object.assign(entry, { jobId: "", assetKey: entry.assetId ? entry.assetKey : "", error: job?.state === "failed" ? job.error || "Generation failed" : "" });
        }
      });
    } catch (problem) {
      error.value = explain(problem);
    } finally {
      working.value--;
    }
  }
  /** Generates what is missing or changed. Sounds the library already holds cost nothing. */
  async function generate(cues: readonly SoundCue[]) {
    const pending = pendingCues(cues);
    if (!pending.length) return;
    error.value = "";
    working.value++;
    try {
      const keys = pending.map(cueKey);
      const { tickets } = await studio.enqueue(requestsOf(pending));
      pending.forEach((entry, i) => {
        const ticket = tickets[i]!;
        // An edit made while the request was on its way belongs to the next generation.
        if (cueKey(entry) !== keys[i]) return;
        if (ticket.assetId) adoptAsset(entry, ticket.assetId);
        else if (ticket.jobId) Object.assign(entry, { jobId: ticket.jobId, assetKey: keys[i], assetId: "", error: "" });
        else entry.error = ticket.problem ?? "";
      });
      if (tickets.some((ticket) => ticket.assetId)) await studio.refresh().catch(() => {});
    } catch (problem) {
      error.value = explain(problem);
    } finally {
      working.value--;
    }
    await collect();
  }
  async function cancel(target: SoundCue) {
    if (!target.jobId) return;
    await studio.cancelJob(target.jobId).catch(() => {});
    Object.assign(target, { jobId: "", assetKey: target.assetId ? target.assetKey : "" });
  }

  /** One analysis request for every scene whose text changed. Results arrive as proposals to review. */
  async function analyse(scenes: readonly Scene[]) {
    const mode = project.value.sound.mode;
    const changed = scenesToPlan(scenes, mode, hash);
    if (!changed.length) return 0;
    error.value = "";
    planning.value = true;
    try {
      const plan = await studio.plan(planInput(project.value, changed), mode);
      record();
      applyPlan(project.value, plan, mode, hash);
      return changed.length;
    } catch (problem) {
      error.value = explain(problem);
      return 0;
    } finally {
      planning.value = false;
    }
  }

  // ---- Mixing ----
  const lengths = computed(() => new Map([...studio.assets.value].map(([id, asset]) => [id, asset.durationMs])));
  const hasSound = (scenes: readonly Scene[]) =>
    scenes.some((entry) => entry.cues.some((item) => cueState(item) !== "proposed" && lengths.value.has(item.assetId)));
  function timeline(scenes: readonly Scene[]) {
    const mix = mixScenes(project.value, scenes as Scene[], audio);
    return { mix, timeline: buildTimeline(scenes, mix.rows, lengths.value, mix.durationMs) };
  }
  async function render(scenes: readonly Scene[], options: RenderOptions) {
    const built = timeline(scenes);
    const sources = new Map<string, AudioBuffer>();
    for (const clip of built.timeline.clips) {
      const key = clip.lineId ?? clip.assetId!;
      if (sources.has(key) || (options.tracks && !options.tracks.includes(clip.track))) continue;
      if (clip.assetId) sources.set(key, await studio.buffer(clip.assetId));
      else {
        const line = built.mix.rows.find((row) => row.line.id === clip.lineId)!.line;
        sources.set(key, await voiceBuffer(lineAudio(project.value, line, audio)!));
      }
    }
    return { ...built, ...(await renderTimeline(built.timeline, sources, options)) };
  }
  /** The finished mix as a WAV file at full quality. */
  async function wav(scenes: readonly Scene[], tracks?: readonly TrackId[]) {
    const mixed = await render(scenes, { rate: MIX_RATE, channels: 2, tracks });
    return { ...mixed, file: wavFile(mixed.channels, mixed.rate) };
  }
  /** The mix as the 24 kHz mono PCM the MP3 encoder takes. */
  async function pcm(scenes: readonly Scene[]) {
    const mixed = await render(scenes, { rate: 24000, channels: 1 });
    return new Blob([toPcm16(mixed.channels)]);
  }

  async function open() {
    try {
      await studio.load(project.value.owner);
    } catch (problem) {
      // The voice studio works without it. Cues simply cannot be generated or heard until it answers.
      if (allCues(project.value).length) error.value = explain(problem);
      return;
    }
    // A sound deleted from the library elsewhere leaves its cue needing a new one.
    for (const entry of allCues(project.value))
      if (entry.assetId && !entry.jobId && !studio.assets.value.has(entry.assetId)) Object.assign(entry, { assetId: "", assetKey: "" });
    void collect();
  }
  const close = () => abort.abort();

  return {
    studio, error, planning, working, cueId, cue, selectCue, addCue, removeCue, accept, record,
    canUndo, canRedo, undo: () => travel("undo"), redo: () => travel("redo"),
    estimate, generate, cancel, analyse, lengths, hasSound, timeline, wav, pcm, open, close,
  };
}
export type ProductionSound = ReturnType<typeof createProductionSound>;
