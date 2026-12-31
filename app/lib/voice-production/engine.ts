// Turns project lines into Voice Studio jobs. The API allows one running job per account, 20 actors
// per job and hands over audio only when a job ends. Small batches therefore lift the cast limit,
// and each finished batch is saved before the next is paid for.
import { capabilities } from "../../../api/src/text-to-voice/studio-contract.ts";
import {
  allLines,
  lineKey,
  lineState,
  lineVoice,
  usedDictionary,
  type DialogueLine,
  type PendingJob,
  type Project,
  type Take,
} from "./project.ts";

export const BATCH_LINES = 6;
export const BATCH_TEXT = 6000;

export interface BatchLine {
  id: string;
  key: string;
}
export interface Batch {
  lines: BatchLine[];
  body: Record<string, unknown>;
}

/** Lines the button would pay for. Unchanged, empty and duplicate recordings are left out. */
export const pendingLines = (project: Project, lines: readonly DialogueLine[]) =>
  lines.filter((line) => !["ready", "empty"].includes(lineState(project, line)));

/** A recording made anywhere in this project with exactly this configuration. */
export function findRecording(project: Project, key: string): Take | undefined {
  for (const line of allLines(project)) {
    const take = line.takes.find((entry) => entry.key === key);
    if (take) return take;
  }
  return undefined;
}

/** Gemini calls needed, before any retry. The API splits long lines at its own chunk limit. */
export const estimateRequests = (project: Project, lines: readonly DialogueLine[]) => {
  const keys = new Set<string>();
  return lines.reduce((total, line) => {
    const key = lineKey(project, line);
    if (keys.has(key)) return total;
    keys.add(key);
    return total + Math.max(1, Math.ceil(Array.from(line.text).length / capabilities.chunkLimit));
  }, 0);
};

export function planBatches(project: Project, lines: readonly DialogueLine[], take = ""): Batch[] {
  const batches: Batch[] = [];
  const planned = new Set<string>();
  let size = 0;
  let voices = new Map<string, string>();
  const dictionary = usedDictionary(project);
  for (const line of lines) {
    const voice = lineVoice(project, line);
    const key = lineKey(project, line);
    // The same words in the same voice need one recording, however many lines use it.
    if (!voice || !line.text.trim() || planned.has(key)) continue;
    planned.add(key);
    let batch = batches.at(-1);
    if (!batch || batch.lines.length >= BATCH_LINES || size + line.text.length > BATCH_TEXT) {
      batch = {
        lines: [],
        body: {
          mode: "multi", actors: [], segments: [], dictionary,
          trim: project.trim, compress: project.compress, verify: project.verify,
        },
      };
      batches.push(batch);
      voices = new Map();
      size = 0;
    }
    size += line.text.length;
    // A line with its own voice settings becomes an actor of its own for this request only.
    const { avatar: _avatar, id: _id, ...actor } = voice;
    const identity = JSON.stringify(actor);
    let actorId = voices.get(identity);
    if (!actorId) {
      actorId = "v" + voices.size;
      voices.set(identity, actorId);
      (batch.body.actors as unknown[]).push({ ...actor, id: actorId });
    }
    batch.lines.push({ id: line.id, key });
    (batch.body.segments as unknown[]).push({
      id: line.id,
      actorId,
      sceneId: "1",
      spokenText: line.text,
      emotion: line.emotion,
      actingInstructions: line.delivery.trim(),
      pauseBeforeMs: 0,
      pauseAfterMs: 0,
      trimStartMs: 0,
      trimEndMs: 0,
      // The speaker was confirmed when the script was added to the project.
      confirmed: true,
      take,
    });
  }
  return batches;
}

export class StudioError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export interface JobResult {
  id: string;
  bytes: number;
  backupBytes: number;
  error?: string;
  warning?: string;
  check?: string;
  heard?: string;
}
export interface JobStatus {
  state: "running" | "finished" | "cancelled";
  results: JobResult[];
  waitingMs?: number;
  retryAfterMs?: number;
  dailyLimit?: boolean;
}
export interface Transport {
  start(body: unknown): Promise<{ id: string }>;
  status(id: string): Promise<JobStatus>;
  audio(id: string): Promise<Blob>;
  cancel(id: string): Promise<unknown>;
}
export interface Hooks {
  signal: AbortSignal;
  sleep: (ms: number) => Promise<void>;
  /** Called with the job before waiting on it, and with nothing once its audio is safe. */
  onJob: (job?: PendingJob) => void | Promise<void>;
  onClip: (line: BatchLine, pcm: Blob, result: JobResult) => void | Promise<void>;
  onFailed: (line: BatchLine, message: string) => void;
  onProgress: (finished: number, waitingMs: number) => void;
}
export type Outcome =
  | { state: "done" | "cancelled" }
  | { state: "quota"; retryAfterMs: number; daily: boolean }
  | { state: "stopped"; message: string };

