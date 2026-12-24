<script setup lang="ts">
import { createCharacter, type Character } from "~/lib/chlat/character";
import { loadChlatScene } from "~/lib/chlat/registry";

/** Chlat acting out a story whose time is the scroll position, so scrolling up plays it backwards. */
const props = defineProps<{ name: string; progress: number }>();
const FOLLOW = 0.16;

const root = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const ready = ref(false);
let character: Character | null = null;
let story: Awaited<ReturnType<Character["scrubber"]>> | null = null;
let loading = false;
let gone = false;
let visible = false;
let frame = 0;
let shown = 0;
let last = 0;
let still = false;

// A short glide hides the steps of a mouse wheel; fingers and trackpads never notice it.
function follow(now: number) {
  frame = 0;
  const goal = still ? 0.8 : props.progress;
  const share = 1 - (1 - FOLLOW) ** Math.min(6, Math.max(0.5, (now - last) / 16.7));
  last = now;
  shown = still || Math.abs(goal - shown) < 0.002 ? goal : shown + (goal - shown) * share;
  story?.at(shown * story.told);
  if (shown !== goal && visible) frame = requestAnimationFrame(follow);
}
function request() {
  if (!story || frame) return;
  last = performance.now() - 16.7;
  frame = requestAnimationFrame(follow);
}

useAnimationVisibility(root, async (now) => {
  visible = now;
  if (!now || story || loading) { if (now) request(); return; }
  loading = true;
  try {
    const scene = await loadChlatScene(props.name);
    if (!scene || gone || !svg.value) return;
    character = createCharacter(svg.value, scene);
    still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    story = await character.scrubber();
    if (gone) return;
    shown = still ? 0.8 : props.progress;
    story.at(shown * story.told);
    ready.value = true;
  } catch {
    // Offline or blocked: the words beside the drawing still say everything.
  } finally {
    loading = false;
  }
});
watch(() => props.progress, () => { if (!still) request(); });
usePointerTracker(root, (x, y) => { if (visible) character?.gaze(x * 5, y * 4); });
onBeforeUnmount(() => { gone = true; cancelAnimationFrame(frame); character?.destroy(); });
</script>

<template>
  <span ref="root" class="chlat" :class="{ 'chlat-ready': ready }" aria-hidden="true">
    <svg ref="svg" class="chlat-svg" viewBox="0 0 160 160" focusable="false" />
  </span>
</template>
