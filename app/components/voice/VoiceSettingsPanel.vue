<script setup lang="ts">
import { ref, watch } from "vue";
import ModernSelect from "~/components/ModernSelect.vue";
import VoiceAdvancedSettings from "~/components/voice/VoiceAdvancedSettings.vue";
import VoiceCharacterLibrary from "~/components/voice/VoiceCharacterLibrary.vue";
import VoiceSelector from "~/components/voice/VoiceSelector.vue";
import {
  useVoiceSettings,
  voiceLimits,
  voicesFor,
} from "~/composables/useVoiceSettings";
import type { VoiceCharacter } from "~/lib/voice-characters";
import type { VoiceActor } from "../../../api/src/text-to-voice/studio-contract";

const voice = defineModel<VoiceActor>({ required: true });
defineProps<{
  /** Start with the character list open. Leave it closed where many voices share a page. */
  browseCharacters?: boolean;
  previewDisabled?: boolean;
  previewing?: boolean;
}>();
// Carries the voice to play, which is a character's own preset when previewing from the list.
defineEmits<{ preview: [voice: VoiceActor, character?: VoiceCharacter] }>();
const { l, capabilities, preset } = useVoiceSettings();
const advanced = ref<InstanceType<typeof VoiceAdvancedSettings>>();
const library = ref<InstanceType<typeof VoiceCharacterLibrary>>();
defineExpose({ openAdvanced: () => advanced.value?.open() });

// Gender picks from the matching voices. Keep the current one whenever it still fits.
watch(
  () => voice.value.gender,
  (gender) => {
    const voices = voicesFor(gender);
    if (!voices.includes(voice.value.voiceId)) voice.value.voiceId = voices[0]!;
  },
  { flush: "sync" },
);
</script>

<template>
  <div class="voice-settings">
    <section class="voice-group">
      <h3>{{ l("ChlatWork Original Characters", "តួអង្គដើម ChlatWork") }}</h3>
      <VoiceCharacterLibrary
        ref="library"
        v-model="voice"
        :expanded="browseCharacters"
        :preview-disabled="previewDisabled"
        :previewing="previewing"
        @preview="(...sound) => $emit('preview', ...sound)"
      />
      <slot name="preview" />
    </section>

    <section class="voice-group">
      <h3>{{ l("Voice", "សំឡេង") }}</h3>
      <VoiceSelector
        v-model="voice.voiceId"
        :gender="voice.gender"
        :preview-disabled="previewDisabled"
        :previewing="previewing"
        @preview="library?.preview()"
      />
      <div class="voice-grid">
        <label>
          <span>{{ l("Emotion", "អារម្មណ៍") }} <i aria-hidden="true">≈</i></span>
          <ModernSelect v-model="voice.defaultEmotion" class="w-full">
            <option v-for="v in capabilities.emotions" :key="v" :value="v">
              {{ preset(v) }}
            </option>
          </ModernSelect>
        </label>
        <label>
          <span
            >{{ l("Speaking style", "របៀបនិយាយ") }}
            <i aria-hidden="true">≈</i></span
          >
          <ModernSelect v-model="voice.speakingStyle" class="w-full">
            <option v-for="v in capabilities.styles" :key="v" :value="v">
              {{ preset(v) }}
            </option>
          </ModernSelect>
        </label>
      </div>
      <label class="max-w-xl">
        <span class="flex justify-between gap-2"
          >{{ l("Speed", "ល្បឿន")
          }}<output>{{ voice.speed.toFixed(2) }}×</output></span
        >
        <input
          v-model.number="voice.speed"
          type="range"
          v-bind="voiceLimits.speed"
        />
      </label>
    </section>

    <VoiceAdvancedSettings ref="advanced" v-model="voice">
      <template #manual>
        <div class="voice-grid">
          <label>
            <span>{{ l("Speaker name", "ឈ្មោះ") }}</span>
            <input
              v-model="voice.name"
              :maxlength="voiceLimits.name"
              :title="
                l(
                  'Labels your files. Never read aloud.',
                  'ប្រើសម្រាប់ដាក់ឈ្មោះឯកសារ។ មិនអានចេញសំឡេងទេ។',
                )
              "
            />
          </label>
          <label>
            <span>{{ l("Gender", "ភេទ") }}</span>
            <ModernSelect v-model="voice.gender" class="w-full">
              <option value="any">{{ l("Any", "ណាមួយក៏បាន") }}</option>
              <option value="male">{{ l("Male", "ប្រុស") }}</option>
              <option value="female">{{ l("Female", "ស្រី") }}</option>
            </ModernSelect>
          </label>
          <label>
            <span>{{ l("Age", "អាយុ") }} <i aria-hidden="true">≈</i></span>
            <ModernSelect v-model="voice.ageGroup" class="w-full">
              <option v-for="v in capabilities.ages" :key="v" :value="v">
                {{ preset(v) }}
              </option>
            </ModernSelect>
          </label>
          <label>
            <span>{{ l("Language", "ភាសា") }}</span>
            <ModernSelect v-model="voice.language" class="w-full">
              <option value="km">ខ្មែរ</option>
              <option value="en">English</option>
            </ModernSelect>
          </label>
        </div>
      </template>
      <slot name="advanced" />
    </VoiceAdvancedSettings>

    <p class="voice-note">
      {{
        l(
          "≈ Approximate. Gemini receives these as directions, so results vary. Voice, speed and pitch are applied exactly.",
          "≈ ប្រហាក់ប្រហែល។ Gemini ទទួលជាការណែនាំ ដូច្នេះលទ្ធផលអាចខុសគ្នា។ សំឡេង ល្បឿន និងកម្ពស់សំឡេង អនុវត្តតាមតម្លៃពិត។",
        )
      }}
    </p>
  </div>
