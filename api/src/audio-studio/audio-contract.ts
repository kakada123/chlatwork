// Shared by the API and the Nuxt app, so this file must stay free of imports.
// It describes non-speech audio only. Speech keeps its own contract in text-to-voice.

export const audioKinds = ['sfx', 'ambience', 'music'] as const;
export type AudioKind = (typeof audioKinds)[number];

export const generationModes = ['economy', 'balanced', 'quality'] as const;
export type GenerationMode = (typeof generationModes)[number];
export const defaultMode: GenerationMode = 'balanced';

export const audioLimits = {
  prompt: 400,
  name: 120,
  collection: 60,
  /** Requests accepted by one estimate or enqueue call. */
  batch: 40,
  /** Scenes and characters accepted by one soundscape analysis. */
  planScenes: 40,
  planText: 24000,
  planCues: 6,
  search: 80,
} as const;

/**
 * Generated length in seconds for each mode. Shorter clips cost less, and an ambience or a music
 * bed is looped locally, so only Quality pays for a long one.
 */
export const modeSeconds: Record<GenerationMode, Record<AudioKind, number>> = {
  economy: { sfx: 2, ambience: 8, music: 20 },
  balanced: { sfx: 3, ambience: 12, music: 30 },
  quality: { sfx: 5, ambience: 22, music: 60 },
};

export interface AudioRequest {
  kind: AudioKind;
  /** English works best with every provider. */
  prompt: string;
  seconds: number;
  /** Ask for a seamless loop where the provider can make one. */
  loop: boolean;
  mode: GenerationMode;
  /** Empty lets the API choose the cheapest configured provider for the kind. */
  provider?: string;
  /** A different number asks for another variation of the same prompt. */
  variation?: number;
  name?: string;
}

export interface AudioProviderInfo {
  id: string;
  label: string;
  kinds: AudioKind[];
  configured: boolean;
  /** Seconds a single request may produce, for each kind the provider supports. */
  seconds: Partial<Record<AudioKind, { min: number; max: number }>>;
  loops: boolean;
  /** Where the terms that cover the output are published. */
  licenseUrl: string;
  license: string;
  /**
   * False when the provider's terms forbid handing its output over as an isolated file. Such a
   * sound may be mixed and exported inside a production, never downloaded on its own or as a stem.
   */
  standalone: boolean;
}

export type AudioJobState = 'queued' | 'running' | 'waiting' | 'completed' | 'failed' | 'cancelled';

export interface AudioJobView {
  id: string;
  kind: AudioKind;
  prompt: string;
  provider: string;
  state: AudioJobState;
  /** When a waiting job will be tried again. */
  retryAt?: number;
  error?: string;
  assetId?: string;
  costUsd: number;
}

export interface AudioAssetView {
  id: string;
  kind: AudioKind;
  name: string;
  prompt: string;
  provider: string;
  model: string;
  hash: string;
  mimeType: string;
  bytes: number;
  durationMs: number;
  loop: boolean;
  favorite: boolean;
  collection: string;
  license: string;
  standalone: boolean;
  peaks: number[];
  costUsd: number;
  createdAt: number;
}

/** One line of an estimate or an enqueue answer, in request order. */
export interface AudioTicket {
  hash: string;
  provider: string;
  costUsd: number;
  /** The library already holds this sound, so nothing is requested. */
  assetId?: string;
  /** A job for the same sound, new or already waiting. */
  jobId?: string;
  /** Why the request cannot be made at all. */
  problem?: string;
}

export interface AudioEstimate {
  tickets: AudioTicket[];
  requests: number;
  cached: number;
  costUsd: number;
  savedUsd: number;
}

export interface AudioUsage {
  spentTodayUsd: number;
  dailyBudgetUsd: number;
  storedBytes: number;
  storageBytes: number;
  providers: { id: string; minute: number; rpm: number; day: number; rpd: number; blockedUntil?: number }[];
}

// ---- Story to Soundscape ----

export interface PlanSceneInput {
  id: string;
  title: string;
  lines: { id: string; speaker: string; text: string }[];
}
export interface PlanCue {
  kind: AudioKind;
  /** Short name in the story's language. */
  label: string;
  /** English description of the sound itself. */
  prompt: string;
  /** The line the sound belongs with. Empty for a bed that covers the scene. */
  lineId: string;
  /** Milliseconds from the start of that line. Negative plays before it. */
  offsetMs: number;
  seconds: number;
  /** 0 to 1. */
  volume: number;
}
export interface PlanScene {
  id: string;
  cues: PlanCue[];
}

/**
 * What decides the sound of a request. Names, favourites and collections are left out, so the same
 * sound is found again whatever it was called.
 */
export function requestIdentity(request: AudioRequest, provider: string, model: string) {
  return JSON.stringify([
    provider,
    model,
    request.kind,
    request.prompt.trim().replace(/\s+/g, ' ').toLowerCase(),
    Math.round(request.seconds * 10) / 10,
    request.loop,
    request.variation ?? 0,
  ]);
}

export const clampSeconds = (seconds: number, range: { min: number; max: number }) =>
  Math.min(range.max, Math.max(range.min, Math.round(seconds * 10) / 10));
