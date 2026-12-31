<script lang="ts">
// Several editors can each hold a player. Only one of them may be heard at a time.
let audible: HTMLAudioElement | undefined;
</script>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { Pause, Play } from "lucide-vue-next";
import { useVoiceSettings } from "~/composables/useVoiceSettings";
import { clock, waveformPeaks } from "~/lib/voice-waveform";

const props = defineProps<{
  src: string;
  /** The same audio as 24 kHz mono 16-bit PCM, when the caller has it. It draws the waveform. */
  pcm?: Blob;
  label?: string;
  autoplay?: boolean;
}>();
const emit = defineEmits<{ time: [seconds: number] }>();
const { l } = useVoiceSettings();
const BARS = 96;
const audio = ref<HTMLAudioElement>();
const playing = ref(false);
const time = ref(0);
const duration = ref(0);
const peaks = ref<number[]>([]);

watch(
  () => props.pcm,
  async (pcm) => {
    peaks.value = [];
    if (!pcm) return;
    const bytes = await pcm.arrayBuffer();
    // A newer recording may have arrived while this one was being read.
    if (pcm === props.pcm)
      peaks.value = waveformPeaks(new Int16Array(bytes, 0, bytes.byteLength >> 1), BARS);
  },
  { immediate: true },
);
watch(
  () => props.src,
  () => {
    playing.value = false;
    time.value = duration.value = 0;
  },
);
watch(time, (seconds) => emit("time", seconds));
function started() {
  if (audible !== audio.value) audible?.pause();
  audible = audio.value;
  playing.value = true;
}
onBeforeUnmount(() => {
  if (audible === audio.value) audible = undefined;
});
const played = computed(() =>
  duration.value ? (time.value / duration.value) * BARS : 0,
);

function toggle() {
  if (playing.value) audio.value?.pause();
  else void audio.value?.play().catch(() => {});
}
function seek(seconds: number) {
  if (!audio.value || !duration.value) return;
  audio.value.currentTime = Math.min(duration.value, Math.max(0, seconds));
}
defineExpose({ seek, toggle, playing });
function scrub(event: PointerEvent) {
  // Only while the button is held, so moving the mouse across the bar does nothing.
  if (!event.buttons && event.type !== "pointerdown") return;
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  seek(((event.clientX - box.left) / box.width) * duration.value);
}
</script>

<template>
  <div class="voice-player">
    <audio
      v-if="src"
      ref="audio"
      :src="src"
      :autoplay="autoplay"
      @loadedmetadata="duration = audio!.duration"
      @timeupdate="time = audio!.currentTime"
      @play="started"
      @pause="playing = false"
      @ended="playing = false"
    />
    <button
      type="button"
      class="voice-player-toggle"
      :disabled="!src"
      :aria-label="playing ? l('Pause', 'ផ្អាក') : l('Play', 'ចាក់')"
      @click="toggle"
    >
      <component :is="playing ? Pause : Play" :size="18" aria-hidden="true" />
    </button>
    <div class="min-w-0 flex-1">
      <div
        class="voice-player-wave"
        role="slider"
        :tabindex="src ? 0 : -1"
        :aria-label="l('Playback position', 'ទីតាំងចាក់')"
        aria-valuemin="0"
        :aria-valuemax="Math.round(duration)"
        :aria-valuenow="Math.round(time)"
        :aria-valuetext="clock(time) + ' / ' + clock(duration)"
        :aria-disabled="!src"
        @pointerdown="scrub"
        @pointermove="scrub"
        @keydown.left.prevent="seek(time - 5)"
        @keydown.right.prevent="seek(time + 5)"
      >
        <svg :viewBox="`0 0 ${BARS * 3} 32`" preserveAspectRatio="none" aria-hidden="true">
          <rect
            v-for="bar in BARS"
            :key="bar"
            :class="{ 'is-played': bar <= played }"
            :x="(bar - 1) * 3"
            :y="16 - Math.max(1, (peaks[bar - 1] ?? 0) * 15)"
            width="2"
            :height="Math.max(2, (peaks[bar - 1] ?? 0) * 30)"
            rx="1"
          />
        </svg>
      </div>
      <p class="voice-player-meta">
        <span class="tabular-nums">{{ clock(time) }} / {{ clock(duration) }}</span>
        <span v-if="label" class="truncate">{{ label }}</span>
      </p>
    </div>
    <div class="voice-player-actions">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.voice-player {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}
.voice-player-toggle {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 999px;
  background: var(--app-color-accent-soft);
  color: var(--app-color-accent);
}
.voice-player-toggle:disabled {
  opacity: 0.5;
}
.voice-player-wave {
  height: 2rem;
  border-radius: 0.5rem;
  cursor: pointer;
  touch-action: none;
}
.voice-player-wave[aria-disabled="true"] {
  cursor: default;
  opacity: 0.5;
}
.voice-player-wave svg {
  display: block;
  width: 100%;
  height: 100%;
}
.voice-player-wave rect {
  fill: var(--app-color-border-strong);
}
.voice-player-wave rect.is-played {
  fill: var(--app-color-accent);
}
.voice-player-meta {
  display: flex;
  gap: 0.75rem;
  color: var(--app-color-muted-text);
  font-size: 0.75rem;
}
.voice-player-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
/* On a phone the waveform takes its own row above the actions. */
@media (max-width: 639px) {
  .voice-player-actions {
    flex: 1 1 100%;
  }
}
</style>
