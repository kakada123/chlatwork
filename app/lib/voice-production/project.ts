// The production project: chapters, scenes, a cast of any size and the takes recorded for each line.
// Everything read back from storage or a file passes through parseProject, so the rest of the
// editor can rely on the values being ones the API accepts.
import {
  capabilities,
  type VoiceActor,
} from "../../../api/src/text-to-voice/studio-contract.ts";
import { presetProblems, type PresetLimits } from "../voice-characters.ts";
import { parseCues, parseSound, type SoundCue, type SoundSettings } from "./soundscape.ts";

export type ProductionKind = "story" | "game" | "podcast";
export const productionKinds: readonly ProductionKind[] = ["story", "game", "podcast"];

/** What a game does with a line. The studio only stores it for the manifest. */
export const gameEvents = ["", "cutscene", "choice", "success", "failure", "reaction"] as const;
export type GameEvent = (typeof gameEvents)[number];

export type CastMember = VoiceActor & { avatar: string };
export type VoiceOverride = Partial<Pick<VoiceActor, "voiceId" | "speakingStyle" | "speed" | "pitch">>;

export interface Take {
  id: string;
  /** Address of the PCM in the audio store. Identical lines share one recording. */
  audio: string;
  /** Configuration the take was generated from. */
  key: string;
  at: number;
  bytes: number;
  warning?: string;
  check?: string;
  heard?: string;
}

export interface DialogueLine {
  id: string;
  actorId: string;
  text: string;
  emotion: string;
  delivery: string;
  pauseBeforeMs: number;
  pauseAfterMs: number;
  /** Cuts are applied while mixing, so changing them never needs a new recording. */
  trimStartMs: number;
  trimEndMs: number;
  override: VoiceOverride;
  takes: Take[];
  takeId: string;
  /** Configuration the chosen take was accepted for. A later edit makes the line out of date. */
  approvedKey: string;
  error: string;
  /** Stable reference for game code. It survives reordering and rewording. */
  dialogueId: string;
  event: GameEvent;
  eventKey: string;
  next: string[];
}
export interface Scene {
  id: string;
  title: string;
  lines: DialogueLine[];
  /** Sound effects, ambience and music around the dialogue. */
  cues: SoundCue[];
  /** What the sound analysis last read here, so an unchanged scene is not analysed again. */
  planKey: string;
}
export interface Chapter { id: string; title: string; scenes: Scene[] }
export interface Pronunciation { word: string; reading: string }
export interface ExportSettings {
  format: "wav" | "mp3";
  lineGapMs: number;
  sceneGapMs: number;
  normalize: boolean;
  speakerNames: boolean;
}
/** A generation request the API accepted, kept so a reload can collect what it already paid for. */
export interface PendingJob { id: string; lines: { id: string; key: string }[] }

export interface Project {
  format: typeof PROJECT_FORMAT;
  version: 1;
  id: string;
  owner: string;
  revision: number;
  updatedAt: number;
  kind: ProductionKind;
  title: string;
  cast: CastMember[];
  chapters: Chapter[];
  dictionary: Pronunciation[];
  trim: boolean;
  compress: boolean;
  verify: boolean;
  export: ExportSettings;
  sound: SoundSettings;
  nextDialogueNumber: number;
  job?: PendingJob;
}

export const PROJECT_FORMAT = "chlatwork-voice-project";
export const projectLimits = {
  title: 120,
  text: 12000,
  delivery: 300,
  pause: 10000,
  trim: 600000,
  takes: 8,
  lines: 5000,
  key: 80,
  file: 20_000_000,
} as const;
/** The bounds studio.dto.ts enforces. tests/voice-production.test.ts keeps them in step. */
export const apiLimits: PresetLimits & { dictionary: number; word: number; reading: number } = {
  name: 80,
  tone: 40,
  trait: 60,
  instructions: 500,
  speed: { min: 0.7, max: 1.4 },
  pitch: { min: -3, max: 3 },
  dictionary: 30,
  word: 80,
  reading: 100,
};

