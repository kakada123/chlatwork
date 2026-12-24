<script setup lang="ts">
import { useLanguage } from "~/composables/useLanguage";
import { useAppI18n } from "~/composables/useAppI18n";

const { t } = useAppI18n();
const { isKhmer } = useLanguage();

const { config, product: domainProduct } = useProductDomain();
</script>

<template>
  <div class="jekluy-shell min-h-[calc(100dvh-var(--product-header-height,0px))] bg-[var(--app-color-page-bg)] text-[var(--app-color-text)]" :lang="isKhmer ? 'km' : 'en'">
    <a href="#jekluy-content" class="sr-only z-50 rounded-lg bg-white p-3 text-[var(--app-color-text)] focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{{ t("native.jekluy.skipToTheCalculator") }}</a>
    <LayoutAppHeader v-if="!domainProduct" />
    <LayoutProductNavigation v-if="!domainProduct" product="jekluy" class="sm:hidden" />
    <section class="site-container site-content pb-6 pt-6 sm:py-8">
      <div>
        <h1 class="text-2xl font-semibold leading-relaxed tracking-normal sm:text-3xl">{{ t("native.jekluy.jekluy") }}</h1>
        <p class="mt-1 text-sm leading-7 text-slate-500 dark:text-slate-400">{{ t("native.jekluy.easilyCalculateWhoOwesWhom") }}</p>
      </div>
    </section>
    <main id="jekluy-content" class="site-container outline-none" tabindex="-1">
      <slot />
    </main>
    <footer class="site-container pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-7 text-center text-xs leading-7 text-slate-500 dark:text-slate-400 sm:px-6">
      <p>{{ t("native.jekluy.dataStaysOnThisDeviceNoSignInRequired") }}</p>
      <a :href="config.mainOrigin" class="inline-flex min-h-11 items-center font-semibold text-sky-700 underline-offset-4 hover:underline dark:text-sky-300">{{ t("native.jekluy.chlatworkApps") }}</a>
    </footer>
    <LayoutAppFooter v-if="!domainProduct" />
  </div>
</template>

<style scoped>
.jekluy-shell {
  --app-font: var(--content-khmer-font), var(--latin-font), sans-serif;
  font-family: var(--app-font);
  letter-spacing: 0;
  line-height: 1.8;
}
.jekluy-shell :deep(button:focus-visible),
.jekluy-shell :deep(a:focus-visible),
.jekluy-shell :deep(summary:focus-visible) {
  outline: 2px solid var(--app-color-focus-border);
  outline-offset: 3px;
}
@media (prefers-reduced-motion: reduce) {
  .jekluy-shell :deep(*) { scroll-behavior: auto; }
}
</style>
