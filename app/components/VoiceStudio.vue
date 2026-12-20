<script setup lang="ts">
import type {
  VoiceActor as Actor,
  Line,
  capabilities,
} from "../../api/src/text-to-voice/studio-contract";
import { timeline } from "~/lib/studio-export";
import { encodeRecording, recording } from "~/lib/gemini-speech";
import { useLanguage } from "~/composables/useLanguage";
const original = defineModel<string>({ required: true });
const { user } = useAuth();
const { isKhmer } = useLanguage();
const l = (en: string, km: string) => (isKhmer.value ? km : en);
const presets: Record<string, string> = {
  child: "កុមារ",
  teenager: "វ័យជំទង់",
  "young adult": "យុវវ័យ",
  adult: "ពេញវ័យ",
  "middle-aged": "វ័យកណ្ដាល",
  elderly: "ចាស់ជរា",
  natural: "ធម្មជាតិ",
  happy: "រីករាយ",
  sad: "សោកសៅ",
  angry: "ខឹង",
  afraid: "ភ័យខ្លាច",
  nervous: "ភ័យព្រួយ",
  excited: "រំភើប",
  serious: "ម៉ឺងម៉ាត់",
  calm: "ស្ងប់ស្ងាត់",
  mysterious: "អាថ៌កំបាំង",
  whispering: "ខ្សឹប",
  terrified: "ភ័យរន្ធត់",
  "casual conversation": "សន្ទនាធម្មតា",
  "internet storytelling": "និទានរឿងតាមអ៊ីនធឺណិត",
  "horror storytelling": "និទានរឿងភ័យរន្ធត់",
  podcast: "ផតខាស្ត",
  "news reporting": "អានព័ត៌មាន",
  "professional narration": "និទានបែបវិជ្ជាជីវៈ",
  "friendly teacher": "គ្រូរួសរាយ",
  "commercial advertisement": "ផ្សាយពាណិជ្ជកម្ម",
  "cinematic acting": "សម្ដែងបែបភាពយន្ត",
};
const mode = ref<"single" | "multi">("single");
const options = ref<typeof capabilities>();
const actors = ref<Actor[]>([]),
  lines = ref<Line[]>([]),
  notes = ref<string[]>([]);
const settings = reactive({
  trim: false,
  compress: false,
  verify: false,
  dictionary: [] as { word: string; reading: string }[],
});
const busy = ref(false),
  error = ref(""),
  progress = ref(""),
  job = ref(""),
  preview = ref("");
