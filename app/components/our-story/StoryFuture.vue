<script setup lang="ts">
import {
  HeartHandshake,
  Mail,
  Plane,
  Popcorn,
  Sparkles,
  Sprout,
} from "lucide-vue-next";
import StoryText from "./StoryText.vue";
import { vStoryMagnetic, useStoryMotion } from "~/composables/useStoryMotion";
import type { StoryContent } from "~/lib/our-story";

const props = defineProps<{ promises: StoryContent["future"] }>();
const emit = defineEmits<{ celebrate: [] }>();
const { burstAt } = useStoryMotion();

// One small illustration and colour per promise, in the story's existing order.
const looks = [
  { icon: Plane, tint: "#f4a988" },
  { icon: Popcorn, tint: "#f6c177" },
  { icon: Sparkles, tint: "#b9a4e3" },
  { icon: HeartHandshake, tint: "#e887ab" },
  { icon: Sprout, tint: "#ffd6e5" },
];
const open = ref<number>();
const read = ref(new Set<number>());

function toggle(index: number, event: MouseEvent) {
  if (open.value === index) {
    open.value = undefined;
    return;
  }
  open.value = index;
  const first = !read.value.has(index);
  read.value.add(index);
  burstAt(event.currentTarget, first ? "sparkles" : "hearts", first ? 12 : 5);
  if (first && read.value.size === props.promises.length) {
    burstAt(event.currentTarget, "confetti", 34);
    emit("celebrate");
  }
}
</script>

<template>
  <div class="story-promises">
    <button
      v-for="(promise, index) in promises"
      :key="promise.title"
      v-story-magnetic="0.06"
      class="story-promise"
      :class="{
        'story-promise--open': open === index,
        'story-promise--read': read.has(index),
      }"
      :style="{ '--tint': looks[index]?.tint ?? '#e887ab', '--i': index }"
      type="button"
      :aria-expanded="open === index"
      :data-story-hint="index === 0 && !read.size ? '' : undefined"
      @click="toggle(index, $event)"
    >
      <span class="story-promise-flap" aria-hidden="true"></span>
      <span class="story-promise-head">
        <span class="story-promise-stamp" aria-hidden="true">
          <component :is="looks[index]?.icon ?? Mail" :size="19" />
        </span>
        <span class="story-promise-title">{{ promise.title }}</span>
        <span class="story-promise-seal" aria-hidden="true">♥</span>
      </span>
      <span class="story-promise-letter" :aria-hidden="open !== index">
        <span>
          <StoryText
            tag="span"
            mode="ink"
            :text="promise.promise"
            :play="open === index"
            :delay="160"
          />
        </span>
      </span>
    </button>
    <p class="story-promise-progress" aria-hidden="true">
      <span
        v-for="(_, index) in promises"
        :key="index"
        :class="{ 'story-pip--on': read.has(index) }"
        >✉</span
      >
    </p>
  </div>
</template>
