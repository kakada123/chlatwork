<script setup lang="ts">
import ToolIcon from "~/components/icons/ToolIcon.vue";
import { getToolIconTone } from "~/lib/tool-icon-tones";

// The one icon tile of the site: a colored gradient with a white glyph, for apps and tools alike.
withDefaults(defineProps<{
  name: string;
  app?: boolean;
  size?: "sm" | "md" | "lg";
}>(), { app: false, size: "md" });
</script>

<template>
  <span
    class="icon-tile"
    :class="[`icon-tile-${size}`, app ? `app-tile app-tile-${name}` : getToolIconTone(name)]"
    aria-hidden="true"
  >
    <ToolIcon :name="name" />
  </span>
</template>
