<script setup lang="ts">
import type {
  VoiceActor as Actor,
  Line,
  capabilities,
} from "../../api/src/text-to-voice/studio-contract";
import { timeline } from "~/lib/studio-export";
import { encodeRecording, recording } from "~/lib/gemini-speech";
import ModernCheckbox from "~/components/ModernCheckbox.vue";
import ModernFilePicker from "~/components/ModernFilePicker.vue";
import ModernSelect from "~/components/ModernSelect.vue";
import { Download } from "lucide-vue-next";
import VoiceCharacterLibrary from "~/components/voice/VoiceCharacterLibrary.vue";
import VoicePlayer from "~/components/voice/VoicePlayer.vue";
import VoicePronunciations from "~/components/voice/VoicePronunciations.vue";
import VoiceSettingsPanel from "~/components/voice/VoiceSettingsPanel.vue";
import { useLanguage } from "~/composables/useLanguage";
import {
  createVoice,
  isIncomplete,
  usedPronunciations,
  useVoiceSettings,
  voicePerformance,
  voiceSample,
  voicesFor,
  type Pronunciation,
} from "~/composables/useVoiceSettings";
import { useVoiceCharacters } from "~/composables/useVoiceCharacters";
import {
  approvedPreview,
  defaultCharacter,
  previewLine,
  type VoiceCharacter,
} from "~/lib/voice-characters";
import { readPreview, writePreview } from "~/lib/voice-preview-cache";
import { clock } from "~/lib/voice-waveform";
const original = defineModel<string>({ required: true });
const { user } = useAuth();
const { isKhmer } = useLanguage();
const { l, preset } = useVoiceSettings();
const { voiceOf } = useVoiceCharacters();
const mode = ref<"single" | "multi">("single");
const options = ref<typeof capabilities>();
const actors = ref<Actor[]>([]),
  lines = ref<Line[]>([]),
  notes = ref<string[]>([]);
const settings = reactive({
  trim: false,
  compress: false,
  verify: false,
  dictionary: [] as Pronunciation[],
});
const busy = ref(false),
  error = ref(""),
  progress = ref(""),
  job = ref(""),
  preview = ref("");
