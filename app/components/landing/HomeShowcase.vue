<script setup lang="ts">
import { ArrowUpRight } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import ScrollScene from "~/components/motion/ScrollScene.vue";

const { t } = useAppI18n();
const { items, hrefFor } = useAppCatalog();
const { recordOpen } = useRecentTools();

const FEATURES = [
  { key: "app:expense", scene: "expense-tracker", titleKey: "shared.home.feature_expense" },
  { key: "app:jekluy", scene: "money-rain", titleKey: "shared.home.feature_jekluy" },
  { key: "image-compress", scene: "image-compress", titleKey: "shared.home.feature_image" },
  { key: "scan-qr", scene: "scan-qr", titleKey: "shared.home.feature_scan" },
  { key: "app:creator", scene: "studio", titleKey: "shared.home.feature_creator" },
];
// A tool that an administrator switched off is not shown off either.
const features = computed(() => FEATURES.flatMap((feature) => {
  const item = items.value.find((entry) => entry.key === feature.key);
  return item ? [{ ...feature, item }] : [];
}));

const root = ref<HTMLElement | null>(null);
const articles = ref<HTMLElement[]>([]);
const progress = ref<number[]>(FEATURES.map(() => 0));
const active = ref(0);
const number = (index: number) => String(index + 1).padStart(2, "0");

useScrollFrame(root, (height) => {
  const wide = window.matchMedia("(min-width: 1024px)").matches;
  const next = articles.value.map((article) => {
    const box = article.getBoundingClientRect();
    // Wide: a chapter lasts while it passes the middle. Narrow: while its own picture crosses the screen.
    return clamp01(wide ? (height * 0.6 - box.top) / (box.height * 0.8) : (height * 0.85 - box.top) / (height * 0.6));
  });
  progress.value = next;
  const middle = articles.value.findLastIndex((article) => article.getBoundingClientRect().top < height * 0.55);
  active.value = Math.max(0, middle);
});
</script>

<template>
  <section ref="root" class="showcase" aria-labelledby="home-showcase-title">
    <header>
      <h2 id="home-showcase-title" class="showcase-heading">{{ t("shared.home.showcase_title") }}</h2>
      <p class="mt-2 text-[var(--app-color-muted-text)]">{{ t("shared.home.showcase_text") }}</p>
    </header>
    <div class="showcase-grid">
      <div>
        <article v-for="(feature, index) in features" :key="feature.key" ref="articles" class="showcase-article" :data-active="active === index ? '' : undefined">
          <div class="showcase-panel showcase-inline"><ScrollScene :name="feature.scene" :progress="progress[index] ?? 0" /></div>
          <p class="text-sm font-semibold text-[var(--app-color-accent)]"><span class="tabular-nums">{{ number(index) }}</span> · {{ feature.item.name }}</p>
          <h3 class="showcase-title">{{ t(feature.titleKey) }}</h3>
          <p class="mt-3 max-w-md text-[var(--app-color-muted-text)]">{{ feature.item.description }}</p>
          <NuxtLink :to="hrefFor(feature.item.path)" class="ui-button-primary showcase-action mt-6" data-magnetic @click="recordOpen(feature.item.toolKey)">
            {{ t("shared.home.open_tool", { name: feature.item.name }) }}
            <ArrowUpRight class="size-4" aria-hidden="true" />
          </NuxtLink>
        </article>
      </div>
      <div class="showcase-stage" aria-hidden="true">
        <div class="showcase-panel">
          <div v-for="(feature, index) in features" :key="feature.key" class="showcase-scene" :data-active="active === index ? '' : undefined">
            <ScrollScene :name="feature.scene" :progress="progress[index] ?? 0" />
          </div>
          <div class="showcase-steps">
            <span v-for="(feature, index) in features" :key="feature.key" class="showcase-step"><i :style="{ transform: `scaleX(${progress[index] ?? 0})` }" /></span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.showcase-heading { font-size: clamp(1.5rem, 1.2rem + 1.4vw, 2.125rem); font-weight: 600; line-height: 1.45; }
.showcase-title { margin-top: 0.5rem; font-size: clamp(1.375rem, 1.1rem + 1.5vw, 2.25rem); font-weight: 600; line-height: 1.5; text-wrap: balance; }
.showcase-article { padding-block: 1rem; }
.showcase-panel { --chlat-size: 13rem; position: relative; display: grid; overflow: hidden; height: 17rem; place-items: center; border: 1px solid var(--app-color-border); border-radius: 1.75rem; background: radial-gradient(circle, var(--app-color-border) 1px, transparent 1.5px) center / 1.5rem 1.5rem, var(--app-color-card-bg); margin-bottom: 1.25rem; }
.showcase-stage { display: none; }
.showcase-action svg { transition: transform var(--motion-hover) var(--ease-out); }
.showcase-action:hover svg { transform: translate(2px, -2px); }
@media (min-width: 1024px) {
  .showcase-grid { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 3rem; }
  .showcase-article { display: flex; min-height: 18rem; flex-direction: column; align-items: flex-start; justify-content: center; transition: opacity 300ms ease; }
  .showcase-inline { display: none; }
  .showcase-stage { display: block; }
  .showcase-stage .showcase-panel { --stage: min(26rem, 64vh); --chlat-size: calc(var(--stage) * 0.8); position: sticky; top: calc(var(--app-header-height) + (100vh - var(--app-header-height) - var(--stage)) / 2); height: var(--stage); margin-bottom: 0; }
  .showcase-scene { grid-area: 1 / 1; opacity: 0; transform: translateY(1.5rem) scale(0.94); transition: opacity 260ms ease, transform 480ms var(--ease-out); }
  .showcase-scene[data-active] { opacity: 1; transform: none; }
}
.showcase-steps { position: absolute; inset: auto 1.5rem 1.25rem; display: flex; gap: 0.375rem; }
.showcase-step { height: 3px; flex: 1; overflow: hidden; border-radius: 3px; background: var(--app-color-border-strong); }
.showcase-step i { display: block; height: 100%; border-radius: inherit; background: var(--app-color-accent); transform-origin: left; }
@media (prefers-reduced-motion: reduce) { .showcase-scene, .showcase-article, .showcase-action svg { transition: none; } }
</style>
