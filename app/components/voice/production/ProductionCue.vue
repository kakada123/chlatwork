<script setup lang="ts">
import { Play, Trash2 } from "lucide-vue-next";
import ModernSelect from "~/components/ModernSelect.vue";
import { useProduction } from "~/composables/useProduction";
import { cueState, isBed, soundLimits } from "~/lib/voice-production/soundscape";
import { audioLimits } from "../../../../api/src/audio-studio/audio-contract";

defineEmits<{ library: [] }>();
const { l, scene, sound, listen } = useProduction();
const { studio, cue, record, removeCue, generate, cancel, working } = sound;
const state = computed(() => (cue.value ? cueState(cue.value) : "empty"));
const asset = computed(() => studio.assets.value.get(cue.value?.assetId ?? ""));
const range = computed(() => {
  const kind = cue.value?.kind;
  const ranges = (studio.options.value?.providers ?? []).flatMap((p) => (p.configured && kind && p.seconds[kind] ? [p.seconds[kind]!] : []));
  return { min: Math.min(0.5, ...ranges.map((r) => r.min)), max: Math.max(30, ...ranges.map((r) => r.max)) };
});
const cost = ref("");
watch(
  () => cue.value && [cue.value.prompt, cue.value.seconds, cue.value.variation, state.value],
  async () => {
    cost.value = "";
    const target = cue.value;
    if (!target || !["missing", "outdated", "failed"].includes(state.value) || !studio.kinds.value.has(target.kind)) return;
    // Asked only after typing pauses. Estimating is free, but there is no need to ask on every key.
    await new Promise((resolve) => setTimeout(resolve, 700));
    if (cue.value !== target || cost.value) return;
    const estimate = await sound.estimate([target]).catch(() => undefined);
    if (!estimate || cue.value !== target) return;
    const ticket = estimate.tickets[0]!;
    cost.value = ticket.problem
      ? ticket.problem
      : estimate.requests
        ? l("1 request · about $", "១ សំណើ · ប្រហែល $") + estimate.costUsd.toFixed(3)
        : l("Already in your library. No request needed.", "មានក្នុងបណ្ណាល័យរួចហើយ។ មិនចាំបាច់ស្នើទេ។");
  },
  { immediate: true },
);
const number = (event: Event, min: number, max: number) => {
  const input = event.target as HTMLInputElement;
  const value = Math.min(max, Math.max(min, Number(input.value) || 0));
  input.value = String(value);
  return value;
};
</script>

