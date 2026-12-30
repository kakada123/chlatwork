<script setup lang="ts">
import { encodeRecording, recording, speechChunks } from "~/lib/gemini-speech";
import ModernCheckbox from "~/components/ModernCheckbox.vue";
import VoicePronunciations from "~/components/voice/VoicePronunciations.vue";
import VoiceSettingsPanel from "~/components/voice/VoiceSettingsPanel.vue";
import {
  createVoice,
  isIncomplete,
  usedPronunciations,
  useVoiceSettings,
  voicePerformance,
  voiceSample,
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
import type { VoiceActor } from "../../api/src/text-to-voice/studio-contract";
const text = defineModel<string>({ required: true });
const { user } = useAuth();
const { l } = useVoiceSettings();
const { voiceOf } = useVoiceCharacters();
const voice = ref(createVoice(voiceOf(defaultCharacter)));
const dictionary = ref<Pronunciation[]>([]);
const panel = ref<InstanceType<typeof VoiceSettingsPanel>>();
const pronunciations = ref<InstanceType<typeof VoicePronunciations>>();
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
  warning = ref(""),
  sampling = ref(false),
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
  url.value = preview.value = error.value = warning.value = take = "";
  parts = [];
  done.value = 0;
}
// Any change that can alter the audio discards takes made with the previous settings.
const voiceKey = computed(() =>
  JSON.stringify([
    voicePerformance(voice.value),
    usedPronunciations(dictionary.value),
  ]),
);
watch([text, voiceKey, separate, () => user.value?.id], reset, {
  flush: "sync",
});
// Silence belongs to the timeline. Adjusting it should never bill another take.
watch(pause, () => {
  if (!url.value) return;
  URL.revokeObjectURL(url.value);
  url.value = URL.createObjectURL(recording(parts, pause.value));
});
onBeforeUnmount(reset);
// The speaker's name labels downloads. It is never part of the spoken text.
const fileName = computed(
  () =>
    voice.value.name
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, "-")
      .replace(/^[-.]+|[-.]+$/g, "") || "speech",
);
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
  if (response.headers.get("x-speech-warning"))
    warning.value = l(
      "Audio processing is unavailable. Speed, pitch and volume were not adjusted.",
      "មិនអាចកែសំឡេងបានទេ។ ល្បឿន កម្ពស់សំឡេង និងកម្រិតសំឡេង មិនត្រូវបានកែទេ។",
    );
  return response.blob();
}

// Previews and final audio describe the voice to the API in exactly the same way.
async function speak(
  speaker: VoiceActor,
  passage: string,
  signal: AbortSignal,
  takeId = "",
) {
  const pcm = await requestAudio(
    {
      provider: "gemini",
      lang: speaker.language,
      actor: { ...speaker, name: speaker.name.trim() || "Speaker" },
      dictionary: usedPronunciations(dictionary.value),
      text: passage,
      format: "pcm",
      take: takeId,
    },
    signal,
  );
  if (
    !signal.aborted &&
    (!pcm.size || pcm.size % 2 || !pcm.type.startsWith("application/octet-stream"))
  )
    throw new Error();
  return pcm;
}
async function playPreview(source: string) {
  if (preview.value) URL.revokeObjectURL(preview.value);
  // Clear first, so choosing the same approved recording again plays it again.
  preview.value = "";
  await nextTick();
  preview.value = source;
  await nextTick();
  await player.value?.play().catch(() => {});
}

async function run(
  action: "preview" | "generate" | "mp3",
  speaker: VoiceActor = voice.value,
  character?: VoiceCharacter,
) {
  if (busy.value) return;
  if (action !== "mp3" && dictionary.value.some(isIncomplete)) {
    panel.value?.openAdvanced();
    void nextTick(() => pronunciations.value?.focusInvalid());
    return;
  }
  if (action === "generate" && url.value) {
    reset();
    take = crypto.randomUUID();
  }
  busy.value = true;
  sampling.value = action === "preview";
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
      save(mp3, fileName.value + ".mp3");
      return;
    }
    if (action === "preview") {
      const words = usedPronunciations(dictionary.value);
      const approved = !words.length && approvedPreview(speaker, character);
      if (approved) return await playPreview(approved);
      const line = previewLine(speaker, character, voiceSample(speaker.language));
      const sound = [voicePerformance(speaker), words, line];
      let pcm = await readPreview(sound);
      if (!pcm) {
        pcm = await speak(speaker, line, signal);
        if (signal.aborted) return;
        // Audio that skipped processing is not what this voice sounds like, so it is not kept.
        if (!warning.value) void writePreview(sound, pcm);
      }
      return await playPreview(URL.createObjectURL(recording([pcm], 0)));
    }
    const queue = chunks.value;
    for (let i = parts.length; i < queue.length; i++) {
      const pcm = await speak(voice.value, queue[i]!, signal, take);
      if (signal.aborted) return;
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
    busy.value = sampling.value = false;
  }
}
</script>

