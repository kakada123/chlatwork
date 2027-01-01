// Sound effects, ambience and music placed around a scene's dialogue. A cue is tied to a line, not
// to a time, so it stays in step when a line is re-recorded, reordered or given a pause.
import {
  audioKinds,
  audioLimits,
  defaultMode,
  generationModes,
  modeSeconds,
  type AudioKind,
  type AudioRequest,
  type GenerationMode,
  type PlanScene,
  type PlanSceneInput,
} from "../../../api/src/audio-studio/audio-contract.ts";
import type { MixRow } from "./export.ts";
import type { Project, Scene } from "./project.ts";

export interface SoundCue {
  id: string;
  kind: AudioKind;
  label: string;
  /** English description sent to the provider. */
  prompt: string;
  /** Length asked of the provider. A bed is looped locally to fill the scene. */
  seconds: number;
  /** 0 shares the sound with every cue of the same prompt. Another number asks for its own. */
  variation: number;
  /** The library sound in use, and the request it was accepted for. */
  assetId: string;
  assetKey: string;
  /** A queued generation, kept so a reload collects it instead of asking again. */
  jobId: string;
  error: string;
  /** The line it accompanies. Empty for a bed, which covers the scene. */
  lineId: string;
  offsetMs: number;
  volume: number;
  fadeInMs: number;
  fadeOutMs: number;
  /** Playback speed. Varying it locally makes one effect sound like several. */
  rate: number;
  /** Suggested by the story analysis and not yet accepted. Proposals are never generated or mixed. */
  proposed: boolean;
}
export interface SoundSettings {
  mode: GenerationMode;
}
export const soundLimits = { cues: 24, offset: 600000, fade: 20000, volume: 1.5, rate: { min: 0.5, max: 2 } } as const;
export const isBed = (kind: AudioKind) => kind !== "sfx";

const newId = () => crypto.randomUUID();
export function createCue(kind: AudioKind, mode: GenerationMode, details: Partial<SoundCue> = {}): SoundCue {
  return {
    id: newId(),
    kind,
    label: "",
    prompt: "",
    seconds: modeSeconds[mode][kind],
    variation: 0,
    assetId: "",
    assetKey: "",
    jobId: "",
    error: "",
    lineId: "",
    offsetMs: 0,
    volume: isBed(kind) ? 0.25 : 0.8,
    fadeInMs: isBed(kind) ? 800 : 0,
    fadeOutMs: isBed(kind) ? 1500 : 0,
    rate: 1,
    proposed: false,
    ...details,
  };
}

/** What decides the generated sound. Placement, volume, fades and speed are applied locally. */
export const cueKey = (cue: SoundCue) =>
  JSON.stringify([cue.kind, cue.prompt.trim().replace(/\s+/g, " ").toLowerCase(), cue.seconds, cue.variation]);
export const cueRequest = (cue: SoundCue, mode: GenerationMode): AudioRequest => ({
  kind: cue.kind,
  prompt: cue.prompt.trim(),
  seconds: cue.seconds,
  loop: isBed(cue.kind),
  mode,
  variation: cue.variation,
  name: cue.label.trim() || undefined,
});

export type CueState = "proposed" | "empty" | "missing" | "pending" | "outdated" | "ready" | "failed";
export function cueState(cue: SoundCue): CueState {
  if (cue.proposed) return "proposed";
  if (cue.prompt.trim().length < 3 && !cue.assetId) return "empty";
  if (cue.jobId) return "pending";
  if (cue.assetId) return cue.assetKey === cueKey(cue) ? "ready" : "outdated";
  return cue.error ? "failed" : "missing";
}
/** Cues the Generate button would send. Finished, proposed and already queued ones are left alone. */
export const pendingCues = (cues: readonly SoundCue[]) =>
  cues.filter((cue) => ["missing", "outdated", "failed"].includes(cueState(cue)));
export function adoptAsset(cue: SoundCue, assetId: string) {
  Object.assign(cue, { assetId, assetKey: cueKey(cue), jobId: "", error: "" });
}
export const allCues = (project: Project) =>
  project.chapters.flatMap((chapter) => chapter.scenes.flatMap((scene) => scene.cues));

// ---- Story to Soundscape ----