useReportToolActivity({ busy: () => busy.value, failed: () => Boolean(error.value) });
const single = computed(() => mode.value === "single");
// Text to Speech and Dialogue are the two modes of one editor. The library and history sit beside it.
const view = ref<"editor" | "library" | "history">("editor");
function open(next: "single" | "multi") {
  view.value = "editor";
  mode.value = next;
}
// On a desktop the studio takes exactly the screen left below the page header, and its panes
// scroll inside it. The header's height varies by language and account, so it is measured.
const shell = ref<HTMLElement>();
const fit = ref("");
function measure() {
  if (!shell.value) return;
  const top = shell.value.getBoundingClientRect().top + window.scrollY;
  fit.value = `calc(100dvh - ${Math.round(top)}px - 1rem)`;
}
onMounted(() => {
  measure();
  window.addEventListener("resize", measure);
});
onBeforeUnmount(() => window.removeEventListener("resize", measure));
// Only one cast member's settings are open at a time, so a large cast does not become a long form.
const activeActorId = ref("");
const activeActor = computed(
  () => actors.value.find((a) => a.id === activeActorId.value) ?? actors.value[0],
);
// What the player holds: the PCM draws its waveform and is what Download saves.
const playing = shallowRef<{ pcm?: Blob; label: string }>({ label: "" });
// Finished mixes from this visit. Nothing is uploaded, so they are gone after a reload.
type Take = { id: string; label: string; at: string; pcm: Blob };
const history = shallowRef<Take[]>([]);
const HISTORY_BYTES = 96_000_000;
function remember(pcm: Blob) {
  const label = lines.value.map((s) => s.spokenText.trim()).join(" ").slice(0, 80);
  const at = new Date().toLocaleTimeString(isKhmer.value ? "km-KH" : "en-GB", {
    timeStyle: "short",
  });
  const takes = [{ id: uid(), label, at, pcm }, ...history.value].slice(0, 12);
  let bytes = 0;
  history.value = takes.filter((take, i) => !i || (bytes += take.pcm.size) < HISTORY_BYTES);
}
const analyzed = ref(false);
const cooldown = ref(0);
const quotaPaused = ref(false);
const dailyReset = ref("");
let ticker: ReturnType<typeof setInterval> | undefined;
function pauseForQuota(ms: number, daily = false) {
  clearInterval(ticker);
  quotaPaused.value = true;
  const until = Date.now() + ms;
  dailyReset.value = daily
    ? new Date(until).toLocaleString(isKhmer.value ? "km-KH" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
  function tick() {
    cooldown.value = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    if (!cooldown.value) clearInterval(ticker);
  }
  ticker = setInterval(tick, 1000);
  tick();
}
const root = "/api/text-to-voice/v2/";
type Result = {
  id: string;
  bytes: number;
  backupBytes: number;
  error?: string;
  warning?: string;
  heard?: string;
  check?: string;
};
type Clip = { pcm: Blob; backup?: Blob; result: Result; key: string };
const clips = reactive(new Map<string, Clip>());
let epoch = 0;
const uid = () => crypto.randomUUID();
async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    root + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Sign in to use Voice Studio"
        : response.status === 429
          ? "Usage limit reached. Try later."
          : String(
              (await response.json().catch(() => null))?.message ||
                "Studio unavailable",
            ),
    );
  return response.json();
}
async function run(work: (id: number) => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = progress.value = "";
  const id = epoch;
  try {
    await work(id);
  } catch (e) {
    if (id === epoch) error.value = (e as Error).message;
  } finally {
    if (id === epoch) {
      busy.value = false;
      job.value = progress.value = "";
    }
  }
}
function load() {
  if (user.value)
    void run(async (id) => {
      const data = await call<typeof capabilities>("options");
      if (id === epoch) {
        options.value = data;
        initNarrator();
      }
    });
}
onMounted(load);
function cancel() {
  epoch++;
  if (job.value)
    void call("jobs/" + job.value + "/cancel", {}).catch(() => {
      error.value = "Could not confirm cancellation";
    });
  busy.value = false;
  job.value = progress.value = "";
}
function clear() {
  cancel();
  clearInterval(ticker);
  cooldown.value = 0;
  quotaPaused.value = false;
  analyzed.value = false;
  actors.value = [];
  lines.value = [];
  notes.value = [];
  fallback.value = undefined;
  clips.clear();
  URL.revokeObjectURL(preview.value);
  preview.value = "";
  playing.value = { label: "" };
}
watch(
  () => user.value?.id,
  () => {
    clear();
    history.value = [];
    original.value = "";
    settings.dictionary = [];
    options.value = undefined;
    load();
  },
);
onBeforeUnmount(clear);
function initNarrator() {
  if (!single.value || !options.value || actors.value.length) return;
  // A single voice starts as an original character. The cast of a script is chosen per actor.
  const actor = Object.assign(addActor(), voiceOf(defaultCharacter));
  if (!/[\u1780-\u17ff]/u.test(original.value) && /[a-z]/i.test(original.value))
    actor.language = "en";
  lines.value = [line(actor, original.value)];
}
watch(
  mode,
  () => {
    clear();
    initNarrator();
  },
  { flush: "sync" },
);
// One character can also speak several lines, each with its own performance controls.
const split = computed(() => single.value && lines.value.length > 1);
const scriptInput = computed({
  get: () =>
    single.value && analyzed.value
      ? lines.value.map((s) => s.spokenText).join("\n")
      : original.value,
  set: (value: string) => {
    if (split.value) return;
    if (!single.value || !analyzed.value) original.value = value;
    if (single.value && lines.value[0]) lines.value[0].spokenText = value;
  },
});
const needsAnalysis = computed(
  () =>
    single.value &&
    !analyzed.value &&
    /(?:[\[\]()（）【】]|^\s*(?:#{1,6}\s|(?:INT|EXT)\.|(?:scene|ឈុត)\s|\**\p{L}[^៖:\n]{0,79}[៖:](?![\d០-៩/])))/imu.test(
      original.value,
    ),
);

function addActor() {
  const a = createVoice({
    id: uid(),
    name: "Actor " + (actors.value.length + 1),
  });
  a.voiceId =
    voicesFor(a.gender).find(
      (v) => !actors.value.some((b) => b.voiceId === v),
    ) || a.voiceId;
  actors.value.push(a);
  return a;
}
function line(a: Actor, text = ""): Line {
  return {
    id: uid(),
    actorId: a.id,
    spokenText: text,
    sceneId: "1",
    emotion: "",
    actingInstructions: "",
    pauseBeforeMs: 0,
    pauseAfterMs: 0,
    trimStartMs: 0,
    trimEndMs: 0,
    take: "",
    confirmed: single.value,
  };
}
const count = computed(() => Array.from(scriptInput.value).length);
const ready = computed(
  () =>
    !!lines.value.length &&
    lines.value.every((s) => s.confirmed && s.spokenText.trim()),
);
function manual() {
  const a = actors.value[0] || addActor();
  lines.value.push(line(a));
  // From here the lines, not the original script, hold the spoken text.
  if (single.value) analyzed.value = true;
}
// Prefer the writer's own line breaks. Use sentences only for one unbroken passage.
const passages = computed(() => {
  const clean = (parts: string[]) => parts.map((v) => v.trim()).filter(Boolean);
  const paragraphs = clean(scriptInput.value.split(/\n+/));
  return paragraphs.length > 1
    ? paragraphs
    : clean(scriptInput.value.match(/[^។៕!?]+[។៕!?]*/gu) ?? []);
});
function splitLines() {
  const first = lines.value[0];
  if (!first || passages.value.length < 2 || passages.value.length > 120)
    return;
  lines.value = passages.value.map((spokenText) => ({
    ...first,
    id: uid(),
    spokenText,
    trimStartMs: 0,
    trimEndMs: 0,
  }));
  analyzed.value = true;
  clips.clear();
}
function backToOriginal() {
  analyzed.value = false;
  lines.value.splice(1);
  lines.value[0]!.spokenText = original.value;
  notes.value = [];
  fallback.value = undefined;
}
type Fallback = "provider" | "invalid" | "changed";
const fallback = ref<Fallback>();
const draftNotice = computed(() => ({
  provider: l(
    "Gemini could not analyze this script.",
    "Gemini មិនអាចវិភាគអត្ថបទនេះបានទេ។",
  ),
  invalid: l(
    "Gemini returned an incomplete or invalid analysis.",
    "លទ្ធផលវិភាគរបស់ Gemini មិនពេញលេញ ឬមិនត្រឹមត្រូវ។",
  ),
  changed: l(
    "Gemini’s dialogue differed from your script.",
    "សន្ទនារបស់ Gemini ខុសពីអត្ថបទដើម។",
  ),
}));
function analyze() {
  void run(async (id) => {
    const data = await call<{
      actors: Actor[];
      segments: Line[];
      notes: string[];
      fallback?: Fallback;
    }>("analyze", { original: original.value, mode: mode.value });
    if (id !== epoch) return;
    // Retain a reviewed casting choice when analyzing a revised script.
    const mapping = new Map<string, string>();
    actors.value = data.actors.map((a) => {
      const actor = (mode.value === "single"
        ? actors.value[0]
        : actors.value.find(
            (old) =>
              old.name === a.name &&
              !Array.from(mapping.values()).includes(old.id),
          )) || {
        ...a,
        id: uid(),
      };
      mapping.set(a.id, actor.id);
      return actor;
    });
    lines.value = data.segments.map((s) => ({
      ...s,
      actorId: mapping.get(s.actorId)!,
      id: uid(),
    }));
    analyzed.value = true;
    fallback.value = data.fallback;
    notes.value = data.notes;
    clips.clear();
  });
}
function move(i: number, delta: number) {
  const [s] = lines.value.splice(i, 1);
  if (s) lines.value.splice(i + delta, 0, s);
}
const pronunciationPanel = ref<HTMLDetailsElement>();
const pronunciations = ref<InstanceType<typeof VoicePronunciations>>();
const pronunciationHint = computed(() =>
  l(
    "Fill in both fields or remove this pronunciation.",
    "បំពេញទាំងពីរប្រអប់ ឬលុបជួរនេះ។",
  ),
);
const audioSettings = computed(() => ({
  ...settings,
  dictionary: usedPronunciations(settings.dictionary),
}));
function key(s: Line) {
  const { pauseBeforeMs, pauseAfterMs, sceneId, confirmed, ...performance } = s;
  return JSON.stringify([
    performance,
    actors.value.find((a) => a.id === s.actorId),
    audioSettings.value,
  ]);
}
function clip(s: Line) {
  const c = clips.get(s.id);
  return c?.key === key(s) && s.confirmed ? c : undefined;
}
const mix = computed(() =>
  lines.value.length &&
  lines.value.every(
    (s) =>
      clip(s) &&
      [s.pauseBeforeMs, s.pauseAfterMs].every(
        (ms) => Number.isInteger(ms) && ms >= 0 && ms <= 10000,
      ),
  )
    ? timeline(
        lines.value,
        lines.value.map((s) => clip(s)!.pcm),
      )
    : null,
);
watch(
  [lines, actors, settings],
  () => {
    URL.revokeObjectURL(preview.value);
    preview.value = "";
    playing.value = { label: "" };
  },
  { deep: true, flush: "sync" },
);
const wav = (pcm: Blob) => recording([pcm], 0);
function play(blob: Blob, label: string) {
  URL.revokeObjectURL(preview.value);
  preview.value = URL.createObjectURL(wav(blob));
  playing.value = { pcm: blob, label };
}
type Sample = { actor: Actor; heard: (pcm: Blob, warning?: string) => void };
function generate(list: Line[], sample?: Sample) {
  void run(async (id) => {
    if (settings.dictionary.some(isIncomplete)) {
      const panel = pronunciationPanel.value;
      if (panel) {
        panel.open = true;
        pronunciations.value?.focusInvalid();
      }
      throw new Error(pronunciationHint.value);
    }
    const missing = list.filter((s) => !clip(s));
    if (missing.length && cooldown.value) return;
    if (!sample && single.value && needsAnalysis.value)
      throw new Error(
        l(
          "Use Analyze script to separate directions from speech first.",
          "សូមចុច វិភាគអត្ថបទ ដើម្បីដកការណែនាំចេញពីពាក្យដែលត្រូវអាន។",
        ),
      );
    if (missing.length) {
      const { id: jobId } = await call<{ id: string }>("jobs", {
        mode: mode.value,
        // A character can be auditioned before it is cast, so a sample brings its own voice.
        actors: sample ? [sample.actor] : actors.value,
        segments: missing,
        ...audioSettings.value,
      });
      if (epoch !== id) {
        await call("jobs/" + jobId + "/cancel", {});
        return;
      }
      job.value = jobId;
      const path = "jobs/" + jobId;
      while (epoch === id) {
        const status = await call<{
          state: string;
          results: Result[];
          retryAfterMs?: number;
          dailyLimit?: boolean;
          waitingMs?: number;
        }>(path);
        if (epoch !== id) return;
        progress.value = status.results.length + " / " + missing.length;
        if (status.waitingMs)
          progress.value +=
            " · " +
            l("Next request in ", "សំណើបន្ទាប់ក្នុង ") +
            Math.ceil(status.waitingMs / 1000) +
            "s";
        if (status.state === "running") {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          continue;
        }
        if (status.retryAfterMs !== undefined)
          pauseForQuota(status.retryAfterMs, status.dailyLimit);
        else quotaPaused.value = false;
        if (!status.results.length) break;
        const response = await fetch(root + path + "/audio");
        if (!response.ok) throw new Error("Audio download failed");
        const audio = await response.blob();
        if (epoch !== id) return;
        if (
          audio.size !==
          status.results.reduce((n, r) => n + r.bytes + r.backupBytes, 0)
        )
          throw new Error("Incomplete audio");
        let offset = 0;
        for (const result of status.results) {
          const s = missing.find((v) => v.id === result.id)!;
          if (result.error) {
            error.value +=
              "#" + (lines.value.indexOf(s) + 1) + " " + result.error + " ";
            continue;
          }
          const pcm = audio.slice(offset, offset + result.bytes);
          offset += result.bytes;
          const backup = result.backupBytes
            ? audio.slice(offset, offset + result.backupBytes)
            : undefined;
          offset += result.backupBytes;
          if (sample) sample.heard(pcm, result.warning);
          else clips.set(s.id, { key: key(s), pcm, backup, result });
        }
        break;
      }
    }
    if (id !== epoch || sample) return;
    const whole = list === lines.value;
    const pcm = whole ? mix.value?.pcm : clip(list[0]!)?.pcm;
    if (!pcm) return;
    if (whole && missing.length) remember(pcm);
    play(pcm, whole ? l("Full mix", "សំឡេងទាំងមូល") : "#" + (lines.value.indexOf(list[0]!) + 1));
  });
}
async function sample(a: Actor, character?: VoiceCharacter) {
  if (busy.value) return;
  const { dictionary } = audioSettings.value;
  const approved = !dictionary.length && approvedPreview(a, character);
  if (approved) {
    URL.revokeObjectURL(preview.value);
    // Clear first, so choosing the same approved recording again plays it again.
    preview.value = "";
    await nextTick();
    preview.value = approved;
    playing.value = { label: a.name };
    return;
  }
  const text = previewLine(a, character, voiceSample(a.language));
  const sound = [voicePerformance(a), audioSettings.value, text];
  const heard = await readPreview(sound);
  if (heard) return play(heard, a.name);
  generate([{ ...line(a, text), confirmed: true }], {
    actor: a,
    heard(pcm, warning) {
      // Audio that skipped processing is not what this voice sounds like, so it is not kept.
      if (warning) error.value = warning;
      else void writePreview(sound, pcm);
      play(pcm, a.name);
    },
  });
}
function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const textFile = (text: string) =>
  new Blob([text], { type: "text/plain;charset=utf-8" });
function json(value: unknown) {
  return new Blob([JSON.stringify(value, null, 2)], {
    type: "application/json",
  });
}
const script = computed(() => ({
  original: original.value,
  mode: mode.value,
  actors: actors.value,
  segments: lines.value,
  notes: notes.value,
  ...audioSettings.value,
}));
// "Check all" reads as checked only when nothing is left, and as mixed in between.
function checkAll(states: () => boolean[], set: (value: boolean) => void) {
  return {
    all: computed({
      get: () => states().length > 0 && states().every(Boolean),
      set,
    }),
    some: computed(() => states().some(Boolean) && !states().every(Boolean)),
  };
}
const spoken = computed(() => lines.value.filter((s) => s.spokenText.trim()));
const { all: allConfirmed, some: someConfirmed } = checkAll(
  () => spoken.value.map((s) => s.confirmed),
  (value) => spoken.value.forEach((s) => (s.confirmed = value)),
);
const { all: allAudio, some: someAudio } = checkAll(
  () => [settings.compress, settings.trim, settings.verify],
  (value) => {
    settings.compress = settings.trim = settings.verify = value;
  },
);
function restore(file: File) {
  void run(async (id) => {
    if (file.size > 100000) throw Error("Project file too large");
    const {
      original: source,
      notes: excluded,
      ...request
    } = JSON.parse(await file.text());
    if (
      typeof source !== "string" ||
      source.length > 24000 ||
      !Array.isArray(excluded) ||
      excluded.some((n) => typeof n !== "string")
    )
      throw Error("Invalid project");
    const data = await call<Omit<typeof script.value, "original" | "notes">>(
      "review",
      request,
    );
    if (id !== epoch) return;
    clear();
    mode.value = data.mode;
    original.value = source;
    notes.value = excluded;
    actors.value = data.actors;
    analyzed.value = true;
    lines.value = data.segments.map((s) => ({ ...s, confirmed: single.value }));
    settings.dictionary = data.dictionary;
    settings.trim = data.trim;
    settings.compress = data.compress;
    settings.verify = data.verify;
  });
}
function group(field: "actorId" | "sceneId", value: string) {
  // Actor stems retain the mix timebase for video editors.
  if (field === "actorId") {
    const parts = lines.value.map((s) => {
      const pcm = clip(s)!.pcm;
      return s.actorId === value ? pcm : new Blob([new Uint8Array(pcm.size)]);
    });
    return wav(timeline(lines.value, parts).pcm);
  }
  const groupLines = lines.value.filter((s) => s[field] === value);
  return wav(
    timeline(
      groupLines,
      groupLines.map((s) => clip(s)!.pcm),
    ).pcm,
  );
}
async function mp3() {
  return encodeRecording(mix.value!.pcm, async (pcm) => {
    const body = new FormData();
    body.append("pcm", pcm);
    const response = await fetch("/api/text-to-voice", {
      method: "POST",
      body,
    });
    if (!response.ok)
      throw new Error(
        l(
          "MP3 export failed. Download WAV or check FFmpeg on the API server.",
          "មិនអាចបង្កើត MP3 បានទេ។ សូមទាញយក WAV ឬពិនិត្យ FFmpeg នៅលើម៉ាស៊ីនមេ។",
        ),
      );
    return response.blob();
  });
}
function archive() {
  void run(async (id) => {
    const { zipSync } = await import("fflate");
    if (id !== epoch) return;
    const m = mix.value!;
    const stems = new Set(lines.value.map((s) => s.actorId)).size;
    const bytesNeeded =
      m.pcm.size * (stems + 3) +
      lines.value.reduce((total, s) => total + (clip(s)?.backup?.size || 0), 0);
    if (bytesNeeded > 240000000)
      throw Error("Export tracks individually for this project");

    const files: Record<string, Blob> = {
      "mix.wav": wav(m.pcm),
      "script.txt": new Blob([original.value]),
      "script.json": json(script.value),
      "timeline.json": json(m.rows),
      "captions.srt": new Blob([m.srt]),
    };
    try {
      files["mix.mp3"] = await mp3();
    } catch {
      if (id !== epoch) return;
      error.value = l(
        "MP3 unavailable. The ZIP includes the WAV mix.",
        "មិនអាចបង្កើត MP3 បានទេ។ ឯកសារ ZIP មានសំឡេង WAV។",
      );
    }
    if (id !== epoch) return;
    for (const s of lines.value) {
      const c = clip(s)!;
      files["lines/" + s.id + ".wav"] = wav(c.pcm);
      if (c.backup) files["backup/" + s.id + ".wav"] = wav(c.backup);
    }
    for (const field of ["actorId", "sceneId"] as const)
      Array.from(new Set(lines.value.map((s) => s[field]))).forEach((v, i) => {
        files[field + "-" + (field === "actorId" ? v : i + 1) + ".wav"] = group(
          field,
          v,
        );
      });
    const bytes: Record<string, Uint8Array> = {};
    for (const [name, file] of Object.entries(files))
      bytes[name] = new Uint8Array(await file.arrayBuffer());
    if (id === epoch)
      save(
        new Blob([new Uint8Array(zipSync(bytes, { level: 0 }))]),
        "studio.zip",
      );
  });
}
</script>
<template>
  <div
    ref="shell"
    class="studio text-sm text-gray-900 dark:text-gray-100"
    :class="{ 'is-fitted': user && options }"
    :style="{ '--studio-fit': fit }"
  >
    <p v-if="!user">
      {{
        l(
          "Sign in for AI Voice Studio or select Google TTS above.",
          "ចូលគណនីដើម្បីប្រើ AI Voice Studio ឬជ្រើស Google TTS ខាងលើ។",
        )
      }}
    </p>
    <button v-else-if="!options" :disabled="busy" @click="load">
      {{ l("Retry", "សាកម្ដងទៀត") }}
    </button>
    <template v-else>
      <div class="studio-tabs" role="tablist">
        <button
          role="tab"
          :aria-selected="view === 'editor' && single"
          :disabled="busy || (!single && !!lines.length)"
          :title="
            !single && lines.length
              ? l(
                  'Reset the cast and timeline to switch.',
                  'សម្អាតតួ និងសន្ទនាជាមុនសិន ដើម្បីប្ដូរ។',
                )
              : undefined
          "
          @click="open('single')"
        >
          {{ l("Text to Speech", "អត្ថបទទៅសំឡេង") }}
        </button>
        <button
          role="tab"
          :aria-selected="view === 'editor' && !single"
          :disabled="busy"
          @click="open('multi')"
        >
          {{ l("Dialogue", "សន្ទនា") }}
        </button>
        <button
          role="tab"
          :aria-selected="view === 'library'"
          @click="view = 'library'"
        >
          {{ l("Voice Library", "បណ្ណាល័យសំឡេង") }}
        </button>
        <button
          role="tab"
          :aria-selected="view === 'history'"
          @click="view = 'history'"
        >
          {{ l("History", "ប្រវត្តិ") }}
          <span v-if="history.length" class="studio-badge">{{ history.length }}</span>
        </button>
      </div>

      <fieldset v-show="view === 'editor'" :disabled="busy" class="studio-workspace">
        <div class="studio-column">
          <section>
            <div class="studio-heading">
              <label for="studio-script">
                {{
                  single && analyzed
                    ? l("Spoken text", "អត្ថបទដែលត្រូវអាន")
                    : l("Script", "អត្ថបទ")
                }}
              </label>
              <span class="studio-muted tabular-nums">
                {{ count.toLocaleString() }} / 12,000
                {{ l("characters", "តួអក្សរ") }}
              </span>
            </div>
            <textarea
              id="studio-script"
              v-model="scriptInput"
              class="studio-script leading-8"
              :class="{ 'is-source': !single && lines.length }"
              maxlength="12000"
              lang="km"
              :readonly="split"
              :placeholder="
                l('Write or paste your script here…', 'សរសេរ ឬបិទភ្ជាប់អត្ថបទនៅទីនេះ…')
              "
            />
            <p v-if="split" class="studio-muted">
              {{
                l(
                  "Edit each line in the timeline below.",
                  "កែឃ្លានីមួយៗក្នុងលំដាប់សន្ទនាខាងក្រោម។",
                )
              }}
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                v-if="!single || !analyzed"
                :class="{ primary: !single || needsAnalysis }"
                :disabled="!original.trim()"
                @click="analyze"
              >
                {{ l("Analyze script", "វិភាគអត្ថបទ") }}
              </button>
              <button v-if="single && analyzed" @click="backToOriginal">
                {{ l("Back to original script", "ត្រឡប់ទៅអត្ថបទដើម") }}
              </button>
              <button
                v-if="single && !split"
                :disabled="
                  needsAnalysis || passages.length < 2 || passages.length > 120
                "
                @click="splitLines"
              >
                {{ l("Split into lines", "បំបែកជាឃ្លាៗ") }}
              </button>
              <button v-if="!single && !lines.length" @click="manual">
                {{ l("Enter dialogue manually", "បញ្ចូលសន្ទនាដោយខ្លួនឯង") }}
              </button>
              <button v-else-if="!single" @click="clear">
                {{ l("Reset cast and timeline", "សម្អាតតួ និងសន្ទនា") }}
              </button>
            </div>
            <p class="studio-muted">
              {{
                single
                  ? l(
                      "Split for per-line emotion and pauses. Analyze scripts that contain directions. Requests go to Gemini.",
                      "បំបែកដើម្បីកំណត់អារម្មណ៍ និងការឈប់តាមឃ្លា។ វិភាគបើមានការណែនាំសម្ដែង។ សំណើផ្ញើទៅ Gemini។",
                    )
                  : l(
                      "Analysis replaces the timeline. Script and voice requests go to Gemini. Review every line before generating.",
                      "ការវិភាគនឹងជំនួសបញ្ជីសន្ទនា។ អត្ថបទ និងសំណើសំឡេងត្រូវផ្ញើទៅ Gemini។ សូមពិនិត្យគ្រប់ឃ្លា។",
                    )
              }}
            </p>
            <ModernFilePicker
              v-if="!actors.length || (single && !analyzed)"
              accept=".json"
              :title="l('Open studio JSON', 'បើកឯកសារ JSON')"
              :hint="l('Choose or drop a saved project', 'ជ្រើស ឬទម្លាក់គម្រោងដែលបានរក្សាទុក')"
              @select="restore"
            />
            <div
              v-if="fallback"
              role="status"
              class="rounded-lg border border-amber-400 p-3"
            >
              {{ draftNotice[fallback] }}
              {{
                single
                  ? l(
                      "Check the spoken text before generating.",
                      "សូមពិនិត្យអត្ថបទដែលត្រូវអាន។",
                    )
                  : l(
                      "This draft uses your original lines. Check speakers, directions and excluded text before confirming.",
                      "សេចក្ដីព្រាងនេះប្រើឃ្លាដើមរបស់អ្នក។ សូមពិនិត្យតួ ការណែនាំ និងអត្ថបទដែលមិនអាន មុនពេលបញ្ជាក់។",
                    )
              }}
            </div>
            <details v-if="notes.some((n) => n.trim())">
              <summary>
                {{ l("Excluded text and directions", "អត្ថបទដែលមិនអាន") }}
              </summary>
              <pre class="whitespace-pre-wrap">{{ notes.join("\n") }}</pre>
            </details>
          </section>

          <section v-if="actors.length">
            <div class="studio-heading">
              <h2>
                {{
                  single && !split
                    ? l("Performance", "ការសម្ដែង")
                    : l("Dialogue timeline", "លំដាប់សន្ទនា")
                }}
              </h2>
              <ModernCheckbox
                v-if="!single && spoken.length"
                v-model="allConfirmed"
                :indeterminate="someConfirmed"
              >
                {{ l("Confirm all lines", "បញ្ជាក់គ្រប់ឃ្លា") }}
              </ModernCheckbox>
            </div>
            <article v-for="(s, i) in lines" :key="s.id" class="studio-line">
              <div class="flex flex-wrap items-center gap-2">
                <b v-if="!single || split" class="studio-index">{{ i + 1 }}</b>
                <ModernSelect
                  v-if="!single"
                  v-model="s.actorId"
                  class="w-48"
                  :aria-label="l('Actor', 'តួ')"
                  @change="s.confirmed = false"
                >
                  <option v-for="a in actors" :key="a.id" :value="a.id">
                    {{ a.name }} · {{ a.voiceId }}
                  </option>
                </ModernSelect>
                <ModernSelect
                  v-model="s.emotion"
                  class="w-40"
                  :aria-label="l('Emotion', 'អារម្មណ៍')"
                >
                  <option value="">{{ l("Actor default", "តាមតួ") }}</option>
                  <option v-for="v in options.emotions" :key="v" :value="v">
                    {{ preset(v) }}
                  </option>
                </ModernSelect>
                <span v-if="!single || split" class="ml-auto flex gap-1">
                  <button
                    class="studio-icon"
                    :disabled="!i"
                    :aria-label="l('Move earlier', 'រំកិលឡើង')"
                    @click="move(i, -1)"
                  >
                    ↑
                  </button>
                  <button
                    class="studio-icon"
                    :disabled="i === lines.length - 1"
                    :aria-label="l('Move later', 'រំកិលចុះ')"
                    @click="move(i, 1)"
                  >
                    ↓
                  </button>
                  <button
                    class="studio-icon"
                    :aria-label="l('Remove line', 'លុបឃ្លា')"
                    @click="
                      lines.splice(i, 1);
                      clips.delete(s.id);
                    "
                  >
                    ×
                  </button>
                </span>
              </div>
              <textarea
                v-if="!single || split"
                v-model="s.spokenText"
                rows="2"
                :aria-label="l('Spoken dialogue', 'ពាក្យដែលត្រូវអាន')"
                class="leading-8"
                @input="s.confirmed = single"
              />
              <details>
                <summary>
                  {{ l("Timing and directions", "ពេលវេលា និងការណែនាំ") }}
                  <template v-if="s.actingInstructions">
                    · {{ s.actingInstructions }}
                  </template>
                </summary>
                <label
                  >{{ l("Delivery", "ការបញ្ចេញសំឡេង")
                  }}<input v-model="s.actingInstructions" maxlength="300"
                /></label>
                <div class="studio-fields">
                  <label>{{ l("Scene", "ឈុត") }}<input v-model="s.sceneId" /></label>
                  <label
                    >{{ l("Pause before", "ឈប់មុន") }} (ms)<input
                      v-model.number="s.pauseBeforeMs"
                      type="number"
                      min="0"
                      max="10000"
                  /></label>
                  <label
                    >{{ l("Pause after", "ឈប់ក្រោយ") }} (ms)<input
                      v-model.number="s.pauseAfterMs"
                      type="number"
                      min="0"
                      max="10000"
                  /></label>
                  <label
                    >{{ l("Cut from start", "កាត់ពីដើម") }} (ms)<input
                      v-model.number="s.trimStartMs"
                      type="number"
                      min="0"
                  /></label>
                  <label
                    >{{ l("Cut from end", "កាត់ពីចុង") }} (ms)<input
                      v-model.number="s.trimEndMs"
                      type="number"
                      min="0"
                  /></label>
                </div>
              </details>
              <div class="flex flex-wrap items-center gap-2">
                <ModernCheckbox v-if="!single" v-model="s.confirmed">
                  {{ l("Confirm speaker and words", "បញ្ជាក់តួ និងពាក្យ") }}
                </ModernCheckbox>
                <button
                  v-if="!single || split"
                  :disabled="
                    !s.confirmed || !s.spokenText.trim() || (!!cooldown && !clip(s))
                  "
                  @click="generate([s])"
                >
                  {{ l("Listen", "ស្តាប់") }}
                </button>
                <template v-if="clip(s)">
                  <button
                    :disabled="!!cooldown"
                    @click="
                      s.take = uid();
                      generate([s]);
                    "
                  >
                    {{ l("New take", "បង្កើតឡើងវិញ") }}
                  </button>
                  <button
                    v-if="!single || split"
                    @click="save(wav(clip(s)!.pcm), s.id + '.wav')"
                  >
                    WAV
                  </button>
                  <button
                    v-if="clip(s)?.backup"
                    @click="save(wav(clip(s)!.backup!), s.id + '-original.wav')"
                  >
                    {{ l("Original", "ដើម") }} WAV
                  </button>
                </template>
              </div>
              <p
                v-if="clip(s)?.result.warning"
                role="status"
                class="text-amber-800 dark:text-amber-300"
              >
                {{ clip(s)?.result.warning }}
              </p>
              <p v-if="clip(s)?.result.check">
                {{ clip(s)?.result.check }} · {{ clip(s)?.result.heard }}
              </p>
            </article>
            <button
              v-if="!single || split"
              :disabled="lines.length >= 120 || needsAnalysis"
              @click="manual"
            >
              + {{ l("Add dialogue", "បន្ថែមសន្ទនា") }}
            </button>
          </section>
        </div>

        <div v-if="actors.length" class="studio-column studio-inspector">
          <section>
            <div class="studio-heading">
              <h2>
                {{ single ? l("Voice settings", "ការកំណត់សំឡេង") : l("Cast", "តួអង្គ") }}
              </h2>
              <span class="studio-muted">Gemini</span>
            </div>
            <div v-if="!single" class="flex flex-wrap gap-2">
              <button
                v-for="a in actors"
                :key="a.id"
                class="studio-chip"
                :aria-pressed="a.id === activeActor?.id"
                @click="activeActorId = a.id"
              >
                {{ a.name }} · {{ a.voiceId }}
              </button>
              <button
                v-if="actors.length < 20"
                class="studio-chip"
                @click="activeActorId = addActor().id"
              >
                + {{ l("Add actor", "បន្ថែមតួ") }}
              </button>
            </div>
            <!-- Hidden panels stay mounted, so each actor keeps its open sections. -->
            <div
              v-for="(a, i) in actors"
              v-show="a.id === activeActor?.id"
              :key="a.id"
              class="grid min-w-0 gap-3"
            >
              <VoiceSettingsPanel
                v-model="actors[i]!"
                :preview-disabled="!!cooldown"
                @preview="sample"
              />
              <button
                v-if="actors.length > 1"
                :disabled="lines.some((s) => s.actorId === a.id)"
                @click="actors.splice(actors.indexOf(a), 1)"
              >
                {{ l("Remove unused actor", "លុបតួដែលមិនប្រើ") }}
              </button>
            </div>
          </section>

          <section>
            <details ref="pronunciationPanel">
              <summary>
                {{ l("Audio and pronunciation", "សំឡេង និងការបញ្ចេញសំឡេង") }}
              </summary>
              <ModernCheckbox v-model="allAudio" :indeterminate="someAudio">
                {{ l("Select all", "ជ្រើសទាំងអស់") }}
              </ModernCheckbox>
              <div class="audio-options">
                <ModernCheckbox v-model="settings.compress">
                  {{ l("Gentle compression", "បង្រួមកម្រិតសំឡេងបន្តិច") }}
                </ModernCheckbox>
                <ModernCheckbox v-model="settings.trim">
                  {{ l("Trim edge silence", "កាត់ភាពស្ងាត់ដើម និងចុង") }}
                </ModernCheckbox>
                <ModernCheckbox v-model="settings.verify">
                  {{
                    l(
                      "Compare transcription and retry extra speech once (additional usage, cannot verify identity or pronunciation)",
                      "ផ្ទៀងផ្ទាត់អត្ថបទ និងសាកម្តងទៀតបើមានពាក្យលើស។ ប្រើកូតាបន្ថែម មិនបញ្ជាក់អត្តសញ្ញាណ ឬការបញ្ចេញសំឡេងទេ។",
                    )
                  }}
                </ModernCheckbox>
              </div>
              <VoicePronunciations
                ref="pronunciations"
                v-model="settings.dictionary"
              />
            </details>
          </section>

          <section>
            <h2>{{ l("Export", "ទាញយក") }}</h2>
            <div class="flex flex-wrap gap-2">
              <button @click="save(textFile(original), 'script.txt')">TXT</button
              ><button @click="save(json(script), 'script.json')">JSON</button>
              <template v-if="mix">
                <button @click="save(wav(mix.pcm), 'mix.wav')">WAV</button>
                <button @click="run(async () => save(await mp3(), 'mix.mp3'))">
                  MP3
                </button>
                <button @click="save(textFile(mix.srt), 'captions.srt')">
                  SRT
                </button>
                <button @click="save(json(mix.rows), 'timeline.json')">
                  {{ l("Timeline", "លំដាប់ពេល") }}
                </button>
                <button @click="archive">ZIP</button>
                <template v-if="!single || split">
                  <button
                    v-for="a in actors.filter((a) =>
                      lines.some((s) => s.actorId === a.id),
                    )"
                    :key="a.id"
                    @click="save(group('actorId', a.id), a.id + '.wav')"
                  >
                    {{ a.name }} WAV
                  </button>
                  <button
                    v-for="v in new Set(lines.map((s) => s.sceneId))"
                    :key="v"
                    @click="save(group('sceneId', v), 'scene.wav')"
                  >
                    {{ l("Scene", "ឈុត") }} {{ v }}
                  </button>
                </template>
              </template>
            </div>
            <p v-if="!mix" class="studio-muted">
              {{
                l(
                  "Audio, captions and stems appear here after you generate.",
                  "សំឡេង អក្សររត់ និងឯកសារផ្សេងៗ នឹងបង្ហាញនៅទីនេះក្រោយពេលបង្កើត។",
                )
              }}
            </p>
          </section>
        </div>
      </fieldset>

      <fieldset v-if="view === 'library'" :disabled="busy" class="studio-pane min-w-0">
      <section>
        <div class="studio-heading">
          <h2>{{ l("ChlatWork Original Characters", "តួអង្គដើម ChlatWork") }}</h2>
          <ModernSelect
            v-if="actors.length > 1"
            :model-value="activeActor?.id"
            class="w-56"
            @update:model-value="activeActorId = $event"
            :aria-label="l('Cast for', 'ជ្រើសសម្រាប់តួ')"
          >
            <option v-for="a in actors" :key="a.id" :value="a.id">
              {{ l("For", "សម្រាប់") }} {{ a.name }}
            </option>
          </ModernSelect>
        </div>
        <VoiceCharacterLibrary
          v-if="activeActor"
          :key="activeActor.id"
          v-model="actors[actors.indexOf(activeActor)]!"
          expanded
          :preview-disabled="busy || !!cooldown"
          @preview="sample"
        />
        <template v-else>
          <p class="studio-muted">
            {{
              l(
                "Add an actor first, then choose a character for it.",
                "សូមបន្ថែមតួជាមុនសិន រួចជ្រើសតួអង្គឱ្យវា។",
              )
            }}
          </p>
          <button @click="activeActorId = addActor().id">
            + {{ l("Add actor", "បន្ថែមតួ") }}
          </button>
        </template>
      </section>
      </fieldset>

      <section v-if="view === 'history'" class="studio-pane">
        <h2>{{ l("History", "ប្រវត្តិ") }}</h2>
        <p class="studio-muted">
          {{
            l(
              "Finished recordings from this visit. They are not saved to your account, so download the ones you need before closing the tab.",
              "សំឡេងដែលបានបង្កើតក្នុងពេលបើកទំព័រនេះ។ វាមិនត្រូវបានរក្សាទុកក្នុងគណនីទេ ដូច្នេះសូមទាញយកមុនពេលបិទផ្ទាំង។",
            )
          }}
        </p>
        <article v-for="take in history" :key="take.id" class="studio-line">
          <div class="flex flex-wrap items-center gap-2">
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{{ take.label }}</span>
              <span class="studio-muted tabular-nums">
                {{ take.at }} · {{ clock(take.pcm.size / 48000) }}
              </span>
            </span>
            <button @click="play(take.pcm, take.label)">
              {{ l("Play", "ចាក់") }}
            </button>
            <button @click="save(wav(take.pcm), 'voice-' + take.at.replace(/\W+/g, '') + '.wav')">
              WAV
            </button>
          </div>
        </article>
        <p v-if="!history.length" class="studio-muted">
          {{ l("Nothing generated yet.", "មិនទាន់មានសំឡេងដែលបានបង្កើតទេ។") }}
        </p>
      </section>

      <div class="studio-bar" aria-live="polite">
        <p
          v-if="quotaPaused"
          role="status"
          class="text-amber-800 dark:text-amber-300"
        >
          {{
            l(
              "Gemini quota reached. Keep this tab open.",
              "Gemini ដល់កម្រិតប្រើប្រាស់។ សូមទុកផ្ទាំងនេះឱ្យបើក។",
            )
          }}
          {{ lines.filter((s) => clip(s)).length }} / {{ lines.length }}
          {{ l("clips ready.", "ឃ្លារួចរាល់។") }}
          {{
            cooldown && dailyReset
              ? l(
                  "Daily speech quota reached. Retry after ",
                  "អស់កូតាសំឡេងប្រចាំថ្ងៃ។ សាកម្ដងទៀតក្រោយ ",
                ) + dailyReset
              : cooldown
                ? l(
                    "Try again in " + cooldown + "s.",
                    "សាកម្ដងទៀតក្នុង " + cooldown + " វិនាទី។",
                  )
                : l("Retry when quota is available.", "សាកម្ដងទៀតពេលមានកូតា។")
          }}
        </p>
        <p v-if="error" role="alert" class="text-red-600 dark:text-red-300">
          {{ error }}
        </p>
        <VoicePlayer
          :src="preview"
          :pcm="playing.pcm"
          :label="busy ? l('Working', 'កំពុងដំណើរការ') + '… ' + progress : playing.label"
          autoplay
        >
          <button v-if="busy && job" @click="cancel">
            {{ l("Cancel", "បោះបង់") }}
          </button>
          <button
            v-if="playing.pcm"
            class="studio-icon"
            :aria-label="l('Download', 'ទាញយក') + ' WAV'"
            :title="l('Download', 'ទាញយក') + ' WAV'"
            @click="save(wav(playing.pcm), 'voice.wav')"
          >
            <Download :size="18" aria-hidden="true" />
          </button>
          <button
            class="primary studio-generate"
            :disabled="busy || !ready || (!!cooldown && !mix)"
            @click="generate(lines)"
          >
            {{
              quotaPaused && !mix
                ? l("Resume unfinished audio", "បន្តបង្កើតសំឡេងដែលនៅសល់")
                : l("Generate voice", "បង្កើតសំឡេង")
            }}
          </button>
        </VoicePlayer>
      </div>
    </template>
  </div>
