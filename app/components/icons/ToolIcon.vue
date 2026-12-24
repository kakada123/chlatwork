<script setup lang="ts">
import { getIconGlyph } from "~/lib/icon-glyphs";

const props = defineProps<{ name: string }>();
const glyph = computed(() => getIconGlyph(props.name));
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path v-if="glyph.soft" :d="glyph.soft" fill="currentColor" opacity=".32" />
    <path v-if="glyph.softLine" :d="glyph.softLine" stroke="currentColor" opacity=".45" />
    <path v-if="glyph.solid" :d="glyph.solid" fill="currentColor" fill-rule="evenodd" />
    <path v-if="glyph.line" :d="glyph.line" stroke="currentColor" />
  </svg>
</template>
