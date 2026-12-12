<script setup lang="ts">
import {
  ArrowLeft,
  ArrowRight,
  Heart,
  PencilLine,
  Play,
  Volume2,
  VolumeX,
  X,
} from "lucide-vue-next";
import StorySticker from "./StorySticker.vue";
import StoryText from "./StoryText.vue";
import { vStoryMagnetic, useStoryMotion } from "~/composables/useStoryMotion";
import { useStoryEditor } from "~/composables/useStoryEditor";
import type { StoryContent } from "~/lib/our-story";

const props = defineProps<{
  albums: StoryContent["albums"];
  memories: StoryContent["memories"];
  pointer: { x: number; y: number };
  active: boolean;
}>();
const emit = defineEmits<{ sound: [playing: boolean] }>();

const { burstAt, reduced } = useStoryMotion();
const editMemory = useStoryEditor();
const stack = useTemplateRef<HTMLElement>("stack");
const tabs = computed(() =>
  props.albums.filter(({ id }) =>
    props.memories.some((memory) => memory.album === id),
  ),
);
const album = ref(tabs.value[0]?.id ?? "");
const cards = computed(() =>
  props.memories.filter((memory) => memory.album === album.value),
);
const selected = ref(0);
const caption = ref(false);
const offset = ref(0);
const peeking = ref(false);
const sound = ref(false);
const video = ref<HTMLVideoElement | null>(null);
const front = computed(() => cards.value[selected.value]);
const collage = computed(() =>
  props.albums.find(({ id }) => id === album.value)?.message
    ? props.albums.find(({ id }) => id === album.value)
    : undefined,
);
const viewing = ref<StoryContent["memories"][number]>();
// Alternating small tilts make the collage feel like prints laid on a table.
const tilts = [-3, 2, -1.5, 3, -2.5, 1.5, -1, 2.5];
let drag: { id: number; start: number } | undefined;
let dragged = false;

function show(index: number) {
  selected.value = (index + cards.value.length) % cards.value.length;
  caption.value = false;
  sound.value = false;
  burstAt(stack.value?.querySelector('[data-rank="front"]'), "sparkles", 6);
}

function openAlbum(id: string, event: MouseEvent) {
  if (id === album.value) return;
  album.value = id;
  selected.value = 0;
  caption.value = false;
  sound.value = false;
  viewing.value = undefined;
  burstAt(event.currentTarget, "hearts", 5);
}

function setVideo(element: unknown) {
  // Switching between two video cards can mount the new player before the old one reports null.
  if (element instanceof HTMLVideoElement) video.value = element;
  else if (!video.value?.isConnected) video.value = null;
}

// The front video plays silently while its chapter is on screen; sound is always a deliberate tap.
watchEffect(() => {
  const player = video.value;
  if (!player) return;
  player.muted = !sound.value;
  if (props.active && (sound.value || !reduced.value))
    void player.play().catch(() => undefined);
  else player.pause();
});

