<script setup lang="ts">
import { AudioLines, Check, Library, Music, Redo2, Undo2, Wand2, Wind, X } from "lucide-vue-next";
import ModernSelect from "~/components/ModernSelect.vue";
import { useProduction } from "~/composables/useProduction";
import { cueState, pendingCues, type SoundCue } from "~/lib/voice-production/soundscape";
import { audioKinds, generationModes, type AudioKind } from "../../../../api/src/audio-studio/audio-contract";

defineEmits<{ library: []; soundscape: [] }>();
const { l, project, scene, sound, inspecting } = useProduction();
const { studio, cueId, selectCue, addCue, removeCue, accept, canUndo, canRedo, undo, redo, generate, working, error } = sound;
const icons = { sfx: AudioLines, ambience: Wind, music: Music };
const kindName = (kind: AudioKind) => ({ sfx: l("Effect", "អេហ្វិច"), ambience: l("Ambience", "បរិយាកាស"), music: l("Music", "តន្ត្រី") })[kind];
const modeName = (mode: string) =>
  ({ economy: l("Economy", "សន្សំ"), balanced: l("Balanced", "មធ្យម"), quality: l("Quality", "គុណភាព") })[mode] ?? mode;
const pending = computed(() => pendingCues(scene.value.cues));
function status(cue: SoundCue) {
  const state = cueState(cue);
  if (state === "ready") return ((studio.assets.value.get(cue.assetId)?.durationMs ?? 0) / 1000).toFixed(1) + "s";
  return {
    proposed: l("Suggested", "បានស្នើ"),
    empty: l("Describe it", "សូមពណ៌នា"),
    missing: l("Not generated", "មិនទាន់បង្កើត"),
    pending: l("Generating…", "កំពុងបង្កើត…"),
    outdated: l("Changed", "បានកែ"),
    failed: l("Failed", "បរាជ័យ"),
  }[state];
}
</script>

<template>
  <section class="vp-sound" :aria-label="l('Sound', 'សំឡេងផ្សំ')">
    <div class="vp-row vp-sound-head">
      <h3 class="vp-heading">{{ l("Sound", "សំឡេងផ្សំ") }} · {{ scene.cues.length }}</h3>
      <div class="vp-sound-mode" :title="l('Economy generates the shortest clips and reuses the most. Quality generates longer, separate ones.', 'សន្សំ៖ បង្កើតខ្លី ហើយប្រើឡើងវិញច្រើនបំផុត។ គុណភាព៖ បង្កើតវែង និងដាច់ដោយឡែក។')">
        <ModernSelect v-model="project.sound.mode" :aria-label="l('Generation mode', 'របៀបបង្កើត')">
          <option v-for="mode in generationModes" :key="mode" :value="mode">{{ modeName(mode) }}</option>
        </ModernSelect>
      </div>
      <span class="flex-1" />
      <button type="button" class="vp-icon" :disabled="!canUndo" :aria-label="l('Undo', 'ត្រឡប់ក្រោយ')" :title="l('Undo', 'ត្រឡប់ក្រោយ') + ' (Ctrl+Z)'" @click="undo"><Undo2 :size="16" aria-hidden="true" /></button>
      <button type="button" class="vp-icon" :disabled="!canRedo" :aria-label="l('Redo', 'ធ្វើឡើងវិញ')" :title="l('Redo', 'ធ្វើឡើងវិញ') + ' (Ctrl+Shift+Z)'" @click="redo"><Redo2 :size="16" aria-hidden="true" /></button>
      <button v-for="kind in audioKinds" :key="kind" type="button" class="vp-btn" :aria-label="l('Add', 'បន្ថែម') + ' ' + kindName(kind)" :title="l('Add', 'បន្ថែម') + ' ' + kindName(kind)" @click="addCue(kind)">
        <component :is="icons[kind]" :size="15" aria-hidden="true" /><span class="max-sm:sr-only">{{ kindName(kind) }}</span>
      </button>
      <button type="button" class="vp-btn" @click="$emit('library')"><Library :size="15" aria-hidden="true" /><span class="max-sm:sr-only">{{ l("Library", "បណ្ណាល័យ") }}</span></button>
      <button type="button" class="vp-btn" @click="$emit('soundscape')"><Wand2 :size="15" aria-hidden="true" />{{ l("Story to Soundscape", "រឿងទៅជាសំឡេងផ្សំ") }}</button>
    </div>
    <ul v-if="scene.cues.length" class="vp-wrap">
      <li v-for="cue in scene.cues" :key="cue.id" class="vp-cue" :class="['is-' + cueState(cue), { 'is-active': inspecting === 'cue' && cueId === cue.id }]">
        <button type="button" class="vp-cue-pick" @click="selectCue(cue)">
          <component :is="icons[cue.kind]" :size="14" aria-hidden="true" />
          <span class="truncate">{{ cue.label || cue.prompt || kindName(cue.kind) }}</span>
          <small>{{ status(cue) }}</small>
        </button>
        <template v-if="cue.proposed">
          <button type="button" class="vp-icon" :aria-label="l('Accept', 'យល់ព្រម')" :title="l('Accept', 'យល់ព្រម')" @click="accept([cue])"><Check :size="14" aria-hidden="true" /></button>
          <button type="button" class="vp-icon" :aria-label="l('Reject', 'បដិសេធ')" :title="l('Reject', 'បដិសេធ')" @click="removeCue(cue)"><X :size="14" aria-hidden="true" /></button>
        </template>
      </li>
      <li v-if="pending.length">
        <button type="button" class="vp-btn" :disabled="!!working || !studio.kinds.value.size" @click="generate(scene.cues)">
          {{ l("Generate sounds", "បង្កើតសំឡេងផ្សំ") }} · {{ pending.length }}
        </button>
      </li>
    </ul>
    <p v-if="studio.loaded.value && !studio.kinds.value.size" class="vp-muted">
      {{ l("Sound generation is not set up on this site yet. Cues can be planned, and sounds already in your library still play.", "មុខងារបង្កើតសំឡេងផ្សំមិនទាន់បានដំឡើងទេ។ អ្នកអាចរៀបផែនការបាន ហើយសំឡេងក្នុងបណ្ណាល័យនៅតែចាក់បាន។") }}
    </p>
    <p v-if="error" role="alert" class="vp-error">{{ error }}</p>
  </section>
</template>
