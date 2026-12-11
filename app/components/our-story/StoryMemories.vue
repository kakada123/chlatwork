<script setup lang="ts">
import { ArrowLeft, ArrowRight, Heart } from "lucide-vue-next";
import StorySticker from "./StorySticker.vue";
import StoryText from "./StoryText.vue";
import { vStoryMagnetic, useStoryMotion } from "~/composables/useStoryMotion";
import type { StoryContent } from "~/lib/our-story";

const props = defineProps<{
  memories: StoryContent["memories"];
  pointer: { x: number; y: number };
  active: boolean;
}>();

const { burstAt } = useStoryMotion();
const stack = useTemplateRef<HTMLElement>("stack");
const selected = ref(0);
const caption = ref(false);
const offset = ref(0);
const peeking = ref(false);
let drag: { id: number; start: number } | undefined;
let dragged = false;

function show(index: number) {
  selected.value = (index + props.memories.length) % props.memories.length;
  caption.value = false;
  burstAt(stack.value?.querySelector('[data-rank="front"]'), "sparkles", 6);
}

function toggleCaption() {
  caption.value = !caption.value;
  if (caption.value)
    burstAt(stack.value?.querySelector('[data-rank="front"]'), "hearts", 7);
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
  if (index === selected.value) toggleCaption();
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
    <div
      ref="stack"
      class="story-photo-stack"
      @pointerenter="peeking = $event.pointerType === 'mouse'"
      @pointerleave="peeking = false"
      @keydown.left.prevent="show(selected - 1)"
      @keydown.right.prevent="show(selected + 1)"
    >
      <StorySticker
        class="story-gallery-bunny"
        kind="bunny"
        :mood="peeking ? 'shy' : caption ? 'happy' : 'curious'"
        :active="active"
        label="ទន្សាយតូច"
      />
      <button
        v-for="(memory, index) in memories"
        :key="memory.id"
        class="story-photo"
        :data-rank="cardRank(index)"
        :style="{ '--card': index }"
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
        <span class="story-photo-tape" aria-hidden="true"></span>
        <span class="story-photo-label"
          >{{ memory.title }} <Heart :size="13" aria-hidden="true"
        /></span>
      </button>
      <span class="story-photo-pocket" aria-hidden="true"><i>♥</i></span>
    </div>
    <div class="story-gallery-controls">
      <button
        v-story-magnetic
        type="button"
        aria-label="រូបមុន"
        class="story-icon-button"
        @click="show(selected - 1)"
      >
        <ArrowLeft :size="17" />
      </button>
      <span aria-live="polite">{{ selected + 1 }} / {{ memories.length }}</span>
      <button
        v-story-magnetic
        type="button"
        aria-label="រូបបន្ទាប់"
        class="story-icon-button"
        @click="show(selected + 1)"
      >
        <ArrowRight :size="17" />
      </button>
    </div>
    <p v-if="caption" class="story-caption" role="status">
      <StoryText
        :key="selected"
        tag="span"
        mode="ink"
        :text="memories[selected]?.caption ?? ''"
        :play="true"
      />
    </p>
    <p v-else class="story-caption story-caption--hint">
      ចុចលើកាតដើម្បីអានអនុស្សាវរីយ៍។
    </p>
  </div>
</template>
