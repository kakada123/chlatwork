<script setup lang="ts">
import { ref } from "vue";
import {
  isIncomplete,
  useVoiceSettings,
  voiceLimits,
  type Pronunciation,
} from "~/composables/useVoiceSettings";

const rows = defineModel<Pronunciation[]>({ required: true });
const { l } = useVoiceSettings();
const root = ref<HTMLElement>();
defineExpose({
  focusInvalid: () =>
    root.value
      ?.querySelector<HTMLInputElement>('[aria-invalid="true"]')
      ?.focus(),
});
</script>

<template>
  <div ref="root" class="space-y-2">
    <div v-for="(row, i) in rows" :key="i">
      <div class="flex gap-2">
        <input
          v-model="row.word"
          maxlength="80"
          :aria-label="l('Original', 'ពាក្យដើម')"
          :placeholder="l('Original', 'ពាក្យដើម')"
          :aria-invalid="isIncomplete(row) && !row.word.trim()"
        />
        <input
          v-model="row.reading"
          maxlength="100"
          :aria-label="l('Read as', 'អានថា')"
          :placeholder="l('Read as', 'អានថា')"
          :aria-invalid="isIncomplete(row) && !row.reading.trim()"
        />
        <button
          type="button"
          class="shrink-0"
          :aria-label="l('Remove pronunciation', 'លុបការបញ្ចេញសំឡេង')"
          @click="rows.splice(i, 1)"
        >
          ×
        </button>
      </div>
      <p v-if="isIncomplete(row)" class="mt-1 text-red-600 dark:text-red-300">
        {{
          l(
            "Fill in both fields or remove this pronunciation.",
            "បំពេញទាំងពីរប្រអប់ ឬលុបជួរនេះ។",
          )
        }}
      </p>
    </div>
    <button
      type="button"
      :disabled="rows.length >= voiceLimits.dictionary"
      @click="rows.push({ word: '', reading: '' })"
    >
      + {{ l("Pronunciation", "ការបញ្ចេញសំឡេង") }}
    </button>
  </div>
</template>

<style scoped>
input,
button {
  min-width: 0;
  min-height: 44px;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  background: transparent;
  color: inherit;
  font-weight: 400;
}
input {
  flex: 1;
  background: var(--app-color-control-bg);
}
input[aria-invalid="true"] {
  border-color: #dc2626;
}
button:disabled {
  opacity: 0.5;
}
</style>