export const uid = () => crypto.randomUUID();
const allVoices = [...capabilities.voices.female, ...capabilities.voices.male];
export const voicesOf = (gender: VoiceActor["gender"]) =>
  gender === "any" ? allVoices : capabilities.voices[gender];

const baseVoice: Omit<VoiceActor, "id" | "name"> = {
  gender: "any",
  ageGroup: "adult",
  provider: "gemini",
  voiceId: "Kore",
  language: "km",
  accent: "",
  texture: "",
  tone: "",
  speed: 1,
  pitch: 0,
  defaultEmotion: "natural",
  speakingStyle: "casual conversation",
  instructions: "",
};
export function createMember(details: Partial<CastMember> & { name: string }): CastMember {
  return {
    ...baseVoice,
    avatar: (Array.from(details.name.trim())[0] ?? "?").toUpperCase(),
    id: uid(),
    ...details,
  };
}

export function createLine(project: Project, actorId: string, details: Partial<DialogueLine> = {}): DialogueLine {
  return {
    id: uid(),
    actorId,
    text: "",
    emotion: "",
    delivery: "",
    pauseBeforeMs: 0,
    pauseAfterMs: 0,
    trimStartMs: 0,
    trimEndMs: 0,
    override: {},
    takes: [],
    takeId: "",
    approvedKey: "",
    error: "",
    event: "",
    eventKey: "",
    next: [],
    ...details,
    dialogueId: details.dialogueId || newDialogueId(project),
  };
}
/** Numbers are never reused, so an ID already wired into a game cannot come to mean another line. */
export function newDialogueId(project: Project) {
  const used = new Set(allLines(project).map((line) => line.dialogueId));
  for (;;) {
    const id = "dlg-" + String(project.nextDialogueNumber++).padStart(4, "0");
    if (!used.has(id)) return id;
  }
}
export const createScene = (title: string): Scene => ({ id: uid(), title, lines: [], cues: [], planKey: "" });
export const createChapter = (title: string, scenes: Scene[]): Chapter => ({ id: uid(), title, scenes });

export function createProject(owner: string, kind: ProductionKind, title: string): Project {
  return {
    format: PROJECT_FORMAT,
    version: 1,
    id: uid(),
    owner,
    revision: 0,
    updatedAt: Date.now(),
    kind,
    title,
    cast: [],
    chapters: [],
    dictionary: [],
    trim: true,
    compress: false,
    verify: false,
    export: { format: "wav", lineGapMs: 250, sceneGapMs: 1000, normalize: false, speakerNames: false },
    sound: parseSound(undefined),
    nextDialogueNumber: 1,
  };
}

export const allScenes = (project: Project) => project.chapters.flatMap((chapter) => chapter.scenes);
export const allLines = (project: Project) => allScenes(project).flatMap((scene) => scene.lines);

/** The cast member's voice with this line's own changes on top. */
export function lineVoice(project: Project, line: DialogueLine): CastMember | undefined {
  const member = project.cast.find((actor) => actor.id === line.actorId);
  if (!member) return undefined;
  const { voiceId, ...rest } = line.override;
  // A recast character may no longer fit the voice chosen for one line. The API would refuse it.
  return {
    ...member,
    ...rest,
    ...(voiceId && voicesOf(member.gender).includes(voiceId) ? { voiceId } : {}),
  };
}

export const usedDictionary = (project: Project) =>
  project.dictionary.filter((row) => row.word.trim() && row.reading.trim());

/** 106 bits from two seeded cyrb53 passes. Synchronous, so every edit can be compared while typing. */
export function hash(text: string) {
  const pass = (seed: number) => {
    let a = 0xdeadbeef ^ seed;
    let b = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      a = Math.imul(a ^ code, 2654435761);
      b = Math.imul(b ^ code, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, "0");
  };
  return pass(0) + pass(0x9e3779b9);
}

/**
 * Identifies the sound of a line: only what changes the recording is included. Names, pauses, cuts
 * and scenes are left out, and so is a pronunciation this line does not contain.
 */
