<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import IconTile from "~/components/icons/IconTile.vue";
import { createCharacter, type Character } from "~/lib/chlat/character";
import { loadChlatScene } from "~/lib/chlat/registry";

/** Chlat runs in, waves, then keeps an eye on the pointer. */
const props = defineProps<{ entrance: boolean }>();
const FLOATERS = ["qr", "merge-pdf", "image-compress", "calculator", "text-to-voice"] as const;

const { t } = useAppI18n();
const root = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const ready = ref(false);
let character: Character | null = null;
let started = false;
let visible = false;
let gone = false;

async function start() {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [arrive, welcome] = await Promise.all([loadChlatScene("arrive"), loadChlatScene("welcome")]);
  if (!arrive || !welcome || gone || !svg.value) return;
  if (props.entrance && !still) {
    character = createCharacter(svg.value, arrive);
    const run = await character.scrubber();
    if (gone) return;
    run.at(0);
    ready.value = true;
    await run.run();
    if (gone || !svg.value) return;
    character.destroy();
  }
  // Same clothes and pose as the end of the run, so the change cannot be seen.
  character = createCharacter(svg.value, welcome);
  ready.value = true;
  if (!still && visible) await character.wake();
}

useAnimationVisibility(root, (now) => {
  visible = now;
  if (!now) character?.sleep();
  else if (!started) { started = true; void start().catch(() => { started = false; }); }
  else if (ready.value && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) void character?.wake();
});
usePointerTracker(root, (x, y) => {
  character?.gaze(x * 7, y * 5);
  root.value?.style.setProperty("--px", x.toFixed(3));
  root.value?.style.setProperty("--py", y.toFixed(3));
});
onBeforeUnmount(() => { gone = true; character?.destroy(); });

function greet() { if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) void character?.play("hover"); }
/** A glance and a happy squeeze, for example when the search field is reached. */
function notice() { if (ready.value && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) { character?.gaze(-6, 2); void character?.play("click"); } }
defineExpose({ notice });
</script>

<template>
  <div ref="root" class="hero-stage" :class="{ 'hero-stage-enter': entrance }">
    <span class="hero-glow" aria-hidden="true" />
    <span v-for="(name, index) in FLOATERS" :key="name" class="hero-floater" :class="`hero-floater-${index}`" aria-hidden="true">
      <IconTile :name="name" size="md" />
    </span>
    <button type="button" class="hero-mascot" :aria-label="t('shared.home.say_hi')" @click="greet">
      <span class="chlat" :class="{ 'chlat-ready': ready }" aria-hidden="true">
        <svg ref="svg" class="chlat-svg" viewBox="0 0 160 160" focusable="false" />
      </span>
    </button>
  </div>
</template>

<style scoped>
.hero-stage { --chlat-size: 9.5rem; position: relative; display: grid; height: 10rem; place-items: center; }
.hero-mascot { position: relative; border-radius: 2rem; -webkit-tap-highlight-color: transparent; }
.hero-mascot:focus-visible { outline: 2px solid var(--app-color-focus-border); outline-offset: 2px; }
.hero-glow { position: absolute; width: min(24rem, 100%); aspect-ratio: 1; border-radius: 50%; background: radial-gradient(closest-side, var(--app-color-ambient), transparent); }
.hero-floater { position: absolute; left: var(--x); top: var(--y); scale: var(--s, 0.8); translate: calc(var(--px, 0) * var(--depth) * 1px) calc(var(--py, 0) * var(--depth) * 1px); transition: translate 500ms var(--ease-out); }
.hero-floater > * { animation: hero-float 5.5s ease-in-out var(--wait, 0s) infinite alternate; }
.hero-floater .icon-tile { filter: saturate(0.85); }
.hero-floater-0 { --x: 8%; --y: 8%; --depth: -14; }
.hero-floater-1 { --x: 80%; --y: 4%; --depth: 18; --wait: -1.3s; }
.hero-floater-2 { --x: 3%; --y: 62%; --depth: 22; --wait: -2.6s; }
.hero-floater-3 { --x: 84%; --y: 60%; --depth: -18; --wait: -3.4s; }
.hero-floater-4 { --x: 62%; --y: -1%; --depth: 10; --wait: -4.2s; display: none; }
.hero-stage-enter .hero-floater { animation: hero-pop 520ms var(--ease-out) both; }
.hero-stage-enter .hero-floater-0 { animation-delay: 620ms; }
.hero-stage-enter .hero-floater-1 { animation-delay: 690ms; }
.hero-stage-enter .hero-floater-2 { animation-delay: 760ms; }
.hero-stage-enter .hero-floater-3 { animation-delay: 830ms; }
.hero-stage-enter .hero-floater-4 { animation-delay: 900ms; }
@keyframes hero-float { from { transform: translateY(-5px) rotate(-4deg); } to { transform: translateY(6px) rotate(4deg); } }
@keyframes hero-pop { from { opacity: 0; scale: 0.3; } }
@media (min-width: 1024px) {
  .hero-stage { --chlat-size: 19rem; height: 19rem; }
  .hero-floater { --s: 0.9; }
  .hero-floater-4 { display: block; }
}
@media (prefers-reduced-motion: reduce) { .hero-floater, .hero-floater > * { animation: none !important; transition: none; } }
</style>