/** Identifies what the analysis read. An unchanged scene is never analysed twice. */
export function planKey(scene: Scene, mode: GenerationMode, hash: (text: string) => string) {
  return hash(JSON.stringify([mode, scene.title, scene.lines.map((line) => [line.id, line.actorId, line.text])]));
}
export function planInput(project: Project, scenes: readonly Scene[]): PlanSceneInput[] {
  const names = new Map(project.cast.map((member) => [member.id, member.name]));
  return scenes.map((scene) => ({
    id: scene.id,
    title: scene.title,
    lines: scene.lines
      .filter((line) => line.text.trim())
      .map((line) => ({ id: line.id, speaker: names.get(line.actorId) ?? "", text: line.text })),
  }));
}
/** Scenes whose text changed since they were analysed, cut to what one request may carry. */
export function scenesToPlan(scenes: readonly Scene[], mode: GenerationMode, hash: (text: string) => string) {
  let size = 0;
  return scenes.filter((scene) => {
    const text = scene.lines.reduce((sum, line) => sum + line.text.length, 0);
    if (!text || scene.planKey === planKey(scene, mode, hash)) return false;
    size += text;
    return size <= audioLimits.planText;
  }).slice(0, audioLimits.planScenes);
}

// Small local detunes. They cost nothing and keep a repeated effect from sounding copied.
const RATES = [1, 0.94, 1.06, 0.9, 1.1];
/**
 * Puts an analysis into its scenes as proposals. Accepted and hand-made cues are kept. A sound the
 * project already has is reused: Economy and Balanced vary a repeated effect locally, and only
 * Quality asks for a second generation.
 */
export function applyPlan(project: Project, plan: readonly PlanScene[], mode: GenerationMode, hash: (text: string) => string) {
  const uses = new Map<string, number>();
  const known = new Map<string, SoundCue>();
  for (const cue of allCues(project)) {
    if (cue.proposed) continue;
    const prompt = cue.prompt.trim().toLowerCase();
    uses.set(prompt, (uses.get(prompt) ?? 0) + 1);
    if (cue.assetId && cueState(cue) === "ready") known.set(prompt, cue);
  }
  for (const scene of project.chapters.flatMap((chapter) => chapter.scenes)) {
    const found = plan.find((entry) => entry.id === scene.id);
    if (!found) continue;
    const kept = scene.cues.filter((cue) => !cue.proposed);
    const fresh: SoundCue[] = [];
    for (const item of found.cues) {
      const prompt = item.prompt.trim().toLowerCase();
      // The scene already has this sound, accepted earlier or added by hand.
      if (kept.some((cue) => cue.kind === item.kind && cue.prompt.trim().toLowerCase() === prompt)) continue;
      if (isBed(item.kind) && kept.some((cue) => cue.kind === item.kind)) continue;
      if (kept.length + fresh.length >= soundLimits.cues) break;
      const seen = uses.get(prompt) ?? 0;
      uses.set(prompt, seen + 1);
      const cue = createCue(item.kind, mode, {
        label: item.label,
        prompt: item.prompt,
        lineId: item.lineId,
        offsetMs: item.offsetMs,
        volume: item.volume,
        proposed: true,
      });
      if (!isBed(item.kind)) {
        cue.seconds = mode === "quality" ? item.seconds : Math.min(item.seconds, modeSeconds[mode].sfx);
        if (mode === "quality") cue.variation = Math.min(seen, 2);
        else cue.rate = RATES[seen % RATES.length]!;
      }
      const owned = known.get(prompt);
      if (owned && owned.kind === cue.kind && cueKey({ ...cue, seconds: owned.seconds, variation: owned.variation }) === owned.assetKey)
        Object.assign(cue, { seconds: owned.seconds, variation: owned.variation, assetId: owned.assetId, assetKey: owned.assetKey });
      fresh.push(cue);
    }
    scene.cues = [...kept, ...fresh];
    scene.planKey = planKey(scene, mode, hash);
  }
}

// ---- Timeline ----

export type TrackId = "voice" | AudioKind;
export const trackIds: readonly TrackId[] = ["voice", "sfx", "ambience", "music"];
export interface TimelineClip {
  id: string;
  track: TrackId;
  sceneId: string;
  /** Voice clips: the line and who speaks it. */
  lineId?: string;
  actorId?: string;
  /** Sound clips: the cue and the library sound. */
  cueId?: string;
  assetId?: string;
  label: string;
  startMs: number;
  durationMs: number;
  volume: number;
  fadeInMs: number;
  fadeOutMs: number;
  rate: number;
  loop: boolean;
}
export interface Timeline {
  clips: TimelineClip[];
  durationMs: number;
  /** Sounds left out because they have no audio yet. */
  skipped: number;
}
export interface SceneSpan { scene: Scene; startMs: number; endMs: number }

