<script setup lang="ts">
import { computed, ref } from "vue";
import { useVoiceSettings, voiceLimits } from "~/composables/useVoiceSettings";
import type { VoiceActor } from "../../../api/src/text-to-voice/studio-contract";

const voice = defineModel<VoiceActor>({ required: true });
const { l } = useVoiceSettings();
const panel = ref<HTMLDetailsElement>();
// Closed settings still shape the audio, so say how many are in use.
const active = computed(
  () =>
    [
      voice.value.tone,
      voice.value.accent,
      voice.value.texture,
      voice.value.instructions,
    ].filter((value) => value?.trim()).length + Number(voice.value.pitch !== 0),
);
defineExpose({
  open: () => {
    if (panel.value) panel.value.open = true;
  },
});
</script>

<template>
  <details ref="panel" class="voice-group">
    <summary>
      {{ l("Advanced settings", "ការកំណត់បន្ថែម") }}
      <span v-if="active" class="voice-count">{{ active }}</span>
    </summary>
    <div class="mt-3 space-y-3">
      <!-- The speaker's identity. A character fills it in, and it stays editable here. -->
      <slot name="manual" />
      <div class="voice-grid">
        <label>
          <span>{{ l("Tone", "ទឹកដមសំឡេង") }} <i aria-hidden="true">≈</i></span>
          <input
            v-model="voice.tone"
            :maxlength="voiceLimits.tone"
            :placeholder="l('Warm', 'កក់ក្ដៅ')"
          />
        </label>
        <label>
          <span>{{ l("Accent", "សំនៀង") }} <i aria-hidden="true">≈</i></span>
          <input
            v-model="voice.accent"
            :maxlength="voiceLimits.trait"
            :placeholder="l('Phnom Penh', 'ភ្នំពេញ')"
          />
        </label>
        <label>
          <span
            >{{ l("Texture", "លក្ខណៈសំឡេង") }} <i aria-hidden="true">≈</i></span
          >
          <input
            v-model="voice.texture"
            :maxlength="voiceLimits.trait"
            :placeholder="l('Soft, breathy', 'ទន់ មានខ្យល់')"
          />
        </label>
        <label>
          <span class="flex justify-between gap-2"
            >{{ l("Pitch", "កម្ពស់សំឡេង")
            }}<output>{{ voice.pitch > 0 ? "+" : "" }}{{ voice.pitch }}</output></span
          >
          <input
            v-model.number="voice.pitch"
            type="range"
            v-bind="voiceLimits.pitch"
          />
        </label>
      </div>
      <label>
        <span class="flex justify-between gap-2"
          ><span
            >{{ l("Custom instructions", "ការណែនាំផ្ទាល់ខ្លួន") }}
            <i aria-hidden="true">≈</i></span
          ><small
            >{{ voice.instructions.length }} /
            {{ voiceLimits.instructions }}</small
          ></span
        >
        <textarea
          v-model="voice.instructions"
          rows="3"
          :maxlength="voiceLimits.instructions"
          :placeholder="
            l(
              'Emphasise numbers. Pause before the last sentence.',
              'សង្កត់ធ្ងន់លើលេខ។ ឈប់បន្តិចមុនប្រយោគចុងក្រោយ។',
            )
          "
        />
      </label>
      <slot />
    </div>
  </details>
</template>
