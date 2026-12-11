<script setup lang="ts">
import { ArrowLeft, ArrowRight, Heart } from "lucide-vue-next";
import type { StoryContent } from "~/lib/our-story";

const props = defineProps<{
  memories: StoryContent["memories"];
  pointer: { x: number; y: number };
}>();

const selected = ref(0);
const caption = ref(false);
const offset = ref(0);
let drag: { id: number; start: number } | undefined;
let dragged = false;

function show(index: number) {
  selected.value = (index + props.memories.length) % props.memories.length;
  caption.value = false;
}

function start(event: PointerEvent, index: number) {
  if (!event.isPrimary || event.button !== 0) return;
  dragged = false;
  if (index === selected.value)
    drag = { id: event.pointerId, start: event.clientX };
}

function move(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return;
  const distance = event.clientX - drag.start;
  if (Math.abs(distance) < 8 && !dragged) return;
  dragged = true;
  const card = event.currentTarget as HTMLElement;
  if (!card.hasPointerCapture(event.pointerId))
    card.setPointerCapture(event.pointerId);
  offset.value = Math.max(-110, Math.min(110, distance));
}

function finish(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return;
  if (event.type === "pointerup" && Math.abs(offset.value) > 35) {
    show(selected.value + (offset.value < 0 ? 1 : -1));
  }
  drag = undefined;
  offset.value = 0;
}

function selectOrReveal(index: number, event: MouseEvent) {
  if (dragged && event.detail > 0) {
    dragged = false;
    return;
  }
  if (index === selected.value) caption.value = !caption.value;
  else show(index);
}

function cardRank(index: number) {
  const delta =
    (index - selected.value + props.memories.length) % props.memories.length;
  return delta === 0
    ? "front"
    : delta === 1
      ? "right"
      : delta === props.memories.length - 1
        ? "left"
        : "back";
}
</script>

<template>
  <div
    class="story-gallery"
    :style="{
      '--pointer-x': pointer.x,
      '--pointer-y': pointer.y,
      '--drag-x': offset + 'px',
    }"
  >
    <div class="story-photo-stack">
      <button
        v-for="(memory, index) in memories"
        :key="memory.id"
        class="story-photo"
        :data-rank="cardRank(index)"
        type="button"
        :tabindex="index === selected ? 0 : -1"
        :aria-expanded="index === selected ? caption : undefined"
        :aria-label="
          index === selected
            ? `${caption ? 'បិទ' : 'បើក'} សារសម្រាប់ ${memory.title}`
            : `បង្ហាញអនុស្សាវរីយ៍ ${memory.title}`
        "
        @pointerdown="start($event, index)"
        @pointermove="move"
        @pointerup="finish"
        @pointercancel="finish"
        @lostpointercapture="finish"
        @click="selectOrReveal(index, $event)"
      >
        <img
          v-if="memory.src"
          :src="memory.src"
          :alt="memory.title"
          :style="{ objectPosition: memory.position }"
          loading="lazy"
          decoding="async"
          draggable="false"
        />
        <span v-else class="story-photo-placeholder" aria-hidden="true">♡</span>
        <span class="story-photo-label"
          >{{ memory.title }} <Heart :size="13" aria-hidden="true"
        /></span>
      </button>
    </div>
    <div class="story-gallery-controls">
      <button
        type="button"
        aria-label="រូបមុន"
        class="story-icon-button"
        @click="show(selected - 1)"
      >
        <ArrowLeft :size="17" />
      </button>
      <span aria-live="polite">{{ selected + 1 }} / {{ memories.length }}</span>
      <button
        type="button"
        aria-label="រូបបន្ទាប់"
        class="story-icon-button"
        @click="show(selected + 1)"
      >
        <ArrowRight :size="17" />
      </button>
    </div>
    <p v-if="caption" class="story-caption" role="status">
      {{ memories[selected]?.caption }}
    </p>
    <p v-else class="story-caption">ចុចលើកាតដើម្បីអានអនុស្សាវរីយ៍។</p>
  </div>
</template>