</template>
<style scoped>
.studio {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
}
.studio-tabs {
  display: flex;
  gap: 0.25rem;
  overflow-x: auto;
  border-bottom: 1px solid var(--app-color-border);
}
.studio-tabs button {
  flex: none;
  min-height: 44px;
  padding: 0 0.9rem;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0.5rem 0.5rem 0 0;
  color: var(--app-color-muted-text);
  font-weight: 600;
}
.studio-tabs button[aria-selected="true"] {
  border-bottom-color: var(--app-color-accent);
  color: inherit;
}
.studio-badge {
  margin-left: 0.25rem;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--app-color-accent-soft);
  color: var(--app-color-accent);
  font-size: 0.75rem;
}
.studio-workspace,
.studio-column {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
  align-content: start;
}
@media (min-width: 1024px) {
  /* The script keeps about two thirds of the width, the voice inspector the rest. */
  .studio-workspace {
    grid-template-columns: minmax(0, 13fr) minmax(0, 7fr);
    align-items: start;
  }
  /* One screen: tabs on top, the player below, and the panes between them scroll on their own. */
  .studio.is-fitted {
    height: var(--studio-fit);
    min-height: 30rem;
    grid-template-rows: auto minmax(0, 1fr) auto;
  }
  .is-fitted .studio-workspace {
    height: 100%;
    min-height: 0;
    align-items: stretch;
  }
  .is-fitted .studio-column,
  .is-fitted .studio-pane {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  /* The pane already scrolls, so the character list does not need a scroll of its own. */
  .is-fitted .studio-pane :deep(.character-grid) {
    max-height: none;
    overflow: visible;
  }
  .is-fitted .studio-bar {
    position: static;
  }
}
section,
article {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
section {
  padding: 0.75rem 1rem;
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  background: var(--app-color-card-bg);
}
.studio-line {
  padding-top: 0.75rem;
  border-top: 1px solid var(--app-color-border);
}
.studio-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem 1rem;
}
.studio-muted {
  color: var(--app-color-muted-text);
  font-size: 0.8125rem;
}
.studio-index {
  display: grid;
  place-items: center;
  min-width: 1.75rem;
  height: 1.75rem;
  border-radius: 999px;
  background: var(--app-color-accent-soft);
  color: var(--app-color-accent);
  font-size: 0.75rem;
}
.studio-fields {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
}
label,
h2 {
  display: block;
  font-weight: 600;
  min-width: 0;
}
input,
textarea,
button {
  max-width: 100%;
  min-width: 0;
  border: 1px solid var(--app-color-border);
  border-radius: 0.5rem;
  background: transparent;
  color: inherit;
  padding: 0.55rem 0.75rem;
  font-weight: 400;
}
input,
textarea {
  width: 100%;
  display: block;
  margin-top: 0.25rem;
  background: var(--app-color-control-bg);
}
/* The script is the workspace, so it gets the room a form field would not. */
.studio-script {
  min-height: 8rem;
  height: clamp(8rem, 24vh, 16rem);
  margin-top: 0;
  resize: vertical;
}
/* Once a dialogue is on the timeline, the script is only its source. */
.studio-script.is-source {
  height: 9rem;
}
button {
  width: fit-content;
  cursor: pointer;
}
button:hover:not(:disabled) {
  background: var(--app-color-hover);
}
button.primary,
button.primary:hover:not(:disabled) {
  border-color: transparent;
  background: var(--app-color-brand);
  color: var(--app-color-on-brand);
  font-weight: 600;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
.studio-icon {
  display: grid;
  place-items: center;
  min-width: 2.25rem;
  min-height: 2.25rem;
  padding: 0;
}
.studio-chip {
  border-radius: 999px;
  padding: 0.35rem 0.8rem;
}
.studio-chip[aria-pressed="true"] {
  border-color: var(--app-color-accent);
  background: var(--app-color-accent-soft);
  color: var(--app-color-accent);
  font-weight: 600;
}
.studio-bar {
  position: sticky;
  bottom: 0.5rem;
  z-index: 10;
  display: grid;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  background: var(--app-color-card-bg);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.12);
}
@media (max-width: 639px) {
  /* Sit above the site's floating bottom navigation. */
  .studio-bar {
    bottom: calc(5.25rem + env(safe-area-inset-bottom));
  }
  .studio-generate {
    flex: 1;
  }
}
@media (min-width: 640px) {
  /* Signed-in users can pin a quick-expense button to the corner. Keep Generate clear of it. */
  :global(body:has([data-quick-expense-trigger]) .studio-bar) {
    padding-right: 15rem;
  }
}
.studio-generate {
  min-height: 44px;
  padding: 0 1.4rem;
}
.audio-options {
  margin-left: 0.6rem;
  padding-left: 1.2rem;
  border-left: 1px solid var(--app-color-border);
}
summary {
  cursor: pointer;
  font-weight: 600;
  overflow-wrap: anywhere;
}
details[open] > summary {
  margin-bottom: 0.75rem;
}
details[open] > :not(summary) {
  margin-bottom: 0.6rem;
}
p {
  overflow-wrap: anywhere;
}
</style>
