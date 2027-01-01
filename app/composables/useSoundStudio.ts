import type {
  AudioAssetView,
  AudioEstimate,
  AudioJobView,
  AudioKind,
  AudioProviderInfo,
  AudioRequest,
  AudioUsage,
  GenerationMode,
  PlanScene,
  PlanSceneInput,
} from "../../api/src/audio-studio/audio-contract";
import { StudioError } from "~/lib/voice-production/engine";
import { decodeSound } from "~/lib/voice-production/mixdown";

const ROOT = "/api/audio-studio/";
// Slower than the voice poll: both can run at once, and the API allows 60 requests a minute.
const POLL_MS = 4000;

export interface SoundOptions { providers: AudioProviderInfo[]; planning: boolean; usage: AudioUsage }

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(ROOT + path, {
    method,
    // Every write is JSON, also an empty one. The proxy refuses anything else.
    ...(method === "GET" ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }),
  });
  if (!response.ok) {
    const message = (await response.json().catch(() => null))?.message;
    throw new StudioError(String(Array.isArray(message) ? message[0] : message || "Sound studio unavailable"), response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

// One library for the signed-in person, shared by every open project and dialog.
const options = shallowRef<SoundOptions>();
const assets = shallowRef(new Map<string, AudioAssetView>());
const loaded = ref(false);
const buffers = new Map<string, Promise<AudioBuffer>>();
let loading: Promise<void> | undefined;
let owner = "";

export function useSoundStudio() {
  async function refresh() {
    const [nextOptions, list] = await Promise.all([call<SoundOptions>("options"), call<AudioAssetView[]>("assets")]);
    options.value = nextOptions;
    assets.value = new Map(list.map((asset) => [asset.id, asset]));
    loaded.value = true;
  }
  /** Loads the library once for an account. Later callers share the result. */
  function load(account: string) {
    if (account !== owner) {
      // Another person signed in on this tab. Nothing of the previous library may remain.
      owner = account;
      loading = undefined;
      loaded.value = false;
      assets.value = new Map();
      buffers.clear();
    }
    loading ??= refresh().catch((error) => {
      loading = undefined;
      throw error;
    });
    return loading;
  }
  const kinds = computed(() => {
    const able = new Set<AudioKind>();
    for (const provider of options.value?.providers ?? []) if (provider.configured) provider.kinds.forEach((kind) => able.add(kind));
    return able;
  });
  const put = (asset: AudioAssetView) => (assets.value = new Map(assets.value).set(asset.id, asset));

  /** The decoded sound. Its bytes never change, so the browser's own cache answers repeat visits. */
  function buffer(id: string) {
    let decoded = buffers.get(id);
    if (!decoded) {
      decoded = fetch(ROOT + "assets/" + id + "/audio")
        .then((response) => {
          if (!response.ok) throw new StudioError("Sound unavailable", response.status);
          return response.arrayBuffer();
        })
        .then(decodeSound);
      buffers.set(id, decoded);
      decoded.catch(() => buffers.delete(id));
    }
    return decoded;
  }

  /** Waits until none of the jobs is queued, running or waiting. Unknown IDs are reported as gone. */
  async function follow(ids: string[], signal: AbortSignal, onUpdate: (jobs: AudioJobView[]) => void) {
    let failures = 0;
    for (;;) {
      let jobs: AudioJobView[];
      try {
        jobs = await call<AudioJobView[]>("jobs?ids=" + ids.slice(0, 100).join(","));
        failures = 0;
      } catch (error) {
        if ((error instanceof StudioError && error.status === 401) || ++failures >= 5) throw error;
        jobs = [];
      }
      if (!failures) {
        onUpdate(jobs);
        const active = jobs.filter((job) => ["queued", "running", "waiting"].includes(job.state)).map((job) => job.id);
        if (jobs.some((job) => job.state === "completed")) await refresh().catch(() => {});
        ids = active;
        if (!ids.length) return;
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      if (signal.aborted) return;
    }
  }

  return {
    options, assets, loaded, kinds, load, refresh, buffer, follow,
    url: (id: string) => ROOT + "assets/" + id + "/audio",
    estimate: (requests: AudioRequest[]) => call<AudioEstimate>("estimate", "POST", { requests }),
    enqueue: (requests: AudioRequest[], priority = 0) => call<AudioEstimate>("jobs", "POST", { requests, priority }),
    cancelJob: (id: string) => call<AudioJobView>("jobs/" + id + "/cancel", "POST"),
    plan: (scenes: PlanSceneInput[], mode: GenerationMode) => call<PlanScene[]>("plan", "POST", { scenes, mode }),
    async patch(id: string, patch: Partial<Pick<AudioAssetView, "name" | "favorite" | "collection">>) {
      put(await call<AudioAssetView>("assets/" + id, "PATCH", patch));
    },
    async duplicate(id: string) {
      put(await call<AudioAssetView>("assets/" + id + "/duplicate", "POST"));
    },
    async remove(id: string) {
      await call<void>("assets/" + id, "DELETE");
      const next = new Map(assets.value);
      next.delete(id);
      assets.value = next;
      buffers.delete(id);
    },
  };
}
export type SoundStudio = ReturnType<typeof useSoundStudio>;