<template>
  <section
    class="gemini-speech grid min-w-0 gap-5 rounded-xl border bg-white p-4 text-sm text-gray-900 dark:border-white/15 dark:bg-slate-900 dark:text-white lg:grid-cols-[minmax(0,1fr)_360px]"
  >
    <div class="min-w-0 space-y-4">
      <label class="flex justify-between font-semibold" for="gemini-text"
        >{{ l("Transcript", "អត្ថបទ") }}
        <span
          class="font-normal"
          :class="{ 'text-red-500': count > 12000 }"
          >{{ count }} / 12,000</span
        ></label
      >
      <textarea
        id="gemini-text"
        v-model="text"
        :disabled="busy"
        :lang="voice.language"
        class="h-64 w-full resize-y rounded-lg border bg-transparent p-3 text-base leading-8 lg:h-[26rem]"
        style="font-family: var(--khmer-font)"
      />
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
        <ModernCheckbox v-model="separate" :disabled="busy">
          {{
            l("Separate sentences for lessons", "បំបែកប្រយោគសម្រាប់មេរៀន")
          }}
        </ModernCheckbox>
        <label v-if="separate" class="flex flex-wrap items-center gap-2"
          >{{ l("Added silence", "រយៈពេលស្ងាត់បន្ថែម") }} · {{ pause }} ms<input
            v-model.number="pause"
            type="range"
            :disabled="busy"
            min="0"
            max="3000"
            step="50"
        /></label>
      </div>
      <p class="opacity-80">
        {{
          l(
            "Gemini receives your text and instructions. Previews, retries and new takes may incur charges.",
            "Gemini ទទួលអត្ថបទ និងការណែនាំ។ ការសាកសំឡេង និងបង្កើតឡើងវិញអាចមានថ្លៃ។",
          )
        }}
        · {{ chunks.length }} {{ l("segments", "ផ្នែក") }}
      </p>
    </div>
    <div class="min-w-0 space-y-3">
      <p v-if="!user">
        {{ l("Sign in to generate speech.", "ចូលគណនីដើម្បីបង្កើតសំឡេង។") }}
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          class="primary"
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
      <div v-if="(busy && !sampling) || done" role="status">
        {{ done }} / {{ chunks.length }}
        <progress class="w-full" :value="done" :max="chunks.length || 1" />
      </div>
      <p v-if="error" role="alert" class="text-red-500">{{ error }}</p>
      <p v-if="warning" role="status" class="text-amber-800 dark:text-amber-300">
        {{ warning }}
      </p>
      <template v-if="url">
        <audio :src="url" controls class="w-full" />
        <div class="flex flex-wrap gap-2">
          <a :href="url" :download="fileName + '.wav'"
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
              save(
                recording([parts[i]!], 0),
                fileName + '-' + (i + 1) + '.wav',
              )
            "
          >
            {{ i + 1 }} · {{ chunk }}
          </button>
        </details>
      </template>
    </div>
    <fieldset
      :disabled="busy"
      class="gemini-settings min-w-0 rounded-lg border p-4"
    >
      <VoiceSettingsPanel
        ref="panel"
        v-model="voice"
        browse-characters
        :preview-disabled="!user || busy"
        :previewing="sampling"
        @preview="(speaker, character) => run('preview', speaker, character)"
      >
        <template #preview>
          <audio
            v-if="preview"
            ref="player"
            :src="preview"
            controls
            class="w-full"
          />
        </template>
        <template #advanced>
          <VoicePronunciations ref="pronunciations" v-model="dictionary" />
        </template>
      </VoiceSettingsPanel>
    </fieldset>
  </section>
</template>
<style scoped>
button,
a {
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  padding: 0.6rem 0.9rem;
  min-height: 44px;
}
button.primary {
  background: var(--app-color-brand);
  color: var(--app-color-on-brand);
  font-weight: 600;
}
button:disabled {
  opacity: 0.5;
}
summary {
  cursor: pointer;
}
input[type="range"] {
  accent-color: var(--app-color-accent);
}
.gemini-settings {
  border-color: var(--app-color-border);
  background: var(--app-color-card-muted-bg);
}
/* Dark controls share the muted surface colour, so let the darker card show around them. */
:global(.dark .gemini-settings) {
  background: transparent;
}
@media (min-width: 1024px) {
  /* The actions sit right under the script while the settings run alongside both. */
  .gemini-speech {
    grid-template-rows: auto 1fr;
  }
  .gemini-settings {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
}
</style>
