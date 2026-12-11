<script setup lang="ts">
import { storyTextChunks } from "~/lib/our-story-motion";

const props = withDefaults(
  defineProps<{
    text: string;
    tag?: string;
    /** words: soft blur-in · ink: handwritten-style word pops for short personal lines · calm: one slow fade */
    mode?: "words" | "ink" | "calm";
    delay?: number;
    /**
     * Leave undefined to replay whenever the surrounding chapter becomes active.
     * Pass a boolean to control playback directly, such as inside a closed envelope.
     */
    play?: boolean;
  }>(),
  { tag: "p", mode: "words", delay: 0, play: undefined },
);

const chunks = computed(() => storyTextChunks(props.text));
// Long messages finish within about a second, so nobody waits to read them.
const step = computed(() => {
  const budget = props.mode === "ink" ? 1500 : 1000;
  const preferred = props.mode === "ink" ? 85 : 42;
  return Math.min(preferred, budget / Math.max(1, chunks.value.length));
});
</script>

<template>
  <component
    :is="tag"
    class="story-text"
    :class="[
      `story-text--${mode}`,
      {
        'story-text--manual': play !== undefined,
        'story-text--play': play === true,
      },
    ]"
    :style="{ '--text-delay': `${delay}ms`, '--text-step': `${step}ms` }"
  >
    <span
      v-for="(chunk, index) in chunks"
      :key="index"
      class="story-word"
      :class="chunk.tone && `story-word--${chunk.tone}`"
      :style="{ '--w': index }"
      >{{ chunk.text }}</span
    >
  </component>
</template>
