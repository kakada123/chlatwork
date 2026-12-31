// Mixing and files. All audio is 24 kHz mono 16-bit PCM, so one millisecond is exactly 48 bytes.
import type { Line } from "../../../api/src/text-to-voice/studio-contract.ts";
import { timeline } from "../studio-export.ts";
import { voiceCharacters } from "../voice-characters.ts";
import {
  chosenTake,
  lineState,
  type DialogueLine,
  type Project,
  type Scene,
} from "./project.ts";

export const BYTES_PER_MS = 48;
export const durationMs = (pcm: Blob) => Math.round(pcm.size / BYTES_PER_MS);

/** The chosen recording with its cuts, or nothing while the line still needs one. */
export function lineAudio(project: Project, line: DialogueLine, audio: ReadonlyMap<string, Blob>) {
  if (lineState(project, line) !== "ready") return undefined;
  return takeAudio(line, audio.get(chosenTake(line)!.audio));
}
export function takeAudio(line: DialogueLine, pcm: Blob | undefined) {
  if (!pcm) return undefined;
  const start = line.trimStartMs * BYTES_PER_MS;
  const end = pcm.size - line.trimEndMs * BYTES_PER_MS;
  // Cuts longer than the recording would silence the line. Play it whole instead.
  return start < end && (start || end < pcm.size) ? pcm.slice(start, end) : pcm;
}

export interface MixRow { line: DialogueLine; startMs: number; endMs: number }
export interface Mix { pcm: Blob; rows: MixRow[]; srt: string; skipped: number; durationMs: number }

/** Plays scenes in order. Lines without a current recording are skipped and counted. */
export function mixScenes(project: Project, scenes: readonly Scene[], audio: ReadonlyMap<string, Blob>): Mix {
  const { lineGapMs, sceneGapMs, speakerNames } = project.export;
  const names = new Map(project.cast.map((member) => [member.id, member.name]));
  const lines: DialogueLine[] = [];
  const items: Line[] = [];
  const clips: Blob[] = [];
  let skipped = 0;
  for (const scene of scenes) {
    let first = true;
    for (const line of scene.lines) {
      const pcm = lineAudio(project, line, audio);
      if (!pcm) {
        if (line.text.trim()) skipped++;
        continue;
      }
      const gap = !items.length ? 0 : first ? sceneGapMs : lineGapMs;
      first = false;
      lines.push(line);
      clips.push(pcm);
      items.push({
        spokenText: (speakerNames ? names.get(line.actorId) + ": " : "") + line.text.trim(),
        pauseBeforeMs: line.pauseBeforeMs + gap,
        pauseAfterMs: line.pauseAfterMs,
      } as Line);
    }
  }
  const mix = timeline(items, clips);
  return {
    pcm: mix.pcm,
    srt: mix.srt,
    rows: mix.rows.map(({ startMs, endMs }, i) => ({ line: lines[i]!, startMs, endMs })),
    skipped,
    durationMs: durationMs(mix.pcm),
  };
}

const SLICE = 4_800_000;
async function* samples(pcm: Blob) {
  for (let at = 0; at < pcm.size; at += SLICE)
    yield new Int16Array(await pcm.slice(at, Math.min(pcm.size, at + SLICE)).arrayBuffer());
}
/** One gain for the whole mix, so its loudest sample reaches the target and the balance is unchanged. */
export async function normalizePeak(pcm: Blob, targetDb = -1) {
  let peak = 0;
  for await (const part of samples(pcm)) for (const value of part) peak = Math.max(peak, Math.abs(value));
  if (!peak) return pcm;
  const gain = (32767 * 10 ** (targetDb / 20)) / peak;
  const parts: BlobPart[] = [];
  for await (const part of samples(pcm)) parts.push(part.map((value) => Math.round(value * gain)));
  return new Blob(parts);
}

