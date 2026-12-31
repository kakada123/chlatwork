<script setup lang="ts">
import { Copy, GripVertical, Play, RefreshCw, Sparkles, Trash2 } from "lucide-vue-next";
import ModernSelect from "~/components/ModernSelect.vue";
import { useProduction } from "~/composables/useProduction";
import { useVoiceSettings } from "~/composables/useVoiceSettings";
import { durationMs, takeAudio } from "~/lib/voice-production/export";
import { chosenTake, duplicateLine, lineState, projectLimits, type DialogueLine } from "~/lib/voice-production/project";

const line = defineModel<DialogueLine>({ required: true });
defineProps<{ index: number }>();
const { l, project, scene, lineId, selectLine, audio, busy, cooldown, generate, playTake, playable } = useProduction();
const { preset } = useVoiceSettings();
const member = computed(() => project.value.cast.find((entry) => entry.id === line.value.actorId));
const state = computed(() => lineState(project.value, line.value));
const labels = computed(() => ({
  empty: l("Empty", "ទទេ"),
  missing: l("No audio", "គ្មានសំឡេង"),
  outdated: l("Changed", "បានកែ"),
  failed: l("Failed", "បរាជ័យ"),
  ready: seconds.value,
}));
const seconds = computed(() => {
  const pcm = takeAudio(line.value, audio.get(chosenTake(line.value)?.audio ?? ""));
  return pcm ? (durationMs(pcm) / 1000).toFixed(1) + "s" : "";
});
const field = ref<HTMLTextAreaElement>();
// The block is as tall as its words, so a page of dialogue reads like a script.
function fit() {
  if (!field.value) return;
  field.value.style.height = "auto";
  field.value.style.height = field.value.scrollHeight + "px";
}
onMounted(fit);
watch(() => line.value.text, () => nextTick(fit));
const at = () => scene.value.lines.findIndex((entry) => entry.id === line.value.id);
function duplicate() {
  const copy = duplicateLine(project.value, line.value);
  scene.value.lines.splice(at() + 1, 0, copy);
  selectLine(copy);
}
const confirming = ref(false);
function remove() {
  // Text alone is quick to restore. Recordings cost money, so those ask once.
  if (line.value.takes.length && !confirming.value) confirming.value = true;
  else scene.value.lines.splice(at(), 1);
}
function move(delta: number) {
  const from = at();
  if (from + delta < 0 || from + delta >= scene.value.lines.length) return;
  const [moved] = scene.value.lines.splice(from, 1);
  scene.value.lines.splice(from + delta, 0, moved!);
}
</script>

<template>
  <article
    class="vp-line"
    :class="['is-' + state, { 'is-active': lineId === line.id }]"
    :data-line="line.dialogueId"
    @focusin="lineId !== line.id && selectLine(line)"
    @click="lineId !== line.id && selectLine(line)"
  >
    <div class="vp-row">
      <button
        type="button"
        class="vp-grip"
        :aria-label="l('Reorder line ', 'រៀបលំដាប់ឃ្លា ') + (index + 1) + l(': arrow keys', '៖ គ្រាប់ចុចព្រួញ')"
        @keydown.up.prevent="move(-1)"
        @keydown.down.prevent="move(1)"
      >
        <GripVertical :size="14" aria-hidden="true" /><span class="tabular-nums">{{ index + 1 }}</span>
      </button>
      <span class="vp-avatar" aria-hidden="true">{{ member?.avatar }}</span>
      <span class="vp-speaker">
        <ModernSelect v-model="line.actorId" class="w-full" :aria-label="l('Speaker', 'អ្នកនិយាយ')">
          <option v-for="entry in project.cast" :key="entry.id" :value="entry.id">{{ entry.name }}</option>
        </ModernSelect>
      </span>
      <span v-if="line.emotion" class="vp-tag">{{ preset(line.emotion) }}</span>
      <span class="vp-state">{{ labels[state] }}</span>
      <span class="vp-row vp-tools">
        <button v-if="playable(line)" type="button" class="vp-icon" :aria-label="l('Play line', 'ចាក់ឃ្លា')" :title="l('Play line', 'ចាក់ឃ្លា')" @click="playTake(line)">
          <Play :size="16" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="vp-icon"
          :disabled="busy || !!cooldown || state === 'empty'"
          :aria-label="state === 'ready' ? l('New take', 'ថតម្ដងទៀត') : l('Generate line', 'បង្កើតសំឡេងឃ្លា')"
          :title="state === 'ready' ? l('New take', 'ថតម្ដងទៀត') : l('Generate line', 'បង្កើតសំឡេងឃ្លា')"
          @click="generate([line], { fresh: state === 'ready', listen: true })"
        >
          <component :is="state === 'ready' ? RefreshCw : Sparkles" :size="16" aria-hidden="true" />
        </button>
        <button type="button" class="vp-icon" :aria-label="l('Duplicate line', 'ចម្លងឃ្លា')" :title="l('Duplicate line', 'ចម្លងឃ្លា')" @click="duplicate"><Copy :size="16" aria-hidden="true" /></button>
        <button type="button" class="vp-icon" :class="{ 'is-danger': confirming }" :disabled="busy" :aria-label="l('Delete line', 'លុបឃ្លា')" :title="l('Delete line', 'លុបឃ្លា')" @click="remove" @blur="confirming = false">
          <Trash2 :size="16" aria-hidden="true" /><span v-if="confirming">{{ l("Delete?", "លុប?") }}</span>
        </button>
      </span>
    </div>
    <textarea
      ref="field"
      v-model="line.text"
      rows="1"
      lang="km"
      :maxlength="projectLimits.text"
      :aria-label="l('Dialogue', 'សន្ទនា') + ' ' + (index + 1)"
      :placeholder="l('Write what this character says…', 'សរសេរអ្វីដែលតួអង្គនេះនិយាយ…')"
    />
    <p v-if="line.error" role="status" class="vp-error">{{ line.error }}</p>
  </article>
</template>
