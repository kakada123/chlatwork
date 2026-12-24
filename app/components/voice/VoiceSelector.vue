<script setup lang="ts">
import { computed } from "vue";
import ModernSelect from "~/components/ModernSelect.vue";
import { useVoiceSettings, voicesFor } from "~/composables/useVoiceSettings";
import type { VoiceActor } from "../../../api/src/text-to-voice/studio-contract";

const voiceId = defineModel<string>({ required: true });
const props = defineProps<{
  gender: VoiceActor["gender"];
  previewDisabled?: boolean;
  previewing?: boolean;
}>();
defineEmits<{ preview: [] }>();
const { l, voiceNote } = useVoiceSettings();
const voices = computed(() => voicesFor(props.gender));
</script>

<template>
  <div class="flex max-w-xl items-end gap-2">
    <label class="min-w-0 flex-1">
      <span>{{ l("Voice", "សំឡេង") }}</span>
      <ModernSelect v-model="voiceId" class="w-full">
        <option v-for="id in voices" :key="id" :value="id">
          {{ id }} · {{ voiceNote(id) }}
        </option>
      </ModernSelect>
    </label>
    <button
      type="button"
      class="voice-preview"
      :disabled="previewDisabled || previewing"
      :aria-busy="previewing"
      @click="$emit('preview')"
    >
      <span aria-hidden="true">{{ previewing ? "…" : "▷" }}</span>
      {{ l("Preview voice", "សាកសំឡេង") }}
    </button>
  </div>
</template>

<style scoped>
.voice-preview {
  flex: none;
  min-height: 44px;
  padding: 0 0.85rem;
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}
.voice-preview:hover:not(:disabled) {
  background: var(--app-color-hover);
}
.voice-preview:disabled {
  opacity: 0.5;
}
</style>