/** Where each scene's dialogue starts and ends in a mix. A scene without recorded lines has no span. */
export function sceneSpans(scenes: readonly Scene[], rows: readonly MixRow[]): SceneSpan[] {
  return scenes.flatMap((scene) => {
    const own = rows.filter((row) => scene.lines.includes(row.line));
    return own.length ? [{ scene, startMs: own[0]!.startMs, endMs: own.at(-1)!.endMs }] : [];
  });
}

/**
 * Every clip of a mix on one clock. `lengths` gives the natural length of each library sound.
 * A bed runs for its whole scene, and carries on unbroken when the next scene uses the same one.
 */
export function buildTimeline(
  scenes: readonly Scene[],
  rows: readonly MixRow[],
  lengths: ReadonlyMap<string, number>,
  voiceMs: number,
): Timeline {
  const clips: TimelineClip[] = rows.map((row) => ({
    id: row.line.id,
    track: "voice",
    sceneId: scenes.find((scene) => scene.lines.includes(row.line))?.id ?? "",
    lineId: row.line.id,
    actorId: row.line.actorId,
    label: row.line.text.trim().slice(0, 60),
    startMs: row.startMs,
    durationMs: row.endMs - row.startMs,
    volume: 1,
    fadeInMs: 0,
    fadeOutMs: 0,
    rate: 1,
    loop: false,
  }));
  let skipped = 0;
  const beds = new Map<AudioKind, TimelineClip>();
  const spans = sceneSpans(scenes, rows);
  for (const scene of scenes) {
    const span = spans.find((entry) => entry.scene === scene);
    const active = scene.cues.filter((cue) => !cue.proposed);
    const continued = new Set<AudioKind>();
    for (const cue of active) {
      const natural = lengths.get(cue.assetId);
      if (!span || !cue.assetId || !natural) {
        skipped++;
        continue;
      }
      const base = { cueId: cue.id, assetId: cue.assetId, sceneId: scene.id, label: cue.label || cue.prompt, volume: cue.volume, rate: cue.rate };
      if (isBed(cue.kind)) {
        const startMs = Math.max(0, span.startMs + cue.offsetMs);
        const endMs = span.endMs + cue.fadeOutMs;
        const running = beds.get(cue.kind);
        continued.add(cue.kind);
        if (running && running.assetId === cue.assetId && running.volume === cue.volume && running.rate === cue.rate) {
          running.durationMs = endMs - running.startMs;
          running.fadeOutMs = cue.fadeOutMs;
          continue;
        }
        const clip: TimelineClip = {
          ...base, id: cue.id, track: cue.kind, startMs, durationMs: Math.max(0, endMs - startMs),
          fadeInMs: cue.fadeInMs, fadeOutMs: cue.fadeOutMs, loop: true,
        };
        beds.set(cue.kind, clip);
        clips.push(clip);
        continue;
      }
      const row = rows.find((entry) => entry.line.id === cue.lineId);
      const anchor = row?.startMs ?? span.startMs;
      clips.push({
        ...base, id: cue.id, track: "sfx", startMs: Math.max(0, anchor + cue.offsetMs),
        durationMs: Math.round(natural / cue.rate), fadeInMs: cue.fadeInMs, fadeOutMs: cue.fadeOutMs, loop: false,
      });
    }
    // A scene without the bed ends it, so it cannot resume two scenes later as if it had never stopped.
    for (const kind of beds.keys()) if (span && !continued.has(kind)) beds.delete(kind);
  }
  for (const clip of clips) {
    const fades = clip.fadeInMs + clip.fadeOutMs;
    // Fades longer than the clip would overlap. Shrink them in proportion.
    if (fades > clip.durationMs && fades) {
      clip.fadeInMs = Math.floor((clip.fadeInMs / fades) * clip.durationMs);
      clip.fadeOutMs = Math.floor((clip.fadeOutMs / fades) * clip.durationMs);
    }
  }
  return { clips, skipped, durationMs: Math.max(voiceMs, ...clips.map((clip) => clip.startMs + clip.durationMs)) };
}

export interface TimelineFile {
  format: "chlatwork-audio-timeline";
  version: 1;
  project: string;
  durationMs: number;
  tracks: { id: TrackId; clips: (TimelineClip & { path: string | null; text?: string; actor?: string })[] }[];
}
/**
 * The mix as data, for PixiJS, Remotion, FFmpeg or a game to rebuild or follow. `paths` maps a
 * voice line or a library sound to its file in the package. A sound whose licence forbids isolated
 * files has no path: it is heard in the mix files only.
 */
