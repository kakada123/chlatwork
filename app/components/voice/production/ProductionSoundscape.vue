<script setup lang="ts">
import { X } from "lucide-vue-next";
import ModernSelect from "~/components/ModernSelect.vue";
import { useProduction } from "~/composables/useProduction";
import { allScenes, hash } from "~/lib/voice-production/project";
import { cueState, pendingCues, scenesToPlan, type SoundCue } from "~/lib/voice-production/soundscape";
import type { AudioEstimate } from "../../../../api/src/audio-studio/audio-contract";

const { l, project, scene, sound } = useProduction();
const { studio, analyse, accept, removeCue, generate, planning, working, error } = sound;
const dialog = ref<HTMLDialogElement>();
const scope = ref<"scene" | "all">("all");
const scenes = computed(() => (scope.value === "scene" ? [scene.value] : allScenes(project.value)));
const changed = computed(() => scenesToPlan(scenes.value, project.value.sound.mode, hash));
const rows = computed(() => scenes.value.flatMap((entry) => entry.cues.map((cue) => ({ cue, scene: entry }))));
const proposals = computed(() => rows.value.filter(({ cue }) => cue.proposed).map(({ cue }) => cue));
const picked = ref(new Set<string>());
// A new suggestion starts ticked: reviewing means removing what is not wanted.
watch(proposals, (next, before = []) => {
  const known = new Set(before.map((cue) => cue.id));
  picked.value = new Set([...next.filter((cue) => !known.has(cue.id) || picked.value.has(cue.id)).map((cue) => cue.id)]);
}, { immediate: true });
function toggle(cue: SoundCue) {
  const next = new Set(picked.value);
  if (!next.delete(cue.id)) next.add(cue.id);
  picked.value = next;
}
const selected = computed(() => proposals.value.filter((cue) => picked.value.has(cue.id)));
const missing = computed(() => pendingCues(rows.value.map(({ cue }) => cue)));

// What pressing each button would cost. Estimating asks only our own API, never a provider.
const estimate = shallowRef<AudioEstimate>();
const wanted = computed(() => [...missing.value, ...selected.value]);
watch(
  () => wanted.value.map((cue) => cue.id + cue.prompt + cue.seconds).join("|"),
  async (key) => {
    estimate.value = undefined;
    const cues = wanted.value;
    if (!cues.length || !studio.loaded.value) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (key !== wanted.value.map((cue) => cue.id + cue.prompt + cue.seconds).join("|")) return;
    // Proposals are priced as if accepted.
    estimate.value = await sound.estimate(cues.map((cue) => ({ ...cue, proposed: false }))).catch(() => undefined);
  },
  { immediate: true },
);
const stateName = (cue: SoundCue) =>
  ({
    proposed: l("Suggested", "បានស្នើ"), empty: l("No description", "គ្មានការពណ៌នា"), missing: l("Not generated", "មិនទាន់បង្កើត"),
    pending: l("Generating…", "កំពុងបង្កើត…"), outdated: l("Changed", "បានកែ"), ready: l("Ready", "រួចរាល់"), failed: l("Failed", "បរាជ័យ"),
  })[cueState(cue)];
const kindName = (kind: SoundCue["kind"]) => ({ sfx: l("Effect", "អេហ្វិច"), ambience: l("Ambience", "បរិយាកាស"), music: l("Music", "តន្ត្រី") })[kind];
const able = computed(() => !working.value && studio.kinds.value.size > 0);
function generateSelected() {
  const cues = selected.value;
  accept(cues);
  void generate(cues);
}
function generateAll() {
  accept(proposals.value);
  void generate(rows.value.map(({ cue }) => cue));
}
function reject() {
  for (const cue of selected.value) removeCue(cue);
}
defineExpose({ show: () => dialog.value?.showModal() });
</script>