<template>
  <p v-if="!cue" class="vp-muted">{{ l("Select a sound in the scene or on the timeline.", "ជ្រើសសំឡេងផ្សំមួយក្នុងឈុត ឬលើបន្ទាត់ពេល។") }}</p>
  <div v-else :key="cue.id" class="vp-form" @focusin.once="record()">
    <label><span>{{ l("Name", "ឈ្មោះ") }}</span><input v-model="cue.label" maxlength="60" /></label>
    <label>
      <span>{{ l("Sound description (English works best)", "ពណ៌នាសំឡេង (ភាសាអង់គ្លេសល្អជាង)") }}</span>
      <textarea v-model="cue.prompt" class="vp-source vp-prompt" rows="3" :maxlength="audioLimits.prompt" />
    </label>
    <div class="vp-pair">
      <label><span>{{ l("Generated length", "ប្រវែងបង្កើត") }} (s)</span><input type="number" :min="range.min" :max="range.max" step="0.5" :value="cue.seconds" @change="cue.seconds = number($event, range.min, range.max)" /></label>
      <label v-if="!isBed(cue.kind)">
        <span>{{ l("With line", "ជាមួយឃ្លា") }}</span>
        <ModernSelect v-model="cue.lineId" class="w-full">
          <option value="">{{ l("Scene start", "ដើមឈុត") }}</option>
          <option v-for="(entry, i) in scene.lines" :key="entry.id" :value="entry.id">{{ i + 1 }} · {{ entry.text.slice(0, 24) }}</option>
        </ModernSelect>
      </label>
      <label><span>{{ l("Offset", "គម្លាត") }} (ms)</span><input type="number" step="50" :value="cue.offsetMs" @change="cue.offsetMs = number($event, -soundLimits.offset, soundLimits.offset)" /></label>
    </div>
    <label>
      <span>{{ l("Volume", "កម្រិតសំឡេង") }} · {{ Math.round(cue.volume * 100) }}%</span>
      <input v-model.number="cue.volume" type="range" min="0" :max="soundLimits.volume" step="0.05" />
    </label>
    <label>
      <span>{{ l("Speed and pitch", "ល្បឿន និងកម្ពស់សំឡេង") }} · {{ cue.rate.toFixed(2) }}×</span>
      <input v-model.number="cue.rate" type="range" :min="soundLimits.rate.min" :max="soundLimits.rate.max" step="0.01" />
    </label>
    <div class="vp-pair">
      <label><span>{{ l("Fade in", "ចូលបន្តិចម្ដងៗ") }} (ms)</span><input type="number" min="0" step="100" :value="cue.fadeInMs" @change="cue.fadeInMs = number($event, 0, soundLimits.fade)" /></label>
      <label><span>{{ l("Fade out", "ចេញបន្តិចម្ដងៗ") }} (ms)</span><input type="number" min="0" step="100" :value="cue.fadeOutMs" @change="cue.fadeOutMs = number($event, 0, soundLimits.fade)" /></label>
    </div>
    <p class="vp-muted">{{ l("Volume, speed, fades and timing are applied on this device and never need a new generation.", "កម្រិតសំឡេង ល្បឿន ការចូល/ចេញ និងពេលវេលា ត្រូវបានធ្វើលើឧបករណ៍នេះ មិនចាំបាច់បង្កើតថ្មីទេ។") }}</p>
    <div class="vp-wrap">
      <button v-if="state === 'pending'" type="button" class="vp-btn" @click="cancel(cue)">{{ l("Cancel", "បោះបង់") }}</button>
      <button v-else-if="state === 'proposed'" type="button" class="vp-btn is-primary" @click="sound.accept([cue])">{{ l("Accept suggestion", "យល់ព្រមសំណើ") }}</button>
      <button v-else type="button" class="vp-btn is-primary" :disabled="!!working || !['missing', 'outdated', 'failed'].includes(state) || !studio.kinds.value.has(cue.kind)" @click="generate([cue])">{{ l("Generate", "បង្កើត") }}</button>
      <button type="button" class="vp-btn" :disabled="!asset" @click="listen(studio.url(cue.assetId), cue.label || cue.prompt)"><Play :size="15" aria-hidden="true" />{{ l("Listen", "ស្ដាប់") }}</button>
      <button type="button" class="vp-btn" @click="$emit('library')">{{ l("Choose from library", "ជ្រើសពីបណ្ណាល័យ") }}</button>
      <button v-if="state === 'ready'" type="button" class="vp-btn" :title="l('Asks the provider for a different take of the same description.', 'ស្នើសំឡេងថ្មីមួយទៀតពីការពណ៌នាដដែល។')" @click="cue.variation = (cue.variation + 1) % 100">{{ l("Another version", "កំណែផ្សេង") }}</button>
      <button type="button" class="vp-btn is-danger" @click="removeCue(cue)"><Trash2 :size="15" aria-hidden="true" />{{ l("Remove", "ដកចេញ") }}</button>
    </div>
    <p v-if="cost" role="status" class="vp-muted">{{ cost }}</p>
    <p v-if="cue.error" role="alert" class="vp-error">{{ cue.error }}</p>
    <p v-if="asset" class="vp-muted">{{ asset.provider }} · {{ asset.model }} · {{ (asset.durationMs / 1000).toFixed(1) }}s · {{ asset.license }}</p>
  </div>
</template>