const single = computed(() => mode.value === "single");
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
}
watch(
  () => user.value?.id,
  () => {
    clear();
    original.value = "";
    settings.dictionary = [];
    options.value = undefined;
    load();
  },
);
onBeforeUnmount(clear);
function initNarrator() {
  if (!single.value || !options.value || actors.value.length) return;
  const actor = addActor();
  actor.name = "Narrator";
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
const scriptInput = computed({
  get: () =>
    single.value && analyzed.value
      ? (lines.value[0]?.spokenText ?? "")
      : original.value,
  set: (value: string) => {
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

function voices(a: Actor) {
  const v = options.value!.voices;
  return a.gender === "any" ? [...v.female, ...v.male] : v[a.gender];
}
function addActor() {
  const a: Actor = {
    id: uid(),
    name: "Actor " + (actors.value.length + 1),
    gender: "any",
    ageGroup: "adult",
    language: "km",
    provider: "gemini",
    voiceId: "Kore",
    accent: "",
    texture: "",
    speed: 1,
    pitch: 0,
    defaultEmotion: "natural",
    speakingStyle: "casual conversation",
    instructions: "",
  };
  a.voiceId =
    voices(a).find((v) => !actors.value.some((b) => b.voiceId === v)) || "Kore";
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
function manual() {
  const a = actors.value[0] || addActor();
  lines.value.push(line(a));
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
const incomplete = (row: { word: string; reading: string }) =>
  Boolean(row.word.trim()) !== Boolean(row.reading.trim());
const pronunciationHint = computed(() =>
  l(
    "Fill in both fields or remove this pronunciation.",
    "បំពេញទាំងពីរប្រអប់ ឬលុបជួរនេះ។",
  ),
);
const audioSettings = computed(() => ({
  ...settings,
  dictionary: settings.dictionary.filter(
    (row) => row.word.trim() || row.reading.trim(),
  ),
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
  },
  { deep: true, flush: "sync" },
);
const wav = (pcm: Blob) => recording([pcm], 0);
function play(blob: Blob) {
  URL.revokeObjectURL(preview.value);
  preview.value = URL.createObjectURL(wav(blob));
}
function generate(list: Line[], sample = false) {
  void run(async (id) => {
    if (settings.dictionary.some(incomplete)) {
      const panel = pronunciationPanel.value;
      if (panel) {
        panel.open = true;
        panel.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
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
        actors: actors.value,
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
          if (sample && result.warning) error.value = result.warning;
          if (sample) play(pcm);
          else clips.set(s.id, { key: key(s), pcm, backup, result });
        }
        break;
      }
    }
    if (id !== epoch || sample) return;
    const pcm = list === lines.value ? mix.value?.pcm : clip(list[0]!)?.pcm;
    if (pcm) play(pcm);
  });
}
function sample(a: Actor) {
  generate(
    [
      {
        ...line(
          a,
          a.language === "km"
            ? "សួស្តី! ថ្ងៃនេះយើងមានរឿងមួយចង់ប្រាប់អ្នក។"
            : "Hello! Today we have a story to share.",
        ),
        confirmed: true,
      },
    ],
    true,
  );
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
function restore(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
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
    lines.value = single.value
      ? [
          {
            ...data.segments[0]!,
            confirmed: true,
            spokenText: data.segments.map((s) => s.spokenText).join("\n"),
          },
        ]
      : data.segments.map((s) => ({ ...s, confirmed: false }));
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
  <div class="studio space-y-4 text-sm text-gray-900 dark:text-gray-100">
    <p v-if="!user">
      {{
        l(
          "Sign in for AI Voice Studio or select Google TTS above.",
          "ចូលគណនីដើម្បីប្រើ AI Voice Studio ឬជ្រើស Google TTS ខាងលើ។",
        )
      }}
    </p>
    <button v-else-if="!options" :disabled="busy" @click="load">Retry</button>
    <fieldset v-else :disabled="busy" class="space-y-4 min-w-0">
      <section>
        <label
          >1 ·
          {{
            single && analyzed
              ? l("Spoken text", "អត្ថបទដែលត្រូវអាន")
              : l("Original script", "អត្ថបទដើម")
          }}<textarea
            v-model="scriptInput"
            rows="6"
            maxlength="12000"
            lang="km"
            class="leading-8"
          />
        </label>
        <div class="flex flex-wrap gap-2">
          <select
            v-model="mode"
            aria-label="Mode"
            :disabled="!single && !!lines.length"
          >
            <option value="single">
              2 · {{ l("Single Voice", "សំឡេងតែមួយ") }}
            </option>
            <option value="multi">2 · {{ l("Multi-Actor", "តួច្រើន") }}</option>
          </select>
          <button
            v-if="!single || !analyzed"
            :class="{ primary: !single || needsAnalysis }"
            :disabled="!original.trim()"
            @click="analyze"
          >
            3 · {{ l("Analyze script", "វិភាគអត្ថបទ") }}
          </button>
          <button
            v-if="single && analyzed"
            @click="
              analyzed = false;
              lines[0]!.spokenText = original;
              notes = [];
              fallback = undefined;
            "
          >
            {{ l("Back to original script", "ត្រឡប់ទៅអត្ថបទដើម") }}
          </button>
          <button v-if="!single && !lines.length" @click="manual">
            {{ l("Enter dialogue manually", "បញ្ចូលសន្ទនាដោយខ្លួនឯង") }}
          </button>
          <button v-else-if="!single" @click="clear">
            {{ l("Reset cast and timeline", "សម្អាតតួ និងសន្ទនា") }}
          </button>
        </div>
        <p v-if="single">
          {{
            l(
              "One narrator reads the whole text. Use analysis for scripts with directions. Voice requests go to Gemini.",
              "អ្នកនិទានតែម្នាក់អានអត្ថបទទាំងមូល។ ប្រើការវិភាគបើមានការណែនាំសម្ដែង។ សំណើសំឡេងផ្ញើទៅ Gemini។",
            )
          }}
        </p>
        <p v-else>
          {{
            l(
              "Analysis replaces the timeline. Script and voice requests go to Gemini. Review every line before generating.",
              "ការវិភាគនឹងជំនួសបញ្ជីសន្ទនា។ អត្ថបទ និងសំណើសំឡេងត្រូវផ្ញើទៅ Gemini។ សូមពិនិត្យគ្រប់ឃ្លា។",
            )
          }}
        </p>
        <label v-if="!actors.length || (single && !analyzed)"
          >{{ l("Open studio JSON", "បើកឯកសារ JSON")
          }}<input type="file" accept=".json" @change="restore"
        /></label>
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
        <h2>
          4 · {{ single ? l("Narrator", "អ្នកនិទាន") : l("Cast", "តួអង្គ") }} ·
          Gemini
        </h2>
        <p>
          {{
            l(
              "Age, accent, emotion and texture are suggestions. Preview the voice to confirm the fit.",
              "អាយុ សំនៀង អារម្មណ៍ និងលក្ខណៈសំឡេងគ្រាន់តែជាការណែនាំ។ សូមសាកស្តាប់។",
            )
          }}
        </p>
        <article v-for="a in actors" :key="a.id">
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label v-if="!single"
              >{{ l("Name", "ឈ្មោះ") }}<input v-model="a.name" maxlength="80"
            /></label>
            <label
              >{{ l("Preference", "ភេទ")
              }}<select v-model="a.gender" @change="a.voiceId = voices(a)[0]!">
                <option value="any">Any</option>
                <option value="male">Male · ប្រុស</option>
                <option value="female">Female · ស្រី</option>
              </select></label
            >
            <label
              >{{ l("Voice", "សំឡេង")
              }}<select v-model="a.voiceId">
                <option v-for="v in voices(a)" :key="v">{{ v }}</option>
              </select></label
            >
            <label
              >{{ l("Age", "អាយុ")
              }}<select v-model="a.ageGroup">
                <option v-for="v in options.ages" :key="v" :value="v">
                  {{ l(v, presets[v] || v) }}
                </option>
              </select></label
            >
            <label
              >{{ l("Language", "ភាសា")
              }}<select v-model="a.language">
                <option value="km">ខ្មែរ</option>
                <option value="en">English</option>
              </select></label
            >
            <label
              >{{ l("Emotion", "អារម្មណ៍")
              }}<select v-model="a.defaultEmotion">
                <option v-for="v in options.emotions" :key="v" :value="v">
                  {{ l(v, presets[v] || v) }}
                </option>
              </select></label
            >
            <label
              >{{ l("Style", "របៀបនិយាយ")
              }}<select v-model="a.speakingStyle">
                <option v-for="v in options.styles" :key="v" :value="v">
                  {{ l(v, presets[v] || v) }}
                </option>
              </select></label
            >
            <label
              >{{ l("Speed", "ល្បឿន") }} ×<input
                v-model.number="a.speed"
                type="number"
                min=".7"
                max="1.4"
                step=".05"
            /></label>
          </div>
          <details>
            <summary>
              {{ l("Advanced voice settings", "ការកំណត់បន្ថែម") }}
            </summary>
            <div class="grid gap-2 sm:grid-cols-3">
              <label
                >{{ l("Accent", "សំនៀង")
                }}<input v-model="a.accent" maxlength="60" /></label
              ><label
                >{{ l("Texture", "លក្ខណៈសំឡេង")
                }}<input v-model="a.texture" maxlength="60" /></label
              ><label
                >Pitch ±3 semitones<input
                  v-model.number="a.pitch"
                  type="number"
                  min="-3"
                  max="3"
              /></label>
            </div>
            <label
              >{{ l("Acting instructions", "ការណែនាំសម្ដែង")
              }}<input v-model="a.instructions" maxlength="300"
            /></label>
          </details>
          <button :disabled="!!cooldown" @click="sample(a)">
            5 · {{ l("Preview voice", "សាកសំឡេង") }}
          </button>
          <button
            v-if="actors.length > 1"
            :disabled="lines.some((s) => s.actorId === a.id)"
            @click="actors.splice(actors.indexOf(a), 1)"
          >
            {{ l("Remove unused actor", "លុបតួដែលមិនប្រើ") }}
          </button>
        </article>
        <button v-if="mode === 'multi' && actors.length < 20" @click="addActor">
          + {{ l("Add actor", "បន្ថែមតួ") }}
        </button>
      </section>
      <section v-if="actors.length">
        <template v-if="!single">
          <h2>{{ l("Dialogue timeline", "លំដាប់សន្ទនា") }}</h2>
          <article v-for="(s, i) in lines" :key="s.id">
            <div class="flex flex-wrap gap-2 items-center">
              <b>#{{ i + 1 }}</b>
              <select
                v-model="s.actorId"
                aria-label="Actor"
                @change="s.confirmed = false"
              >
                <option v-for="a in actors" :key="a.id" :value="a.id">
                  {{ a.name }} · {{ a.voiceId }}
                </option>
              </select>
              <select v-model="s.emotion" aria-label="Emotion">
                <option value="">{{ l("Actor default", "តាមតួ") }}</option>
                <option v-for="v in options.emotions" :key="v" :value="v">
                  {{ l(v, presets[v] || v) }}
                </option>
              </select>
              <button
                :disabled="!i"
                aria-label="Move earlier"
                @click="move(i, -1)"
              >
                ↑</button
              ><button
                :disabled="i === lines.length - 1"
                aria-label="Move later"
                @click="move(i, 1)"
              >
                ↓
              </button>
              <button
                aria-label="Remove line"
                @click="
                  lines.splice(i, 1);
                  clips.delete(s.id);
                "
              >
                ×
              </button>
            </div>
            <textarea
              v-model="s.spokenText"
              rows="2"
              aria-label="Spoken dialogue"
              class="leading-8"
              @input="s.confirmed = false"
            />
            <div class="grid grid-cols-3 gap-2">
              <label
                >{{ l("Scene", "ឈុត") }}<input v-model="s.sceneId"
              /></label>
              <label
                >{{ l("Before", "មុន") }} ms<input
                  v-model.number="s.pauseBeforeMs"
                  type="number"
                  min="0"
                  max="10000"
              /></label>
              <label
                >{{ l("After", "ក្រោយ") }} ms<input
                  v-model.number="s.pauseAfterMs"
                  type="number"
                  min="0"
                  max="10000"
              /></label>
            </div>
            <details>
              <summary>
                {{ l("Directions and trimming", "ការណែនាំ និងកាត់សំឡេង") }} ·
                {{ s.actingInstructions }}
              </summary>
              <label
                >{{ l("Delivery", "ការបញ្ចេញសំឡេង")
                }}<input v-model="s.actingInstructions" maxlength="300"
              /></label>
              <label
                >Cut from start (ms)<input
                  v-model.number="s.trimStartMs"
                  type="number"
                  min="0"
              /></label>
              <label
                >Cut from end (ms)<input
                  v-model.number="s.trimEndMs"
                  type="number"
                  min="0"
              /></label>
            </details>
            <div class="flex items-center flex-wrap gap-2">
              <label
                ><input v-model="s.confirmed" type="checkbox" />
                {{
                  l("Confirm speaker and words", "បញ្ជាក់តួ និងពាក្យ")
                }}</label
              >
              <button
                :disabled="
                  !s.confirmed ||
                  !s.spokenText.trim() ||
                  (!!cooldown && !clip(s))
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
                <button @click="save(wav(clip(s)!.pcm), s.id + '.wav')">
                  WAV
                </button>
                <button
                  v-if="clip(s)?.backup"
                  @click="save(wav(clip(s)!.backup!), s.id + '-original.wav')"
                >
                  Original WAV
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
          <button :disabled="lines.length >= 120" @click="manual">
            + {{ l("Add dialogue", "បន្ថែមសន្ទនា") }}
          </button>
        </template>
        <div v-else-if="lines[0] && clip(lines[0])">
          <p v-if="clip(lines[0])?.result.warning" role="status">
            {{ clip(lines[0])?.result.warning }}
          </p>
          <p v-if="clip(lines[0])?.result.check">
            {{ clip(lines[0])?.result.check }} ·
            {{ clip(lines[0])?.result.heard }}
          </p>
          <button
            :disabled="!!cooldown"
            @click="
              lines[0]!.take = uid();
              generate(lines);
            "
          >
            {{ l("New take", "បង្កើតឡើងវិញ") }}
          </button>
          <button
            v-if="clip(lines[0])?.backup"
            @click="save(wav(clip(lines[0])!.backup!), 'original.wav')"
          >
            Original WAV
          </button>
        </div>
        <details ref="pronunciationPanel">
          <summary>
            {{ l("Audio and pronunciation", "សំឡេង និងការបញ្ចេញសំឡេង") }}
          </summary>
          <template v-if="single && lines[0]">
            <label
              >{{ l("Delivery", "ការណែនាំសម្ដែង")
              }}<input v-model="lines[0].actingInstructions" maxlength="300"
            /></label>
            <label
              >Cut from start (ms)<input
                v-model.number="lines[0].trimStartMs"
                type="number"
                min="0"
            /></label>
            <label
              >Cut from end (ms)<input
                v-model.number="lines[0].trimEndMs"
                type="number"
                min="0"
            /></label>
          </template>
          <label
            ><input v-model="settings.compress" type="checkbox" /> Gentle
            compression</label
          >
          <label
            ><input v-model="settings.trim" type="checkbox" /> Trim edge
            silence</label
          >
          <label
            ><input v-model="settings.verify" type="checkbox" />
            {{
              l(
                "Compare transcription and retry extra speech once (additional usage, cannot verify identity or pronunciation)",
                "ផ្ទៀងផ្ទាត់អត្ថបទ និងសាកម្តងទៀតបើមានពាក្យលើស។ ប្រើកូតាបន្ថែម មិនបញ្ជាក់អត្តសញ្ញាណ ឬការបញ្ចេញសំឡេងទេ។",
              )
            }}</label
          >
          <div v-for="(d, i) in settings.dictionary" :key="i">
            <div class="flex gap-2">
              <input
                v-model="d.word"
                maxlength="80"
                :placeholder="l('Original', 'ពាក្យដើម')"
                :aria-invalid="incomplete(d) && !d.word.trim()"
              />
              <input
                v-model="d.reading"
                maxlength="100"
                :placeholder="l('Read as', 'អានថា')"
                :aria-invalid="incomplete(d) && !d.reading.trim()"
              />
              <button
                :aria-label="l('Remove pronunciation', 'លុបការបញ្ចេញសំឡេង')"
                @click="settings.dictionary.splice(i, 1)"
              >
                ×
              </button>
            </div>
            <p v-if="incomplete(d)" class="text-red-600 dark:text-red-300">
              {{ pronunciationHint }}
            </p>
          </div>
          <button
            :disabled="settings.dictionary.length >= 30"
            @click="settings.dictionary.push({ word: '', reading: '' })"
          >
            + {{ l("Pronunciation", "ការបញ្ចេញសំឡេង") }}
          </button>
        </details>
        <button
          class="primary"
          :disabled="
            !lines.length ||
            (!!cooldown && !mix) ||
            lines.some((s) => !s.confirmed || !s.spokenText.trim())
          "
          @click="generate(lines)"
        >
          6 ·
          {{
            quotaPaused && !mix
              ? l("Resume unfinished audio", "បន្តបង្កើតសំឡេងដែលនៅសល់")
              : l("Generate audio", "បង្កើតសំឡេង")
          }}
        </button>
      </section>
      <section v-if="actors.length">
        <h2>7 · {{ l("Export", "ទាញយក") }}</h2>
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
              Timeline
            </button>
            <button @click="archive">ZIP</button>
            <template v-if="!single">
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
                Scene {{ v }}
              </button>
            </template>
          </template>
        </div>
      </section>
    </fieldset>
    <div
      class="sticky bottom-2 rounded-xl bg-white dark:bg-gray-900 shadow-sm"
      aria-live="polite"
    >
      <p
        v-if="quotaPaused"
        role="status"
        class="p-2 text-amber-800 dark:text-amber-300"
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
      <p v-if="error" class="text-red-600 dark:text-red-300">{{ error }}</p>
      <div v-if="busy">
        {{ l("Working", "កំពុងដំណើរការ") }}… {{ progress }}
        <button v-if="job" @click="cancel">{{ l("Cancel", "បោះបង់") }}</button>
      </div>
      <audio v-if="preview" :src="preview" class="w-full" controls autoplay />
    </div>
  </div>
</template>
<style scoped>
section,
article {
  display: grid;
  gap: 1rem;
  min-width: 0;
}
section {
  padding: 1rem;
  border: 1px solid #8884;
  border-radius: 0.75rem;
}
article {
  border-top: 1px solid #8884;
  padding-top: 1rem;
  gap: 0.65rem;
  grid-template-columns: minmax(0, 1fr);
}
label,
h2 {
  display: block;
  font-weight: 600;
  min-width: 0;
}
input:not([type="checkbox"]),
select,
textarea,
button {
  max-width: 100%;
  min-width: 0;
  border: 1px solid #8886;
  border-radius: 0.5rem;
  background: transparent;
  color: inherit;
  padding: 0.55rem;
  font-weight: 400;
}
input:not([type="checkbox"]),
textarea,
label select {
  width: 100%;
  display: block;
  margin-top: 0.25rem;
}
option {
  color: #111827;
  background: white;
}
button {
  width: fit-content;
  cursor: pointer;
}
button:hover {
  background: #8882;
}
button.primary {
  background: #111827;
  color: white;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
summary {
  cursor: pointer;
  overflow-wrap: anywhere;
}
details[open] > * {
  margin-bottom: 0.6rem;
}
p {
  overflow-wrap: anywhere;
  opacity: 0.85;
}
</style>