export function timelineFile(project: Project, timeline: Timeline, paths: ReadonlyMap<string, string>): TimelineFile {
  const lines = new Map(project.chapters.flatMap((c) => c.scenes.flatMap((s) => s.lines)).map((line) => [line.id, line]));
  const cast = new Map(project.cast.map((member) => [member.id, member.name]));
  return {
    format: "chlatwork-audio-timeline",
    version: 1,
    project: project.title,
    durationMs: timeline.durationMs,
    tracks: trackIds.map((id) => ({
      id,
      clips: timeline.clips
        .filter((clip) => clip.track === id)
        .sort((a, b) => a.startMs - b.startMs)
        .map((clip) => {
          const line = clip.lineId ? lines.get(clip.lineId) : undefined;
          return {
            ...clip,
            // Game code refers to a line by its stable dialogue ID.
            ...(line ? { id: line.dialogueId, text: line.text.trim(), actor: cast.get(line.actorId) ?? "" } : {}),
            path: paths.get(clip.lineId ?? clip.assetId ?? "") ?? null,
          };
        }),
    })),
  };
}

// ---- Undo ----

/** Snapshots of the cues of a project, so placing and editing sound can be undone. */
export class CueHistory {
  private past: string[] = [];
  private future: string[] = [];
  private readonly limit: number;
  constructor(limit = 60) {
    this.limit = limit;
  }
  private static read = (project: Project) =>
    JSON.stringify(project.chapters.flatMap((chapter) => chapter.scenes.map((scene) => [scene.id, scene.cues])));
  private static write(project: Project, state: string) {
    const saved = new Map(JSON.parse(state) as [string, SoundCue[]][]);
    for (const chapter of project.chapters)
      for (const scene of chapter.scenes) scene.cues = saved.get(scene.id) ?? scene.cues;
  }
  /** Call before a change. */
  record(project: Project) {
    const state = CueHistory.read(project);
    if (this.past.at(-1) === state) return;
    this.past.push(state);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  undo(project: Project) {
    const state = this.past.pop();
    if (state === undefined) return false;
    this.future.push(CueHistory.read(project));
    CueHistory.write(project, state);
    return true;
  }
  redo(project: Project) {
    const state = this.future.pop();
    if (state === undefined) return false;
    this.past.push(CueHistory.read(project));
    CueHistory.write(project, state);
    return true;
  }
}

// ---- Reading saved data ----

type Raw = Record<string, unknown>;
const bounded = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const string = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const uuid = (value: unknown) => (typeof value === "string" && /^[0-9a-f-]{36}$/.test(value) ? value : "");

export function parseCues(value: unknown, lineIds: ReadonlySet<string>): SoundCue[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((raw): raw is Raw => typeof raw === "object" && raw !== null && audioKinds.includes((raw as Raw).kind as AudioKind))
    .slice(0, soundLimits.cues)
    .map((raw) => {
      const kind = raw.kind as AudioKind;
      const base = createCue(kind, defaultMode);
      const lineId = typeof raw.lineId === "string" && lineIds.has(raw.lineId) ? raw.lineId : "";
      return {
        id: uuid(raw.id) || base.id,
        kind,
        label: string(raw.label, 60),
        prompt: string(raw.prompt, audioLimits.prompt),
        seconds: bounded(raw.seconds, 0.5, 600, base.seconds),
        variation: Math.round(bounded(raw.variation, 0, 99, 0)),
        assetId: uuid(raw.assetId),
        assetKey: uuid(raw.assetId) ? string(raw.assetKey, 600) : "",
        jobId: uuid(raw.jobId),
        error: string(raw.error, 200),
        lineId: isBed(kind) ? "" : lineId,
        offsetMs: Math.round(bounded(raw.offsetMs, -soundLimits.offset, soundLimits.offset, 0)),
        volume: bounded(raw.volume, 0, soundLimits.volume, base.volume),
        fadeInMs: Math.round(bounded(raw.fadeInMs, 0, soundLimits.fade, base.fadeInMs)),
        fadeOutMs: Math.round(bounded(raw.fadeOutMs, 0, soundLimits.fade, base.fadeOutMs)),
        rate: bounded(raw.rate, soundLimits.rate.min, soundLimits.rate.max, 1),
        proposed: raw.proposed === true,
      };
    });
}
export const parseSound = (value: unknown): SoundSettings => ({
  mode: generationModes.includes((value as Raw | null)?.mode as GenerationMode) ? ((value as Raw).mode as GenerationMode) : defaultMode,
});
