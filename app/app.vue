<template>
  <Analytics v-if="!secureDocument" :before-send="filterPrepShareTelemetry" />
  <div
    class="app-shell"
    :data-account-workspace="route.path === '/account' ? '' : undefined"
    :data-product-host="domainContext.product"
    :data-moment-editor="route.meta.momentEditor === true ? '' : undefined"
    :class="canShowAds ? 'flex flex-col lg:grid lg:grid-cols-[160px_minmax(0,1fr)_160px] lg:gap-4 lg:px-4' : route.meta.momentEditor === true ? 'flex flex-col' : undefined"
  >
    <div class="app-center min-w-0 lg:order-2">
      <AdsBannerAd v-if="canShowAds" :key="route.path" />
      <!-- One product chrome boundary includes custom layouts and layout-free product pages. -->
      <LayoutProductNavigation v-if="domainContext.product" />
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </div>
    <!-- Reuse the 160×300 footer ad on the left at desktop sizes on every route. -->
    <aside
      v-if="canShowAds"
      class="pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:pb-0 lg:order-1"
      :aria-label="t(&quot;shared.components_ads_native_ad_client.advertisement&quot;)"
    >
      <div class="lg:sticky lg:top-3">
        <AdsBannerAd :key="route.path" placement="footer" />
        <!-- Sponsored links follow the same session and route exclusions as other ads. -->
        <AdsSmartLinkAd />
      </div>
    </aside>
    <AdsDesktopAd v-if="canShowAds" :key="route.path" class="lg:order-3" />
  </div>
  <NuxtLoadingIndicator color="var(--app-color-accent)" :height="2" />
  <ShellOverlays />
  <LazyShellCursorLayer v-if="cursorEffects" />
  <LazyShellSnowLayer v-if="snowing" />
  <CookieConsent v-if="route.meta.blankCanvas !== true" />
</template>

<script setup lang="ts">
import latinFont from "~/assets/fonts/PlusJakartaSans-latin.woff2?url";
import { useAppI18n } from "~/composables/useAppI18n";
import { filterPrepShareTelemetry } from "~/lib/prephub-sharing";
import { Analytics } from "@vercel/analytics/nuxt";
import { getPublisherRobots } from "~/data/site-routes";
import { canShowAdsForUser } from "~/lib/ad-visibility";

import type { SiteAppearance } from "~/lib/site-appearance";

const { t } = useAppI18n();

const { copy, isKhmer } = useLanguage();
useColorMode();
const route = useRoute();
const { config: domainConfig, canonical: productCanonical, sourcePath, context: domainContext } = useProductDomain();
const { canShowAds, adsEnabled } = useAdVisibility();
const { refresh: refreshAdAvailability } = useFeatureAvailability();
const { user, isReady } = useAuth();
// Encrypted expenses are only shown on a page without analytics, ads, or other foreign scripts.
const secureDocument = useSecureDocument();

let adPolicyTimer: ReturnType<typeof setInterval> | undefined;
let lastAdPolicyRefresh = 0;
function refreshAdPolicy() {
  if (
    route.meta.localOnly === true ||
    document.visibilityState !== "visible" ||
    Date.now() - lastAdPolicyRefresh < 5000
  ) return;
  lastAdPolicyRefresh = Date.now();
  void refreshAdAvailability().catch(() => undefined);
}

onMounted(() => {
  watch(canShowAds, (allowed, previouslyAllowed) => {
    // Reload only after an eligibility revocation: native providers can inject nodes/listeners outside Vue.
    if (
      previouslyAllowed && !allowed &&
      (!adsEnabled.value || !canShowAdsForUser(isReady.value, user.value))
    ) window.location.reload();
  });
  // A single app-shell poll updates long-lived pages; local-only calculations never wait for this service.
  adPolicyTimer = setInterval(refreshAdPolicy, 60000);
  window.addEventListener("focus", refreshAdPolicy);
  document.addEventListener("visibilitychange", refreshAdPolicy);
});
onBeforeUnmount(() => {
  if (adPolicyTimer) clearInterval(adPolicyTimer);
  window.removeEventListener("focus", refreshAdPolicy);
  document.removeEventListener("visibilitychange", refreshAdPolicy);
});