export function lineKey(project: Project, line: DialogueLine) {
  const voice = lineVoice(project, line);
  if (!voice) return "";
  const { id: _id, name: _name, avatar: _avatar, defaultEmotion, ...performance } = voice;
  let spoken = line.text;
  for (const { word, reading } of usedDictionary(project)) spoken = spoken.replaceAll(word, () => reading);
  const sound = Object.keys(performance).sort().map((key) => performance[key as keyof typeof performance]);
  return hash(JSON.stringify([
    sound, line.emotion || defaultEmotion, line.delivery.trim(), spoken, project.trim, project.compress,
  ]));
}

export const chosenTake = (line: DialogueLine) => line.takes.find((take) => take.id === line.takeId);
export type LineState = "empty" | "missing" | "outdated" | "ready" | "failed";
export function lineState(project: Project, line: DialogueLine): LineState {
  if (!line.text.trim()) return "empty";
  if (chosenTake(line) && line.approvedKey === lineKey(project, line)) return "ready";
  if (line.error) return "failed";
  return line.takes.length ? "outdated" : "missing";
}

/** Choosing a take accepts it for the line as it is now, even when it was recorded with other settings. */
export function approveTake(project: Project, line: DialogueLine, takeId: string) {
  line.takeId = takeId;
  line.approvedKey = lineKey(project, line);
  line.error = "";
}
export function addTake(line: DialogueLine, take: Take) {
  line.takes.push(take);
  line.takeId = take.id;
  line.approvedKey = take.key;
  line.error = "";
  while (line.takes.length > projectLimits.takes) line.takes.shift();
}

export function duplicateLine(project: Project, line: DialogueLine) {
  const copy = JSON.parse(JSON.stringify(line)) as DialogueLine;
  // Two lines cannot answer to one ID, so the copy gets its own.
  return createLine(project, line.actorId, { ...copy, id: uid(), dialogueId: "", eventKey: "", next: [] });
}

export function dialogueProblems(project: Project) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  const lines = allLines(project);
  for (const { dialogueId } of lines) (seen.has(dialogueId) ? duplicates : seen).add(dialogueId);
  const dangling = lines.flatMap((line) =>
    line.next.filter((id) => !seen.has(id)).map((id) => ({ from: line.dialogueId, to: id })),
  );
  return { duplicates: [...duplicates], dangling };
}

// ---- Reading saved data ----

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const objects = (value: unknown) => (Array.isArray(value) ? value.filter(isObject) : []);
const text = (value: unknown, max: number, fallback = "") =>
  typeof value === "string" ? value.slice(0, max) : fallback;
const whole = (value: unknown, max: number, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : fallback;
/** Reads a number field. An empty or impossible entry becomes a usable value, also on screen. */
export function milliseconds(event: Event, max: number) {
  const input = event.target as HTMLInputElement;
  const value = whole(input.value.trim() ? Number(input.value) : 0, max);
  input.value = String(value);
  return value;
}
const idOf = (value: unknown) =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,50}$/.test(value) ? value : uid();
export const cleanDialogueId = (value: string) => value.trim().replace(/[^\p{L}\p{M}\p{N}_.:-]+/gu, "-").slice(0, 80);

