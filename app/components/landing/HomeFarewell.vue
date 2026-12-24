<script setup lang="ts">
import { ArrowUp } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import ScrollScene from "~/components/motion/ScrollScene.vue";

const { t } = useAppI18n();
const root = ref<HTMLElement | null>(null);
const progress = ref(0);

useScrollFrame(root, (height) => {
  const box = root.value?.getBoundingClientRect();
  if (!box) return;
  // Short last sections never reach the middle of a tall window, so the end of the page also ends the story.
  const left = document.documentElement.scrollHeight - window.scrollY - height;
  const travelled = height - box.top;
  progress.value = clamp01((travelled - box.height * 0.35) / Math.max(1, Math.min(travelled + left, height * 0.95) - box.height * 0.35));
});

function backToTop() {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: still ? "instant" : "smooth" });
}
</script>

<template>
  <section ref="root" class="farewell" aria-labelledby="home-done-title">
    <ScrollScene name="coffee" :progress="progress" />
    <div class="min-w-0">
      <h2 id="home-done-title" class="farewell-title">{{ t("shared.home.done_title") }}</h2>
      <p class="mt-2 text-[var(--app-color-muted-text)]">{{ t("shared.home.done_text") }}</p>
      <button type="button" class="shell-secondary-button mt-5" @click="backToTop"><ArrowUp class="size-4" aria-hidden="true" />{{ t("shared.home.back_to_top") }}</button>
    </div>
  </section>
</template>

<style scoped>
.farewell { --chlat-size: 13rem; display: flex; flex-direction: column; align-items: center; gap: 1.25rem; text-align: center; }
.farewell-title { font-size: clamp(1.375rem, 1.1rem + 1.4vw, 2rem); font-weight: 600; line-height: 1.5; text-wrap: balance; }
@media (min-width: 768px) { .farewell { --chlat-size: 13rem; flex-direction: row; justify-content: center; gap: 2.5rem; text-align: left; } }
</style>
