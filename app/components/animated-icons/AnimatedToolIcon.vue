<script setup lang="ts">
import IconTile from "~/components/icons/IconTile.vue";
import { hasChlatScene } from "~/lib/chlat/registry";
import type { ChlatState } from "~/lib/chlat/tokens";

/** Chlat, ChlatWork's robot, acting out what a tool does. The icon tile stands in until it has loaded. */
const props = withDefaults(defineProps<{
  name: string;
  app?: boolean;
  /** A number of pixels, or nothing when CSS sets --chlat-size. */
  size?: number;
  state?: ChlatState;
  interactive?: boolean;
}>(), { app: false, size: undefined, state: "idle", interactive: true });

const root = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const { ready, play, character } = useCharacterAnimation(root, svg, {
  name: () => props.name,
  state: () => props.state,
  interactive: () => props.interactive,
  reveal: () => false,
});
defineExpose({ play, character });
</script>

<template>
  <span ref="root" class="chlat" :class="{ 'chlat-ready': ready }" :style="size ? { '--chlat-size': `${size}px` } : undefined" aria-hidden="true">
    <IconTile class="chlat-still" :name="name" :app="app" />
    <svg v-if="hasChlatScene(name)" ref="svg" class="chlat-svg" viewBox="0 0 160 160" focusable="false" />
  </span>
</template>