<template>
  <dialog ref="dialog" class="vp-dialog" :aria-label="l('Story to Soundscape', 'រឿងទៅជាសំឡេងផ្សំ')" @click.self="dialog?.close()">
    <header class="vp-row">
      <h2 class="flex-1">{{ l("Story to Soundscape", "រឿងទៅជាសំឡេងផ្សំ") }}</h2>
      <button type="button" class="vp-icon" :aria-label="l('Close', 'បិទ')" @click="dialog?.close()"><X :size="18" aria-hidden="true" /></button>
    </header>
    <div class="vp-dialog-body vp-form">
      <div class="vp-row vp-wrap">
        <div class="vp-speaker">
          <ModernSelect v-model="scope" :aria-label="l('Scope', 'វិសាលភាព')">
            <option value="all">{{ l("Whole project", "គម្រោងទាំងមូល") }}</option>
            <option value="scene">{{ l("This scene", "ឈុតនេះ") }}</option>
          </ModernSelect>
        </div>
        <button type="button" class="vp-btn is-primary" :disabled="planning || !changed.length || !studio.options.value?.planning" @click="analyse(scenes)">
          {{ planning ? l("Reading the story…", "កំពុងអានរឿង…") : l("Suggest sounds", "ស្នើសំឡេងផ្សំ") }}
        </button>
        <span class="vp-muted">
          {{ changed.length
            ? l(`1 analysis request for ${changed.length} new or changed scenes.`, `សំណើវិភាគ ១ សម្រាប់ ${changed.length} ឈុតថ្មី ឬបានកែ។`)
            : l("Every scene here is already analysed. Nothing to request.", "ឈុតទាំងអស់ត្រូវបានវិភាគរួចហើយ។ មិនចាំបាច់ស្នើទេ។") }}
        </span>
      </div>
      <p v-if="studio.loaded.value && !studio.options.value?.planning" class="vp-muted">{{ l("Story analysis is not set up on this site. Add sounds by hand instead.", "ការវិភាគរឿងមិនទាន់បានដំឡើងទេ។ សូមបន្ថែមសំឡេងផ្សំដោយដៃ។") }}</p>
      <p class="vp-muted">{{ l("Suggestions cost nothing until you generate them. Untick what you do not want, and edit any description first.", "សំណើមិនគិតថ្លៃទេ រហូតដល់អ្នកបង្កើត។ ដកធីកអ្វីដែលមិនចង់បាន ហើយកែការពណ៌នាជាមុន។") }}</p>

      <ul class="vp-plan">
        <li v-for="{ cue, scene: home } in rows" :key="cue.id" :class="'is-' + cueState(cue)">
          <input v-if="cue.proposed" type="checkbox" :checked="picked.has(cue.id)" :aria-label="l('Include', 'រួមបញ្ចូល')" @change="toggle(cue)" />
          <span v-else class="vp-plan-kept" aria-hidden="true">✓</span>
          <div class="vp-asset-main">
            <input v-model="cue.prompt" class="vp-quiet" maxlength="400" :aria-label="l('Sound description', 'ពណ៌នាសំឡេង')" />
            <small>{{ home.title }} · {{ kindName(cue.kind) }} · {{ cue.label }} · {{ cue.seconds }}s · {{ stateName(cue) }}</small>
          </div>
        </li>
      </ul>
      <p v-if="!rows.length" class="vp-muted">{{ l("No sounds planned yet.", "មិនទាន់មានផែនការសំឡេងផ្សំទេ។") }}</p>

      <p v-if="estimate" role="status" class="vp-estimate">
        {{ l("Requests: ", "សំណើ៖ ") }}<b>{{ estimate.requests }}</b> · {{ l("Cost: about $", "តម្លៃ៖ ប្រហែល $") }}<b>{{ estimate.costUsd.toFixed(3) }}</b> ·
        {{ l("Reused from library: ", "ប្រើឡើងវិញពីបណ្ណាល័យ៖ ") }}<b>{{ estimate.cached }}</b> · {{ l("Saved: $", "សន្សំបាន៖ $") }}<b>{{ estimate.savedUsd.toFixed(3) }}</b>
      </p>
      <p v-if="error" role="alert" class="vp-error">{{ error }}</p>
      <footer class="vp-row vp-wrap">
        <button type="button" class="vp-btn" :disabled="!able || !missing.length" @click="generate(missing)">{{ l("Generate missing", "បង្កើតអ្វីដែលខ្វះ") }} · {{ missing.length }}</button>
        <button type="button" class="vp-btn" :disabled="!able || !selected.length" @click="generateSelected">{{ l("Generate selected", "បង្កើតដែលបានជ្រើស") }} · {{ selected.length }}</button>
        <button type="button" class="vp-btn is-primary" :disabled="!able || !(missing.length + proposals.length)" @click="generateAll">{{ l("Generate all", "បង្កើតទាំងអស់") }}</button>
        <button type="button" class="vp-btn is-danger" :disabled="!selected.length" @click="reject">{{ l("Reject selected", "បដិសេធដែលបានជ្រើស") }}</button>
      </footer>
    </div>
  </dialog>
</template>
