<template>
  <div class="experience" :class="{ ready, plain }">
    <canvas ref="canvas" role="img" aria-label="A couple in a snowy village on Christmas night" />
    <div class="shade" aria-hidden="true" />
    <ChristmasRomanticMessage :progress="progress" />
    <ChristmasMusicController ref="music" />
    <ChristmasReplayController :ready="ended" @replay="replay" />
  </div>
</template>

<script setup lang="ts">
import { MESSAGES, STORY_END, createClock, messageProgress } from "~/lib/christmas/cinematic-timeline";
import { createStage } from "~/lib/christmas/stage";

const canvas = ref<HTMLCanvasElement>();
const music = ref<{ restart: () => void }>();
const progress = ref<number[]>(MESSAGES.map(() => 0));
const ended = ref(false);
const ready = ref(false);
/** No canvas to draw on: a still picture takes its place and the words still tell the story. */
const plain = ref(false);

let stage: ReturnType<typeof createStage>;
let gone = false;
let plainFrame = 0;
let restartPlain: (() => void) | undefined;

function onTime(time: number) {
  const next = messageProgress(time);
  if (next.some((value, index) => value !== progress.value[index])) progress.value = next;
  if (ended.value !== time >= STORY_END) ended.value = time >= STORY_END;
}

function playPlain() {
  plain.value = true;
  const clock = createClock();
  restartPlain = () => clock.seek(0);
  const step = (now: number) => {
    clock.tick(now);
    onTime(clock.time);
    plainFrame = requestAnimationFrame(step);
  };
  plainFrame = requestAnimationFrame(step);
}

function replay() {
  if (stage) stage.seek(0);
  else restartPlain?.();
  music.value?.restart();
}

const onVisibility = () => (document.hidden ? stage?.pause() : ready.value && stage?.play());

onMounted(async () => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Words must arrive in their own letters, but a slow font may not hold the film back for long.
  const fonts = Promise.race([
    Promise.all([document.fonts.load('40px "Great Vibes"', "Our"), document.fonts.load('500 40px "Cormorant Garamond"', "27"), document.fonts.load('500 20px "Google Sans"', "ថ្ងៃ")]),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]).catch(() => undefined);
  try {
    stage = canvas.value && createStage(canvas.value, { calm, onTime });
    if (stage) await stage.prepare();
  } catch (error) {
    console.warn("The Christmas scene could not be painted.", error);
    stage?.dispose();
    stage = undefined;
  }
  await fonts;
  if (gone) return;
  if (!stage) playPlain();
  ready.value = true;
  document.addEventListener("visibilitychange", onVisibility);
  if (!document.hidden) stage?.play();
  if (import.meta.dev) Object.assign(window, { christmasStage: stage });
});

onBeforeUnmount(() => {
  gone = true;
  cancelAnimationFrame(plainFrame);
  document.removeEventListener("visibilitychange", onVisibility);
  stage?.dispose();
});
</script>

<style scoped>
.experience { position: absolute; inset: 0; overflow: hidden; isolation: isolate; }
canvas { position: absolute; z-index: -2; inset: 0; display: block; width: 100%; height: 100%; opacity: 0; transition: opacity 2.2s ease; }
.ready canvas { opacity: 1; }
.plain { background: #0a1230 url("/images/love/merry-christmas-share.jpg") center / cover; }
.plain canvas { display: none; }
.shade { position: absolute; z-index: -1; inset: 0; background: radial-gradient(130% 95% at 50% 56%, transparent 52%, rgb(3 5 20 / 58%)); pointer-events: none; }
</style>
