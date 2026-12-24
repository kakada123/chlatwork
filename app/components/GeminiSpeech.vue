<script setup lang="ts">
import { encodeRecording, recording, speechChunks } from "~/lib/gemini-speech";
import { useLanguage } from "~/composables/useLanguage";
const text = defineModel<string>({ required: true });
const { user } = useAuth();
const { isKhmer } = useLanguage();
const l = (en: string, km: string) => (isKhmer.value ? km : en);
const voices = {
  Kore: ["Firm · Presentations", "រឹងមាំ · បទបង្ហាញ"],
  Puck: ["Upbeat · Conversation", "រីករាយ · សន្ទនា"],
  Zephyr: ["Bright · Advertising", "ភ្លឺថ្លា · ផ្សាយពាណិជ្ជកម្ម"],
  Charon: ["Informative · News", "ច្បាស់លាស់ · ព័ត៌មាន"],
  Fenrir: ["Excitable · Promotions", "រំភើប · ផ្សព្វផ្សាយ"],
  Leda: ["Youthful · Lessons", "ក្មេងស្រស់ · មេរៀន"],
  Aoede: ["Breezy · Stories", "ស្រទន់ · រឿងនិទាន"],
  Iapetus: ["Clear · Alphabet", "ច្បាស់ · អក្ខរក្រម"],
} as const;
const styles = {
  natural: ["Natural", "ធម្មជាតិ"],
  friendly: ["Friendly", "រួសរាយ"],
  professional: ["Professional", "វិជ្ជាជីវៈ"],
  storytelling: ["Storytelling", "និទានរឿង"],
  "children-education": ["Children’s education", "ការអប់រំកុមារ"],
  news: ["News presenter", "អ្នកអានព័ត៌មាន"],
  advertisement: ["Advertisement", "ផ្សាយពាណិជ្ជកម្ម"],
  emotional: ["Emotional", "បញ្ចេញអារម្មណ៍"],
  calm: ["Calm", "ស្ងប់ស្ងាត់"],
  energetic: ["Energetic", "ស្វាហាប់"],
} as const;
const settings = reactive({
  lang: "km",
  voice: "Kore",
  style: "natural",
  speed: 1,
  tone: "",
  emotion: "",
  instructions: "",
});
const separate = ref(false),
  pause = ref(800);
const count = computed(() => Array.from(text.value).length);
const chunks = computed(() => {
  if (count.value > 12000) return [];
  try {
    return speechChunks(text.value, separate.value).filter((s) => s.trim());
  } catch {
    return [];
  }
});
const busy = ref(false),
  done = ref(0),
  error = ref(""),
  url = ref(""),
  preview = ref("");
useReportToolActivity({ busy: () => busy.value, failed: () => Boolean(error.value) });
const player = ref<HTMLAudioElement>();
let parts: Blob[] = [],
  take = "",
  controller: AbortController | undefined;
