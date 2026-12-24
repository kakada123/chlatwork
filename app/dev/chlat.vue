<script setup lang="ts">
import AnimatedToolIcon from "~/components/animated-icons/AnimatedToolIcon.vue";
import { CHLAT_KEYS } from "~/lib/chlat/registry";
import { CHLAT_STATES, type ChlatState } from "~/lib/chlat/tokens";

// Development only: nuxt.config.ts adds this route when the site is not built for production.
definePageMeta({ blankCanvas: true, layout: false });
useHead({ title: "Chlat gallery", meta: [{ name: "robots", content: "noindex" }] });

const route = useRoute();
const size = ref(Number(route.query.size) || 120);
const state = ref<ChlatState>((route.query.state as ChlatState) || "idle");
const keys = computed(() => (route.query.only ? String(route.query.only).split(",") : CHLAT_KEYS));
const icons = ref<InstanceType<typeof AnimatedToolIcon>[]>([]);

async function hold(seconds: number, which: ChlatState = "hover") {
  // Visual checks hold every character at the same moment of its story.
  const w = window as unknown as { chlatScrub?: Map<unknown, { duration: number; at: (seconds: number) => void }> };
  w.chlatScrub ??= new Map();
  for (const icon of icons.value) {
    const character = icon.character();
    if (!character) continue;
    let scrub = w.chlatScrub.get(character);
    if (!scrub) w.chlatScrub.set(character, scrub = await character.scrubber(which));
    scrub.at(seconds < 1 && seconds > 0 && which === "hover" ? scrub.duration * seconds : seconds);
  }
}
onMounted(() => { (window as unknown as { chlatHold: typeof hold }).chlatHold = hold; });
function toggleTheme() { document.documentElement.classList.toggle("dark"); }
</script>

<template>
  <main class="min-h-screen bg-[var(--app-color-page-bg)] p-4 text-[var(--app-color-text)]">
    <div v-if="!route.query.bare" class="mb-4 flex flex-wrap items-center gap-2 text-sm">
      <strong>Chlat · {{ keys.length }}</strong>
      <button v-for="item in CHLAT_STATES" :key="item" type="button" class="min-h-10 rounded-lg border border-[var(--app-color-border)] px-3" :aria-pressed="state === item" @click="item === 'hover' || item === 'click' ? icons.forEach((icon) => icon.play(item)) : state = item">{{ item }}</button>
      <label class="flex items-center gap-2">size <input v-model.number="size" type="range" min="48" max="220"> {{ size }}</label>
      <button type="button" class="min-h-10 rounded-lg border border-[var(--app-color-border)] px-3" @click="toggleTheme">light / dark</button>
    </div>
    <ul class="flex flex-wrap gap-2">
      <li v-for="key in keys" :key="key" data-chlat-trigger class="flex flex-col items-center rounded-2xl border border-[var(--app-color-border)] bg-[var(--app-color-card-bg)] p-1">
        <AnimatedToolIcon ref="icons" :name="key" :size="size" :state="state" />
        <span class="text-[11px]">{{ key }}</span>
      </li>
    </ul>
  </main>
</template>
