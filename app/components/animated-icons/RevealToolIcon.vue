<script setup lang="ts">
import IconTile from "~/components/icons/IconTile.vue";
import { hasChlatScene } from "~/lib/chlat/registry";

/** The tool's own icon in lists, so tools are told apart at a glance. Chlat comes out to act it when someone points at
 * the card. Icons in a `parade` also take turns by themselves; the homepage gives them only its first two sections, or the page gets restless. */
const props = withDefaults(defineProps<{ name: string; app?: boolean; size?: "sm" | "md" | "lg"; parade?: boolean }>(), { app: false, size: "md", parade: false });

const root = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const { ready } = useCharacterAnimation(root, svg, { name: () => props.name, state: () => "idle", interactive: () => true, reveal: () => true, parade: () => props.parade });
</script>

<template>
  <span ref="root" class="reveal-icon" :class="{ 'reveal-icon-on': ready }" aria-hidden="true">
    <IconTile :name="name" :app="app" :size="size" />
    <svg v-if="hasChlatScene(name)" ref="svg" viewBox="0 0 160 160" focusable="false" />
  </span>
</template>

<style scoped>
.reveal-icon { position: relative; display: inline-grid; flex: none; }
.reveal-icon > * { transition: opacity 160ms ease, scale 260ms var(--ease-out); }
/* Larger than the icon and out of the flow: the robot needs room to act, and the card must not move. */
.reveal-icon > svg { position: absolute; z-index: 1; inset: -32%; width: 164%; height: 164%; overflow: visible; opacity: 0; scale: 0.6; font-family: var(--app-font); pointer-events: none; }
.reveal-icon-on > svg { opacity: 1; scale: 1; }
.reveal-icon-on > .icon-tile { opacity: 0; scale: 0.7; }
@media (prefers-reduced-motion: reduce) { .reveal-icon > * { transition: none; } }
</style>