function parseMember(raw: Raw): CastMember {
  const name = text(raw.name, apiLimits.name).trim() || "Actor";
  const member = createMember({ name, id: idOf(raw.id) });
  const avatar = text(raw.avatar, 16).trim();
  if (avatar) member.avatar = avatar;
  for (const key of Object.keys(baseVoice) as (keyof typeof baseVoice)[])
    if (raw[key] !== undefined) (member as unknown as Raw)[key] = raw[key];
  for (const key of presetProblems(member, apiLimits)) (member as unknown as Raw)[key] = baseVoice[key];
  // Resetting the gender or the voice alone can still leave a pair the API refuses.
  if (!voicesOf(member.gender).includes(member.voiceId)) member.voiceId = voicesOf(member.gender)[0]!;
  return member;
}
function parseOverride(value: unknown): VoiceOverride {
  if (!isObject(value)) return {};
  const candidate = { ...baseVoice, ...value } as typeof baseVoice;
  const bad = presetProblems({ ...candidate, gender: "any" }, apiLimits);
  return Object.fromEntries(
    (["voiceId", "speakingStyle", "speed", "pitch"] as const)
      .filter((key) => value[key] !== undefined && !bad.includes(key))
      .map((key) => [key, value[key]]),
  );
}
function parseTakes(value: unknown): Take[] {
  return objects(value)
    .filter((raw) => typeof raw.audio === "string" && typeof raw.key === "string")
    .slice(-projectLimits.takes)
    .map((raw) => ({
      id: idOf(raw.id),
      audio: raw.audio as string,
      key: raw.key as string,
      at: whole(raw.at, Number.MAX_SAFE_INTEGER),
      bytes: whole(raw.bytes, 100_000_000),
      ...(raw.warning ? { warning: text(raw.warning, 300) } : {}),
      ...(raw.check ? { check: text(raw.check, 200) } : {}),
      ...(raw.heard ? { heard: text(raw.heard, projectLimits.text) } : {}),
    }));
}
function parseLine(project: Project, raw: Raw): DialogueLine {
  const emotion = text(raw.emotion, 40);
  const line = createLine(project, idOf(raw.actorId), {
    id: idOf(raw.id),
    text: text(raw.text, projectLimits.text),
    emotion: capabilities.emotions.includes(emotion) ? emotion : "",
    delivery: text(raw.delivery, projectLimits.delivery),
    pauseBeforeMs: whole(raw.pauseBeforeMs, projectLimits.pause),
    pauseAfterMs: whole(raw.pauseAfterMs, projectLimits.pause),
    trimStartMs: whole(raw.trimStartMs, projectLimits.trim),
    trimEndMs: whole(raw.trimEndMs, projectLimits.trim),
    override: parseOverride(raw.override),
    takes: parseTakes(raw.takes),
    takeId: text(raw.takeId, 50),
    approvedKey: text(raw.approvedKey, projectLimits.key),
    error: text(raw.error, 300),
    dialogueId: cleanDialogueId(text(raw.dialogueId, 80)) || "pending",
    event: gameEvents.includes(raw.event as GameEvent) ? (raw.event as GameEvent) : "",
    eventKey: text(raw.eventKey, projectLimits.key),
    next: Array.isArray(raw.next)
      ? raw.next.filter((id): id is string => typeof id === "string").map(cleanDialogueId).filter(Boolean).slice(0, 20)
      : [],
  });
  return line;
}

function parseCurrent(raw: Raw, owner: string): Project {
  const kind = productionKinds.includes(raw.kind as ProductionKind) ? (raw.kind as ProductionKind) : "story";
  const project = createProject(owner, kind, text(raw.title, projectLimits.title).trim() || "Untitled");
  project.id = idOf(raw.id);
  project.revision = whole(raw.revision, Number.MAX_SAFE_INTEGER);
  project.updatedAt = whole(raw.updatedAt, Number.MAX_SAFE_INTEGER, Date.now());
  project.nextDialogueNumber = Math.max(1, whole(raw.nextDialogueNumber, 1_000_000, 1));
  project.cast = objects(raw.cast).map(parseMember);
  project.dictionary = objects(raw.dictionary)
    .slice(0, apiLimits.dictionary)
    .map((row) => ({ word: text(row.word, apiLimits.word), reading: text(row.reading, apiLimits.reading) }));
  for (const key of ["trim", "compress", "verify"] as const)
    if (typeof raw[key] === "boolean") project[key] = raw[key];
  if (isObject(raw.export)) {
    const saved = raw.export;
    project.export = {
      format: saved.format === "mp3" ? "mp3" : "wav",
      lineGapMs: whole(saved.lineGapMs, projectLimits.pause, 250),
      sceneGapMs: whole(saved.sceneGapMs, projectLimits.pause, 1000),
      normalize: saved.normalize === true,
      speakerNames: saved.speakerNames === true,
    };
  }
  project.chapters = objects(raw.chapters).map((chapter, i) => ({
    id: idOf(chapter.id),
    title: text(chapter.title, projectLimits.title) || String(i + 1),
    scenes: objects(chapter.scenes).map((scene, j) => {
      const lines = objects(scene.lines).map((line) => parseLine(project, line));
      return {
        id: idOf(scene.id),
        title: text(scene.title, projectLimits.title) || String(j + 1),
        lines,
        cues: parseCues(scene.cues, new Set(lines.map((line) => line.id))),
        planKey: text(scene.planKey, projectLimits.key),
      };
    }),
  }));
  project.sound = parseSound(raw.sound);
  if (isObject(raw.job) && /^[a-f0-9]{64}$/.test(String(raw.job.id)))
    project.job = {
      id: raw.job.id as string,
      lines: objects(raw.job.lines).map((line) => ({ id: text(line.id, 50), key: text(line.key, projectLimits.key) })),
    };
  return project;
}