const POLL_MS = 2000;
const POLL_FAILURES = 5;
const START_ATTEMPTS = 4;
const START_WAIT_MS = 5000;
// Per-account allowances. Every further line would be refused as well, so the run ends there.
const exhausted = /^(?:Speech|Studio) limit reached$/;

/** Waits for one job and hands over everything it finished, also when it was cancelled. */
export async function collect(job: PendingJob, transport: Transport, hooks: Hooks): Promise<Outcome> {
  let status: JobStatus;
  let failures = 0;
  let cancelled = false;
  for (;;) {
    if (hooks.signal.aborted && !cancelled) {
      cancelled = true;
      await transport.cancel(job.id).catch(() => {});
    }
    try {
      status = await transport.status(job.id);
      failures = 0;
    } catch (error) {
      // A lost connection does not stop the job, so asking again costs nothing.
      const gone = error instanceof StudioError && [401, 404].includes(error.status);
      if (gone || ++failures >= POLL_FAILURES) throw error;
      await hooks.sleep(POLL_MS * failures);
      continue;
    }
    hooks.onProgress(status.results.length, status.waitingMs ?? 0);
    if (status.state !== "running") break;
    await hooks.sleep(POLL_MS);
  }
  let blocked = "";
  if (status.results.length) {
    const audio = await transport.audio(job.id);
    if (audio.size !== status.results.reduce((sum, r) => sum + r.bytes + r.backupBytes, 0))
      throw new StudioError("Incomplete audio", 502);
    let offset = 0;
    for (const result of status.results) {
      const line = job.lines.find((entry) => entry.id === result.id);
      const pcm = audio.slice(offset, offset + result.bytes);
      offset += result.bytes + result.backupBytes;
      if (!line) continue;
      if (result.error || !result.bytes) {
        hooks.onFailed(line, result.error || "Generation failed");
        if (exhausted.test(result.error ?? "")) blocked = result.error!;
      } else await hooks.onClip(line, pcm, result);
    }
  }
  await hooks.onJob(undefined);
  if (hooks.signal.aborted) return { state: "cancelled" };
  if (status.retryAfterMs !== undefined)
    return { state: "quota", retryAfterMs: status.retryAfterMs, daily: !!status.dailyLimit };
  return blocked ? { state: "stopped", message: blocked } : { state: "done" };
}

async function start(batch: Batch, transport: Transport, hooks: Hooks) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await transport.start(batch.body);
    } catch (error) {
      // Another tab, or a job that is just ending, holds the account's one slot.
      if (!(error instanceof StudioError) || error.status !== 429 || attempt >= START_ATTEMPTS || hooks.signal.aborted)
        throw error;
      await hooks.sleep(START_WAIT_MS * attempt);
    }
  }
}

export async function runBatches(batches: readonly Batch[], transport: Transport, hooks: Hooks): Promise<Outcome> {
  let finished = 0;
  for (const batch of batches) {
    const step: Hooks = { ...hooks, onProgress: (n, waiting) => hooks.onProgress(finished + n, waiting) };
    for (let attempt = 1; ; attempt++) {
      if (hooks.signal.aborted) return { state: "cancelled" };
      const { id } = await start(batch, transport, hooks);
      const job = { id, lines: batch.lines };
      await hooks.onJob(job);
      try {
        const outcome = await collect(job, transport, step);
        if (outcome.state !== "done") return outcome;
        break;
      } catch (error) {
        // The API keeps jobs in memory. After a restart the same request simply starts again, once.
        if (!(error instanceof StudioError) || error.status !== 404 || attempt > 1) throw error;
        await hooks.onJob(undefined);
      }
    }
    finished += batch.lines.length;
  }
  return { state: "done" };
}