watch(
  () => props.active,
  (active) => {
    if (active) return;
    sound.value = false;
    viewing.value = undefined;
  },
);
// A video closed mid-play never fires "pause", so hand the soundtrack back explicitly.
watch(viewing, (_, previous) => {
  if (previous?.video) emit("sound", false);
});
watch(sound, (playing) => emit("sound", playing));
onBeforeUnmount(() => {
  if (sound.value) emit("sound", false);
});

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
  const count = cards.value.length;
  const delta = (index - selected.value + count) % count;
  return delta === 0
    ? "front"
    : delta === 1
      ? "right"
      : delta === count - 1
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
      v-if="tabs.length > 1"
      class="story-albums"
      role="group"
      aria-label="អាល់ប៊ុម"
    >
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        :aria-pressed="tab.id === album"
        @click="openAlbum(tab.id, $event)"
      >
        {{ tab.title }}
      </button>
    </div>
    <template v-if="collage">
      <div :key="album" class="story-collage">
        <button
          v-for="(memory, index) in cards"
          :key="memory.id"
          class="story-collage-photo"
          type="button"
          :style="{ '--i': index, '--tilt': `${tilts[index % tilts.length]}deg` }"
          :aria-label="`${collage.title} · ${index + 1}`"
          @click="viewing = memory"
        >
          <img
            v-if="memory.src"
            :src="memory.src"
            alt=""
            :style="{ objectPosition: memory.position }"
            loading="lazy"
            decoding="async"
            draggable="false"
          />
          <span v-if="memory.video" class="story-photo-play" aria-hidden="true"
            ><Play :size="12"
          /></span>
        </button>
      </div>
      <p class="story-caption story-collage-message">
        <StoryText
          :key="`${album}-${collage.message}`"
          tag="span"
          mode="ink"
          :text="collage.message ?? ''"
          :play="true"
        />
        <button
          v-if="editMemory"
          type="button"
          class="story-icon-button"
          aria-label="Edit this album's text"
          @click="editMemory(`album-${album}`)"
        >
          <PencilLine :size="16" aria-hidden="true" />
        </button>
      </p>
      <figure v-if="viewing" class="story-finale-memory story-lightbox">
        <video
          v-if="viewing.video"
          :key="viewing.id"
          :src="viewing.video"
          :poster="viewing.src"
          :aria-label="collage.title"
          controls
          autoplay
          playsinline
          @play="emit('sound', true)"
          @pause="emit('sound', false)"
        ></video>
        <img v-else :src="viewing.src" :alt="collage.title" />
        <button
          type="button"
          class="story-icon-button"
          aria-label="បិទរូប"
          @click="viewing = undefined"
        >
          <X :size="18" />
        </button>
      </figure>
    </template>
    <template v-else>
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
          v-for="(memory, index) in cards"
          :key="memory.id"
          class="story-photo"
          :data-rank="cardRank(index)"
          :style="{ '--card': index }"
          type="button"
          :tabindex="index === selected ? 0 : -1"
          :aria-expanded="index === selected ? caption : undefined"
          :aria-label="
            index === selected
              ? `${caption ? 'បិទ' : 'បើក'} សារសម្រាប់ ${memory.title ?? ''}`
              : `បង្ហាញអនុស្សាវរីយ៍ ${memory.title ?? ''}`
          "
          @pointerdown="start($event, index)"
          @pointermove="move"
          @pointerup="finish"
          @pointercancel="finish"
          @lostpointercapture="finish"
          @click="selectOrReveal(index, $event)"
        >
          <!-- Hidden cards keep an empty frame, so a large album only loads what can be seen. -->
          <span
            v-if="cardRank(index) === 'back'"
            class="story-photo-placeholder"
            aria-hidden="true"
          ></span>
          <video
            v-else-if="memory.video && index === selected"
            :ref="setVideo"
            :src="memory.video"
            :poster="memory.src"
            :aria-label="memory.title"
            :style="{ objectPosition: memory.position }"
            loop
            muted
            playsinline
            preload="metadata"
          ></video>
          <img
            v-else-if="memory.src"
            :src="memory.src"
            :alt="memory.title"
            :style="{ objectPosition: memory.position }"
            loading="lazy"
            decoding="async"
            draggable="false"
          />
          <span v-else class="story-photo-placeholder" aria-hidden="true">♡</span>
          <span v-if="memory.video" class="story-photo-play" aria-hidden="true"
            ><Play :size="12"
          /></span>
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
        <span aria-live="polite">{{ selected + 1 }} / {{ cards.length }}</span>
        <button
          v-story-magnetic
          type="button"
          aria-label="រូបបន្ទាប់"
          class="story-icon-button"
          @click="show(selected + 1)"
        >
          <ArrowRight :size="17" />
        </button>
        <button
          v-if="front?.video"
          type="button"
          class="story-icon-button"
          :aria-pressed="sound"
          :aria-label="sound ? 'បិទសំឡេងវីដេអូ' : 'បើកសំឡេងវីដេអូ'"
          @click="sound = !sound"
        >
          <Volume2 v-if="sound" :size="17" aria-hidden="true" />
          <VolumeX v-else :size="17" aria-hidden="true" />
        </button>
        <button
          v-if="editMemory && front"
          type="button"
          class="story-icon-button"
          aria-label="Edit this memory's text"
          @click="editMemory(`memory-${front.id}`)"
        >
          <PencilLine :size="16" aria-hidden="true" />
        </button>
      </div>
      <p v-if="caption" class="story-caption" role="status">
        <StoryText
          :key="`${album}-${selected}-${front?.caption}`"
          tag="span"
          mode="ink"
          :text="front?.caption ?? ''"
          :play="true"
        />
      </p>
      <p v-else class="story-caption story-caption--hint">
        ចុចលើកាតដើម្បីអានអនុស្សាវរីយ៍។
      </p>
    </template>
  </div>
</template>