/** The JSON that AI Voice Studio has always downloaded: one list of segments labelled with a scene. */
function parseStudioScript(raw: Raw, owner: string, title: string): Project {
  const project = createProject(owner, "story", title);
  project.cast = objects(raw.actors).map(parseMember);
  project.dictionary = objects(raw.dictionary)
    .slice(0, apiLimits.dictionary)
    .map((row) => ({ word: text(row.word, apiLimits.word), reading: text(row.reading, apiLimits.reading) }));
  for (const key of ["trim", "compress", "verify"] as const) project[key] = raw[key] === true;
  // That editor added no silence of its own between lines.
  project.export.lineGapMs = project.export.sceneGapMs = 0;
  const scenes: Scene[] = [];
  let label: unknown;
  for (const segment of objects(raw.segments)) {
    // A scene label can return later in the script. Order matters more than grouping, so it starts again.
    if (!scenes.length || segment.sceneId !== label) {
      label = segment.sceneId;
      scenes.push(createScene(text(segment.sceneId, projectLimits.title) || String(scenes.length + 1)));
    }
    scenes.at(-1)!.lines.push(
      parseLine(project, { ...segment, text: segment.spokenText, delivery: segment.actingInstructions, dialogueId: "" }),
    );
  }
  project.chapters = [createChapter("1", scenes)];
  return project;
}

/** Throws when the data is not a project at all. Anything repairable is repaired instead of lost. */
export function parseProject(raw: unknown, owner: string, title = "Untitled"): Project {
  if (!isObject(raw)) throw new Error("Invalid project");
  let project: Project;
  if (raw.format === PROJECT_FORMAT) {
    if (raw.version !== 1) throw new Error("Newer project version");
    project = parseCurrent(raw, owner);
  } else if (Array.isArray(raw.actors) && Array.isArray(raw.segments)) project = parseStudioScript(raw, owner, title);
  else throw new Error("Invalid project");

  if (allLines(project).length > projectLimits.lines) throw new Error("Project too large");
  if (!project.cast.length) project.cast.push(createMember({ name: "Narrator" }));
  if (!project.chapters.length) project.chapters.push(createChapter("1", []));
  if (!allScenes(project).length) project.chapters[0]!.scenes.push(createScene("1"));
  const ids = new Set<string>();
  const unique = (item: { id: string }) => {
    if (ids.has(item.id)) item.id = uid();
    ids.add(item.id);
  };
  const cast = new Set(project.cast.map((member) => member.id));
  for (const scene of allScenes(project)) {
    unique(scene);
    for (const line of scene.lines) {
      unique(line);
      if (!cast.has(line.actorId)) line.actorId = project.cast[0]!.id;
      if (line.dialogueId === "pending") line.dialogueId = newDialogueId(project);
      if (!chosenTake(line)) line.takeId = line.approvedKey = "";
    }
  }
  return project;
}

/** A file for another device or person: recordings, account and running work stay behind. */
export function portableProject(project: Project) {
  const { owner: _owner, revision: _revision, job: _job, ...shared } = JSON.parse(JSON.stringify(project)) as Project;
  for (const chapter of shared.chapters)
    for (const scene of chapter.scenes) {
      for (const line of scene.lines) Object.assign(line, { takes: [], takeId: "", approvedKey: "", error: "" });
      // Library sounds belong to an account. Elsewhere the cue keeps its description and is generated again.
      for (const cue of scene.cues) Object.assign(cue, { assetId: "", assetKey: "", jobId: "", error: "" });
    }
  return shared;
}
