<template>
  <button v-if="!missing" type="button" class="music" :class="{ playing, waiting }" :aria-label="playing ? 'Pause music' : 'Play music'" :aria-pressed="playing" ref="button" @click="toggle">
    <span v-if="playing" class="bars" aria-hidden="true"><i /><i /><i /><i /></span>
    <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6l10-2v11.5M9 17.5a2.6 2.6 0 1 1-2.6-2.6A2.6 2.6 0 0 1 9 17.5Zm10-2a2.6 2.6 0 1 1-2.6-2.6 2.6 2.6 0 0 1 2.6 2.6Z" /></svg>
  </button>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{ src?: string; volume?: number }>(), { src: "/audio/christmas.mp3", volume: 0.5 });

const button = ref<HTMLButtonElement>();
const playing = ref(false);
/** The browser refused to start by itself; the first touch anywhere will. */
const waiting = ref(false);
const missing = ref(false);

const GESTURES = ["pointerup", "touchend", "click", "keydown"] as const;
let audio: HTMLAudioElement | undefined;
let context: AudioContext | undefined;
let gain: GainNode | undefined;
let fading = 0;
let level = 0;
let resumeWhenVisible = false;

function setLevel(value: number) {
  level = value;
  if (gain) gain.gain.value = value;
  else if (audio) audio.volume = value;
}

function fade(to: number, seconds: number, done?: () => void) {
  cancelAnimationFrame(fading);
  const from = level;
  const start = performance.now();
  const step = (now: number) => {
    const amount = Math.min(1, Math.max(0, (now - start) / (seconds * 1000)));
    setLevel(from + (to - from) * amount);
    if (amount < 1) fading = requestAnimationFrame(step);
    else done?.();
  };
  fading = requestAnimationFrame(step);
}

/** iPhones ignore `audio.volume`, so there the sound goes through a gain node, which needs a touch to open. */
function openGain() {
  if (!audio || context || !window.AudioContext) return;
  audio.volume = 0.31;
  if (Math.abs(audio.volume - 0.31) < 0.01) return setLevel(level);
  context = new AudioContext();
  gain = context.createGain();
  context.createMediaElementSource(audio).connect(gain).connect(context.destination);
  setLevel(level);
}

async function start(touched: boolean) {
  if (!audio || playing.value) return;
  if (touched) openGain();
  setLevel(level);
  try {
    void context?.resume();
    await audio.play();
    playing.value = true;
    waiting.value = false;
    stopWaiting();
    fade(props.volume, 3);
  } catch (error) {
    if ((error as DOMException)?.name === "NotAllowedError") waiting.value = true;
  }
}

function toggle() {
  if (!audio) return;
  if (!playing.value) return void start(true);
  playing.value = false;
  fade(0, 0.6, () => audio?.pause());
}

function onGesture(event: Event) {
  // The button answers for itself; starting here too would make its click stop the music again.
  if (button.value?.contains(event.target as Node)) return;
  void start(true);
}
const stopWaiting = () => GESTURES.forEach((name) => window.removeEventListener(name, onGesture));

function onVisibility() {
  if (!audio) return;
  if (document.hidden) {
    resumeWhenVisible = playing.value;
    if (playing.value) audio.pause();
  } else if (resumeWhenVisible) {
    audio.play().catch(() => { playing.value = false; });
  }
}

function restart() {
  if (!audio || !playing.value) return;
  fade(0, 0.5, () => {
    if (!audio) return;
    audio.currentTime = 0;
    fade(props.volume, 3);
  });
}
defineExpose({ restart });

onMounted(() => {
  audio = new Audio();
  audio.loop = true;
  audio.preload = "auto";
  audio.addEventListener("error", () => { missing.value = true; playing.value = false; stopWaiting(); }, { once: true });
  audio.src = props.src;
  GESTURES.forEach((name) => window.addEventListener(name, onGesture, { passive: true }));
  document.addEventListener("visibilitychange", onVisibility);
  void start(false);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(fading);
  stopWaiting();
  document.removeEventListener("visibilitychange", onVisibility);
  audio?.pause();
  audio?.removeAttribute("src");
  audio = undefined;
  void context?.close();
});
</script>

<style scoped>
.music {
  position: absolute;
  z-index: 3;
  top: calc(max(env(safe-area-inset-top), 8px) + 4px);
  right: calc(max(env(safe-area-inset-right), 8px) + 4px);
  display: grid;
  width: 44px;
  height: 44px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: rgb(6 11 34 / 34%);
  color: #ffe4b0;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.music:focus-visible { outline: 2px solid #ffe0a3; outline-offset: 2px; }
.music svg { width: 20px; height: 20px; fill: none; stroke: currentcolor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.waiting { animation: invite 2.4s ease-in-out infinite; }
.bars { display: flex; height: 16px; align-items: flex-end; gap: 2.5px; }
.bars i { width: 2.5px; height: 100%; border-radius: 2px; background: currentcolor; transform-origin: bottom; animation: dance 1.1s ease-in-out infinite alternate; }
.bars i:nth-child(2) { animation-duration: .8s; animation-delay: -.5s; }
.bars i:nth-child(3) { animation-duration: 1.3s; animation-delay: -.2s; }
.bars i:nth-child(4) { animation-duration: .95s; animation-delay: -.8s; }
@keyframes dance { from { transform: scaleY(.22); } to { transform: scaleY(1); } }
@keyframes invite { 0%, 100% { box-shadow: 0 0 0 0 rgb(255 214 140 / 42%); } 60% { box-shadow: 0 0 0 13px rgb(255 214 140 / 0%); } }
@media (prefers-reduced-motion: reduce) { .waiting, .bars i { animation: none; } .bars i:nth-child(odd) { transform: scaleY(.5); } }
</style>