// Letters only, close to how Khmer names are usually typed. It makes readable file names, not spelling.
const consonants: Record<string, string> = Object.fromEntries(
  ("ក=k ខ=kh គ=k ឃ=kh ង=ng ច=ch ឆ=ch ជ=ch ឈ=ch ញ=nh ដ=d ឋ=th ឌ=d ឍ=th ណ=n ត=t ថ=th ទ=t ធ=th ន=n " +
    "ប=b ផ=ph ព=p ភ=ph ម=m យ=y រ=r ល=l វ=v ស=s ហ=h ឡ=l អ=a ឥ=e ឦ=ey ឧ=u ឪ=ov ឫ=rue ឬ=rue ឯ=ae ឱ=ao ឲ=ao ឳ=ov")
    .split(" ")
    .map((pair) => pair.split("=") as [string, string]),
);
const vowels: Record<string, string> = Object.fromEntries(
  "ា=a ិ=i ី=ey ឹ=oe ឺ=eu ុ=o ូ=u ួ=uo ើ=aeu ឿ=oea ៀ=ie េ=e ែ=ae ៃ=ai ោ=ao ៅ=ao ំ=om ះ=h"
    .split(" ")
    .map((pair) => pair.split("=") as [string, string]),
);
export function fileSlug(name: string, fallback: string) {
  const known = voiceCharacters.find((character) => character.name.includes(name.trim()));
  const latin = Array.from((known?.name[0] ?? name).normalize("NFC"))
    .map((letter) =>
      /[០-៩]/u.test(letter)
        ? String(letter.charCodeAt(0) - 0x17e0)
        : (consonants[letter] ?? vowels[letter] ?? (/[\u1780-\u17ff\u200b]/u.test(letter) ? "" : letter)),
    )
    .join("");
  return (
    latin
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/, "") || fallback
  );
}

/** Two people with the same written name still get separate file names. */
export function castSlugs(project: Project) {
  const used = new Set<string>();
  return new Map(
    project.cast.map((member, i) => {
      const base = fileSlug(member.name, "voice-" + (i + 1));
      let slug = base;
      for (let n = 2; used.has(slug); n++) slug = base + "-" + n;
      used.add(slug);
      return [member.id, slug];
    }),
  );
}

const pad = (value: number, size: number) => String(value).padStart(size, "0");
export interface AssetPlan {
  root: string;
  manifest: Record<string, unknown>;
  clips: { path: string; pcm: Blob }[];
  scenes: { path: string; scene: Scene }[];
}

/** Paths and manifest for the game-ready ZIP. Every line is listed, with file null while it has no audio. */
export function planAssets(project: Project, audio: ReadonlyMap<string, Blob>): AssetPlan {
  const { format } = project.export;
  const slugs = castSlugs(project);
  const clips: AssetPlan["clips"] = [];
  const sceneFiles: AssetPlan["scenes"] = [];
  const events: Record<string, string[]> = {};
  const chapters = project.chapters.map((chapter, c) => ({
    id: chapter.id,
    title: chapter.title,
    scenes: chapter.scenes.map((scene, s) => {
      const directory = `chapter-${pad(c + 1, 2)}/scene-${pad(s + 1, 2)}`;
      const mix = mixScenes(project, [scene], audio);
      const sceneFile = `${directory}/scene.${format}`;
      if (mix.rows.length) sceneFiles.push({ path: sceneFile, scene });
      return {
        id: scene.id,
        title: scene.title,
        audio: mix.rows.length ? sceneFile : null,
        durationMs: mix.durationMs,
        lines: scene.lines
          .filter((line) => line.text.trim())
          .map((line, i) => {
            const member = project.cast.find((actor) => actor.id === line.actorId);
            const pcm = lineAudio(project, line, audio);
            const file = pcm ? `${directory}/${pad(i + 1, 3)}-${slugs.get(line.actorId) ?? "voice"}.${format}` : null;
            if (pcm && file) clips.push({ path: file, pcm });
            if (line.eventKey) (events[line.eventKey] ??= []).push(line.dialogueId);
            const at = mix.rows.find((row) => row.line === line);
            return {
              id: line.dialogueId,
              file,
              speaker: member?.name ?? "",
              speakerId: slugs.get(line.actorId) ?? "",
              text: line.text.trim(),
              emotion: line.emotion || member?.defaultEmotion || "natural",
              event: line.event || null,
              eventKey: line.eventKey || null,
              next: [...line.next],
              durationMs: pcm ? durationMs(pcm) : 0,
              pauseBeforeMs: line.pauseBeforeMs,
              pauseAfterMs: line.pauseAfterMs,
              sceneStartMs: at?.startMs ?? null,
              sceneEndMs: at?.endMs ?? null,
            };
          }),
      };
    }),
  }));
  return {
    root: fileSlug(project.title, "voice-project"),
    clips,
    scenes: sceneFiles,
    manifest: {
      format: "chlatwork-dialogue-manifest",
      version: 1,
      project: project.title,
      kind: project.kind,
      audio: { format, sampleRate: 24000, channels: 1 },
      subtitles: "subtitles.srt",
      cast: project.cast.map((member) => ({
        id: slugs.get(member.id),
        name: member.name,
        gender: member.gender,
        ageGroup: member.ageGroup,
        language: member.language,
        voice: member.voiceId,
      })),
      events,
      chapters,
    },
  };
}
