<template>
  <div class="experience" :class="{ ready, plain }">
    <canvas ref="canvas" role="img" aria-label="A couple in a snowy village on Christmas night" />
    <div class="shade" aria-hidden="true" />
    <ChristmasRomanticMessage :progress="progress" />
    <Transition name="invite">
      <button v-if="ready && !begun" type="button" class="invite" lang="km" @click="begin">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2C5.6 15.9 3 12.6 3 9.1A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 2.1c0 3.5-2.6 6.8-9 11.1Z" /></svg>
        <span>ពៅមាស<br>ប៉ះទីនេះ</span>
      </button>
    </Transition>
    <ChristmasMusicController v-show="begun" ref="music" />
    <ChristmasReplayController :ready="ended" @replay="replay" />
  </div>
</template>

<script setup lang="ts">
import { MESSAGES, STORY_END, createClock, messageProgress } from "~/lib/christmas/cinematic-timeline";
import { createStage } from "~/lib/christmas/stage";

const canvas = ref<HTMLCanvasElement>();
const music = ref<{ start: () => void; restart: () => void }>();
const progress = ref<number[]>(MESSAGES.map(() => 0));
const ended = ref(false);
const ready = ref(false);
/** One touch starts the film, because phones only let sound begin from a touch. */
const begun = ref(false);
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
  const clock = createClock();
  restartPlain = () => clock.seek(0);
  const step = (now: number) => {
    clock.tick(now);
    onTime(clock.time);
    plainFrame = requestAnimationFrame(step);
  };
  plainFrame = requestAnimationFrame(step);
}

function begin() {
  begun.value = true;
  music.value?.start();
  if (stage) stage.begin();
  else playPlain();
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
  plain.value = !stage;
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
.invite {
  position: absolute;
  z-index: 4;
  inset: 0;
  display: flex;
  width: 100%;
  padding: 0 0 12dvh;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 22px;
  border: 0;
  background: none;
  color: #ffe7bd;
  cursor: pointer;
  font: 500 clamp(18px, 5vw, 24px)/1.8 "Google Sans", "Noto Sans Khmer", sans-serif;
  text-shadow: 0 0 20px rgb(255 194 104 / 60%), 0 1px 12px rgb(3 6 22 / 80%);
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.invite svg { width: 92px; height: 92px; padding: 24px; border-radius: 50%; background: rgb(8 14 42 / 40%); fill: #d62f45; stroke: #ffe0a3; stroke-width: 1; animation: call 2.4s ease-in-out infinite; }
.invite:focus-visible { outline: none; }
.invite:focus-visible svg { outline: 2px solid #ffe0a3; outline-offset: 4px; }
.invite-enter-active, .invite-leave-active { transition: opacity 1s ease; }
.invite-enter-from, .invite-leave-to { opacity: 0; }
@keyframes call { 0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgb(255 214 140 / 46%), 0 0 40px rgb(255 190 100 / 30%); } 60% { transform: scale(1.05); box-shadow: 0 0 0 24px rgb(255 214 140 / 0%), 0 0 60px rgb(255 190 100 / 45%); } }
@media (prefers-reduced-motion: reduce) { .invite svg { animation: none; } }
.shade { position: absolute; z-index: -1; inset: 0; background: radial-gradient(130% 95% at 50% 56%, transparent 52%, rgb(3 5 20 / 58%)); pointer-events: none; }
</style>
