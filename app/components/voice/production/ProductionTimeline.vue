<script setup lang="ts">
import { useProduction } from "~/composables/useProduction";
import { lineAudio, mixScenes } from "~/lib/voice-production/export";
import type { DialogueLine } from "~/lib/voice-production/project";
import { clock, waveformPeaks } from "~/lib/voice-waveform";

const props = defineProps<{ seconds: number }>();
const emit = defineEmits<{ seek: [seconds: number] }>();
const { l, project, scene, lineId, selectLine, audio, playing } = useProduction();
const PX_PER_MS = 0.045;
const BARS = 40;
const COLORS = ["#2f54d9", "#c2410c", "#15803d", "#a21caf", "#0e7490", "#b45309", "#be123c", "#4d7c0f"];
const mix = computed(() => mixScenes(project.value, [scene.value], audio));
const color = (line: DialogueLine) =>
  COLORS[Math.max(0, project.value.cast.findIndex((member) => member.id === line.actorId)) % COLORS.length];

// A recording never changes, so its shape is measured once.
const shapes = shallowReactive(new WeakMap<Blob, number[]>());
const measured = ref(0);
watch(
  () => scene.value.lines.map((line) => lineAudio(project.value, line, audio)),
  async (clips) => {
    for (const pcm of clips) {
      if (!pcm || shapes.has(pcm)) continue;
      shapes.set(pcm, waveformPeaks(new Int16Array(await pcm.arrayBuffer()), BARS));
      measured.value++;
    }
  },
  { immediate: true },
);
const clips = computed(() => {
  void measured.value;
  let end = 0;
  return scene.value.lines.map((line, i) => {
    const row = mix.value.rows.find((entry) => entry.line === line);
    const pcm = row && lineAudio(project.value, line, audio);
    const gap = row ? Math.max(0, row.startMs - end) : 0;
    if (row) end = row.endMs;
    return { line, number: i + 1, row, gap, peaks: (pcm && shapes.get(pcm)) || [] };
  });
});
// The playhead belongs to what is playing, which is a snapshot of the scene from when it started.
const progress = (line: DialogueLine) => {
  const row = playing.value.mix?.rows.find((entry) => entry.line.id === line.id);
  if (!row) return 0;
  return Math.min(1, Math.max(0, (props.seconds * 1000 - row.startMs) / (row.endMs - row.startMs)));
};
function pick(line: DialogueLine) {
  selectLine(line);
  const row = playing.value.mix?.rows.find((entry) => entry.line.id === line.id);
  if (row) emit("seek", row.startMs / 1000);
}
</script>

<template>
  <div v-if="scene.lines.length" class="vp-timeline">
    <span class="vp-muted tabular-nums">{{ clock(mix.durationMs / 1000) }}</span>
    <ol :aria-label="l('Scene timeline', 'លំដាប់ពេលនៃឈុត')">
      <li v-for="clip in clips" :key="clip.line.id" :style="{ marginLeft: Math.min(80, clip.gap * PX_PER_MS) + 'px' }">
        <button
          type="button"
          class="vp-clip"
          :class="{ 'is-active': clip.line.id === lineId, 'is-missing': !clip.row }"
          :style="{ '--clip': color(clip.line), width: (clip.row ? Math.max(30, (clip.row.endMs - clip.row.startMs) * PX_PER_MS) : 30) + 'px' }"
          :aria-label="l('Line ', 'ឃ្លា ') + clip.number + (clip.row ? ' · ' + ((clip.row.endMs - clip.row.startMs) / 1000).toFixed(1) + 's' : ' · ' + l('no current audio', 'មិនទាន់មានសំឡេង'))"
          @click="pick(clip.line)"
        >
          <span class="vp-played" :style="{ width: progress(clip.line) * 100 + '%' }" />
          <svg v-if="clip.peaks.length" :viewBox="`0 0 ${BARS} 20`" preserveAspectRatio="none" aria-hidden="true">
            <rect v-for="(peak, i) in clip.peaks" :key="i" :x="i" :y="10 - Math.max(0.5, peak * 9)" width="0.7" :height="Math.max(1, peak * 18)" />
          </svg>
          <span class="vp-clip-number">{{ clip.number }}</span>
        </button>
      </li>
    </ol>
  </div>
</template>