function reset() {
  controller?.abort();
  for (const src of [url.value, preview.value])
    if (src) URL.revokeObjectURL(src);
  url.value = preview.value = error.value = take = "";
  parts = [];
  done.value = 0;
}
watch([text, settings, separate, () => user.value?.id], reset, {
  deep: true,
  flush: "sync",
});
// Silence belongs to the timeline. Adjusting it should never bill another take.
watch(pause, () => {
  if (!url.value) return;
  URL.revokeObjectURL(url.value);
  url.value = URL.createObjectURL(recording(parts, pause.value));
});
onBeforeUnmount(reset);
function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function requestAudio(
  body: FormData | Record<string, unknown>,
  signal: AbortSignal,
) {
  const response = await fetch("/api/text-to-voice", {
    method: "POST",
    signal,
    ...(body instanceof FormData
      ? { body }
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (!response.ok)
    throw Object.assign(new Error("Speech failed"), {
      status: response.status,
    });
  return response.blob();
}

async function run(action: "preview" | "generate" | "mp3") {
  if (busy.value) return;
  if (action === "generate" && url.value) {
    reset();
    take = crypto.randomUUID();
  }
  busy.value = true;
  error.value = "";
  controller = new AbortController();
  const signal = controller.signal;
  try {
    if (action === "mp3") {
      const pcm = recording(parts, separate.value ? pause.value : 0).slice(44);
      const mp3 = await encodeRecording(pcm, (part) => {
        const form = new FormData();
        form.append("pcm", part, "audio.pcm");
        return requestAudio(form, signal);
      });
      save(mp3, "speech.mp3");
      return;
    }
    const sample =
      settings.lang === "km"
        ? "សួស្តី! ក។ កា។ ខ។ ខ្លា។"
        : "Hello! Welcome to today's lesson.";
    const queue = action === "preview" ? [sample] : chunks.value;
    for (
      let i = action === "preview" ? 0 : parts.length;
      i < queue.length;
      i++
    ) {
      const pcm = await requestAudio(
        {
          provider: "gemini",
          ...settings,
          text: queue[i],
          format: "pcm",
          take: action === "preview" ? "" : take,
        },
        signal,
      );
      if (signal.aborted) return;
      if (
        !pcm.size ||
        pcm.size % 2 ||
        !pcm.type.startsWith("application/octet-stream")
      )
        throw new Error();
      if (action === "preview") {
        if (preview.value) URL.revokeObjectURL(preview.value);
        preview.value = URL.createObjectURL(recording([pcm], 0));
        await nextTick();
        await player.value?.play().catch(() => {});
        return;
      }
      parts.push(pcm);
      done.value = parts.length;
    }
    url.value = URL.createObjectURL(
      recording(parts, separate.value ? pause.value : 0),
    );
  } catch (e) {
    if (signal.aborted) return;
    const status = (e as { status?: number }).status;
    error.value =
      status === 429
        ? l(
            "Usage limit reached. Try later.",
            "ដល់កម្រិតប្រើប្រាស់។ សូមព្យាយាមពេលក្រោយ។",
          )
        : status === 401
          ? l("Sign in again.", "សូមចូលគណនីម្តងទៀត។")
          : status === 504
            ? l(
                "Timed out. Retry this segment.",
                "អស់ពេល។ សូមសាកផ្នែកនេះឡើងវិញ។",
              )
            : l(
                "Audio unavailable. Retry or shorten the passage.",
                "មិនអាចបង្កើតសំឡេង។ សូមសាកម្តងទៀត ឬកាត់អត្ថបទឱ្យខ្លី។",
              );
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section
    class="grid min-w-0 gap-5 rounded-xl border bg-white p-4 text-sm text-gray-900 dark:border-white/15 dark:bg-slate-900 dark:text-white lg:grid-cols-[minmax(0,1fr)_320px]"
  >
    <div class="min-w-0 space-y-4">
      <label class="flex justify-between" for="gemini-text"
        >{{ l("Transcript", "អត្ថបទ") }}
        <span :class="{ 'text-red-500': count > 12000 }"
          >{{ count }} / 12,000</span
        ></label
      >
      <textarea
        id="gemini-text"
        v-model="text"
        :disabled="busy"
        :lang="settings.lang"
        class="h-64 w-full resize-y rounded-lg border bg-transparent p-3 text-base leading-8 lg:h-80"
        style="font-family: var(--khmer-font)"
      />
      <p class="opacity-80">
        {{
          l(
            "Gemini receives your text and instructions. Previews, retries and new takes may incur charges.",
            "Gemini ទទួលអត្ថបទ និងការណែនាំ។ ការសាកសំឡេង និងបង្កើតឡើងវិញអាចមានថ្លៃ។",
          )
        }}
        · {{ chunks.length }} {{ l("segments", "ផ្នែក") }}
      </p>
      <p v-if="!user">
        {{ l("Sign in to generate speech.", "ចូលគណនីដើម្បីបង្កើតសំឡេង។") }}
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          class="bg-sky-700 text-white"
          :disabled="busy || !user || !chunks.length"
          @click="run('generate')"
        >
          {{
            url
              ? l("Regenerate", "បង្កើតឡើងវិញ")
              : done
                ? l("Resume", "បន្ត")
                : l("Generate speech", "បង្កើតសំឡេង")
          }}
        </button>
        <button v-if="busy" @click="controller?.abort()">
          {{ l("Stop", "បញ្ឈប់") }}
        </button>
        <button v-else @click="text = ''">{{ l("Clear", "សម្អាត") }}</button>
      </div>
      <div v-if="busy || done" role="status">
        {{ done }} / {{ chunks.length }}
        <progress class="w-full" :value="done" :max="chunks.length || 1" />
      </div>
      <p v-if="error" role="alert" class="text-red-500">{{ error }}</p>
      <template v-if="url">
        <audio :src="url" controls class="w-full" />
        <div class="flex flex-wrap gap-2">
          <a :href="url" download="speech.wav"
            >{{ l("Download", "ទាញយក") }} WAV</a
          ><button :disabled="busy" @click="run('mp3')">
            {{ l("Download", "ទាញយក") }} MP3
          </button>
        </div>
        <details v-if="separate">
          <summary>{{ l("Individual recordings", "សំឡេងនីមួយៗ") }}</summary>
          <button
            v-for="(chunk, i) in chunks"
            :key="i"
            class="max-w-full truncate"
            @click="
              save(recording([parts[i]!], 0), 'segment-' + (i + 1) + '.wav')
            "
          >
            {{ i + 1 }} · {{ chunk }}
          </button>
        </details>
      </template>
    </div>
    <fieldset
      :disabled="busy"
      class="min-w-0 space-y-4 rounded-lg bg-gray-50 p-4 dark:bg-white/5"
    >
      <label
        >{{ l("Language", "ភាសា")
        }}<select v-model="settings.lang">
          <option value="km">ខ្មែរ</option>
          <option value="en">English</option>
        </select></label
      >
      <label
        >{{ l("Voice", "សំឡេង")
        }}<select v-model="settings.voice">
          <option v-for="(info, id) in voices" :key="id" :value="id">
            {{ id }} · {{ info[isKhmer ? 1 : 0] }}
          </option>
        </select></label
      >
      <button :disabled="!user" @click="run('preview')">
        ▷ {{ l("Preview voice", "សាកសំឡេង") }}
      </button>
      <audio
        v-if="preview"
        ref="player"
        :src="preview"
        controls
        class="w-full"
      />
      <label
        >{{ l("Speaking style", "របៀបនិយាយ")
        }}<select v-model="settings.style">
          <option v-for="(name, id) in styles" :key="id" :value="id">
            {{ name[isKhmer ? 1 : 0] }}
          </option>
        </select></label
      >
      <label
        >{{ l("Speed", "ល្បឿន") }} · {{ settings.speed }}×<input
          v-model.number="settings.speed"
          type="range"
          min="0.7"
          max="1.4"
          step="0.1"
      /></label>
      <label
        ><input type="checkbox" v-model="separate" />
        {{
          l("Separate sentences for lessons", "បំបែកប្រយោគសម្រាប់មេរៀន")
        }}</label
      >
      <label v-if="separate"
        >{{ l("Added silence", "រយៈពេលស្ងាត់បន្ថែម") }} · {{ pause }} ms<input
          type="range"
          v-model.number="pause"
          min="0"
          max="3000"
          step="50"
      /></label>
      <details class="space-y-3">
        <summary>{{ l("Advanced settings", "ការកំណត់បន្ថែម") }}</summary>
        <label
          >{{ l("Tone", "សំនៀង")
          }}<input v-model="settings.tone" maxlength="40"
        /></label>
        <label
          >{{ l("Emotion", "អារម្មណ៍")
          }}<input v-model="settings.emotion" maxlength="40"
        /></label>
        <label
          >{{ l("Delivery instructions", "ការណែនាំសម្រាប់ការអាន")
          }}<textarea v-model="settings.instructions" maxlength="500" />
        </label>
      </details>
    </fieldset>
  </section>
</template>
<style scoped>
button,
a,
select,
input:not([type="checkbox"]),
fieldset textarea {
  border: 1px solid #a3a3a366;
  border-radius: 0.6rem;
  padding: 0.6rem 0.8rem;
  min-height: 44px;
}
select,
input:not([type="checkbox"]),
fieldset textarea {
  display: block;
  width: 100%;
  background: transparent;
  margin-top: 0.35rem;
}
option {
  color: #202124;
  background: white;
}
label {
  display: block;
  font-weight: 600;
}
button:disabled {
  opacity: 0.5;
}
summary {
  cursor: pointer;
}
</style>