const siteUrl = domainConfig.mainOrigin;
const ogImage = `${siteUrl}/og-home.png?v=20261104`;
const localizedTitle = computed(() => copy.value.metaTitle);
const localizedDescription = computed(() => copy.value.metaDescription);
const htmlLocale = computed(() => (isKhmer.value ? "km" : "en"));
const normalizedPath = computed(() =>
  sourcePath.value,
);
const robotsContent = computed(() => domainContext.kind === "preview" || domainContext.kind === "auth" || (domainContext.product && !domainConfig.canonical.includes(domainContext.product)) ? "noindex, nofollow" : getPublisherRobots(normalizedPath.value));
const canonicalUrl = productCanonical;

useSeoMeta({
  title: localizedTitle,
  description: localizedDescription,

  ogTitle: localizedTitle,
  ogDescription: localizedDescription,
  ogImage,
  ogUrl: canonicalUrl,
  ogType: "website",

  twitterCard: "summary_large_image",
  twitterTitle: localizedTitle,
  twitterDescription: localizedDescription,
  twitterImage: ogImage,
  robots: robotsContent,
});

const cursorEffects = useCursorEffects();
// Snow belongs to December and January, and stays off the pages people write or pay on.
const snowing = computed(() => [0, 11].includes(new Date().getMonth()) && !secureDocument.value && route.meta.momentEditor !== true && route.meta.ownSnow !== true && route.meta.calmBackdrop !== true);

const { data: appearance } = await useFetch<SiteAppearance>("/api/appearance", { key: "site-appearance", retry: 0 });

useHead(() => ({
  htmlAttrs: {
    lang: htmlLocale.value,
    "data-khmer-font": appearance.value?.khmerFont ?? "google-sans",
    "data-locale": htmlLocale.value,
  },
  link: [
    // Every page uses it in its first line of text, so it must not wait for the stylesheet.
    { rel: "preload", href: latinFont, as: "font", type: "font/woff2", crossorigin: "" },
    {
      rel: "canonical",
      href: canonicalUrl.value,
    },
  ],
  script: [
    {
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": `${siteUrl}#organization`,
            name: "ChlatWork",
            url: siteUrl,
            logo: `${siteUrl}/logo.png`,
          },
          {
            "@type": "WebSite",
            "@id": `${siteUrl}#website`,
            name: "ChlatWork",
            url: siteUrl,
            publisher: {
              "@id": `${siteUrl}#organization`,
            },
            description: localizedDescription.value,
          },
        ],
      }),
    },
  ],
}));
</script>

<style scoped>
.app-shell[data-product-host] { --product-header-height: var(--app-header-height); }
.app-shell[data-product-host][data-moment-editor] :deep(.moment-editor-layout) { height: auto; }
.app-shell[data-product-host] :deep(.khmer-calendar) { min-height: calc(100dvh - var(--product-header-height)); }
.app-shell[data-moment-editor] {
  height: var(--moment-editor-viewport-height, 100dvh);
  min-height: 0;
  grid-template-rows: minmax(0, 1fr);
  overflow: hidden;
}
.app-shell[data-moment-editor] > .app-center {
  display: flex;
  flex: 1;
  height: 100%;
  min-height: 0;
  flex-direction: column;
}
@media (min-width: 1024px) {
  /* Account must share one viewport with any banner, rather than adding another viewport below it. */
  .app-shell[data-account-workspace] {
    height: 100dvh;
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
    overflow: hidden;
  }

  .app-shell[data-account-workspace] > .app-center {
    display: flex;
    height: 100%;
    min-height: 0;
    flex-direction: column;
  }

  .app-shell[data-account-workspace] > .app-center :deep(> .account-layout) {
    flex: 1;
    min-height: 0;
    height: auto;
  }
}
</style>