</template>

<style scoped>
.voice-settings {
  display: grid;
  gap: 1rem;
  min-width: 0;
  font-size: 0.875rem;
}
.voice-settings :deep(.voice-group) {
  min-width: 0;
}
section.voice-group {
  display: grid;
  gap: 0.75rem;
}
.voice-settings :deep(.voice-group + .voice-group) {
  padding-top: 1rem;
  border-top: 1px solid var(--app-color-border);
}
/* Two columns in the narrow Gemini sidebar, up to four across the full-width Studio cast. */
.voice-settings :deep(.voice-grid) {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
}
h3,
.voice-settings :deep(summary) {
  font-weight: 600;
}
.voice-settings :deep(summary) {
  min-height: 2rem;
  cursor: pointer;
}
.voice-settings :deep(label) {
  display: block;
  min-width: 0;
}
.voice-settings :deep(label > span:first-child) {
  margin-bottom: 0.3rem;
  color: var(--app-color-muted-text);
  font-size: 0.8125rem;
  font-weight: 500;
}
.voice-settings :deep(label > span:first-child:not(.flex)) {
  display: block;
}
.voice-settings :deep(i) {
  font-style: normal;
  opacity: 0.7;
}
.voice-settings :deep(output) {
  color: var(--app-color-text);
  font-variant-numeric: tabular-nums;
}
.voice-settings :deep(label > input:not([type="range"])),
.voice-settings :deep(label > textarea) {
  display: block;
  width: 100%;
  min-height: 44px;
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  background: var(--app-color-control-bg);
  color: inherit;
  font-weight: 400;
}
.voice-settings :deep(label > input[type="range"]) {
  display: block;
  width: 100%;
  min-height: 32px;
  accent-color: var(--app-color-accent);
}
.voice-settings :deep(.voice-count) {
  margin-left: 0.35rem;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--app-color-accent-soft);
  color: var(--app-color-accent);
  font-size: 0.75rem;
}
.voice-note {
  color: var(--app-color-muted-text);
  font-size: 0.75rem;
  line-height: 1.6;
}
</style>
