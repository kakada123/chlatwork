<script setup lang="ts">
/** Chlat beside the chosen date, dressed for its holiday. Give it `:key="scene"`: a new costume is a new entrance. */
const props = defineProps<{ scene: string }>();

const root = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const { ready, play } = useCharacterAnimation(root, svg, { name: () => props.scene, state: () => "idle", interactive: () => true, reveal: () => false });
watch(ready, (isReady) => {
  if (isReady && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) void play("hover");
});
</script>

<template>
  <span ref="root" class="calendar-robot" :class="{ 'is-ready': ready }" aria-hidden="true">
    <svg ref="svg" viewBox="0 0 160 160" focusable="false" />
  </span>
</template>

<style scoped>
.calendar-robot { display: block; flex: none; width: var(--calendar-robot, 104px); height: var(--calendar-robot, 104px); opacity: 0; scale: 0.86; transition: opacity 200ms ease, scale 320ms var(--ease-out); }
.calendar-robot.is-ready { opacity: 1; scale: 1; }
.calendar-robot svg { width: 100%; height: 100%; overflow: visible; }
@media (prefers-reduced-motion: reduce) { .calendar-robot { transition: none; } }
</style>
