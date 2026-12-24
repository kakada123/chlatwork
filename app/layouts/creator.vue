<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { useProductCopy } from "~/composables/useProductCopy";
import { getCreatorCredits } from "~/services/creator-ai.service";
import {
  CREATOR_CATEGORIES,
  getCreatorToolByRoute,
} from "~/data/creator-tools";

const { t } = useAppI18n();

const { productText } = useProductCopy();

const route = useRoute();
const { linkTo, product: domainProduct } = useProductDomain();
const { user, isReady, fetchMe } = useAuth();
const creditBalance = useState<number | null>(
  "creator:credit-balance",
  () => null,
);
let balanceRequest = 0;
// Match the shared shell's hydration boundary and reuse its cached session.
const signedIn = computed(() => isReady.value && Boolean(user.value));
const { open: openShellOverlay } = useShellOverlay();
const mobileTitle = computed(() => {
  const tool = getCreatorToolByRoute(route.path);
  if (tool) return productText(tool.shortTitle);
  return route.path.startsWith("/creator/credits") ? t("products.creator.credits_alternative") : t("products.creator.creator");
});
const activeCategory = computed(() => {
  const tool = getCreatorToolByRoute(route.path);
  if (tool) return tool.category;
  return CREATOR_CATEGORIES.find(
    (category) => route.hash === `#creator-${category.id}-title`,
  )?.id;
});

onMounted(() => {
  watch(
    [isReady, () => user.value?.id],
    async () => {
      const version = ++balanceRequest;
      creditBalance.value = null;
      const userId = user.value?.id;
      if (!isReady.value || !userId) return;
      try {
        const result = await getCreatorCredits();
        if (
          version === balanceRequest &&
          user.value?.id === userId &&
          creditBalance.value === null
        ) {
          creditBalance.value = result.balance;
        }
      } catch {
        /* The credits page provides a retry without inventing a zero balance. */
      }
    },
    { immediate: true },
  );
  if (!isReady.value) void fetchMe();
});
onBeforeUnmount(() => {
  balanceRequest++;
});
</script>

<template>
  <!-- Creator owns its navigation so general utilities never enter this workspace. -->
  <div
    class="flex min-h-[calc(100dvh-var(--product-header-height,0px))] flex-col bg-[var(--app-color-page-bg)] text-slate-950 dark:bg-black dark:text-white"
  >
    <a
      href="#creator-content"
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:text-[#1a1b1e]"
      >{{ t("products.creator.skip_to_creator_content") }}</a
    >

    <LayoutAppHeader v-if="!domainProduct" />
    <LayoutMobileAppHeader v-if="!domainProduct" :title="mobileTitle" :back-to="route.path === '/creator' ? '/' : '/creator'" @search="openShellOverlay('search')" />

    <div v-if="!domainProduct" class="creator-subnav">
      <nav
        class="site-container sidebar-scrollbar-hidden flex gap-1 overflow-x-auto py-1.5"
        :aria-label="t(&quot;products.common.creator_navigation&quot;)"
      >
        <NuxtLink
          to="/creator/credits"
          class="mobile-pressable inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-sky-700 focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-200"
          :aria-current="route.path === '/creator/credits' ? 'page' : undefined"
          >{{ t("products.creator.credits_alternative") }}
          <span
            v-if="signedIn && creditBalance !== null"
            class="rounded-lg bg-sky-100 px-2 py-0.5 tabular-nums dark:bg-sky-300/15"
            >{{ creditBalance.toLocaleString("en-US") }}</span
          ></NuxtLink
        >
        <NuxtLink
          v-if="signedIn && user?.role === 'ADMIN'"
          to="/creator/admin/credits"
          class="mobile-pressable inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-sm font-semibold text-slate-500 dark:text-white/60"
          :aria-current="
            route.path === '/creator/admin/credits' ? 'page' : undefined
          "
          >{{ t("products.creator.credits_limits") }}</NuxtLink
        >
        <NuxtLink
          v-if="signedIn && user?.role === 'ADMIN'"
          to="/admin/bots"
          class="mobile-pressable inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-sm font-semibold text-slate-500 dark:text-white/60"
          >{{ t("products.creator.bot_admin") }}</NuxtLink
        >
        <NuxtLink
          v-if="signedIn && user?.role === 'ADMIN'"
          to="/admin/tools"
          class="mobile-pressable inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-sm font-semibold text-slate-500 dark:text-white/60"
        >{{ t("products.creator.tool_availability") }}</NuxtLink>
        <NuxtLink
          v-for="category in CREATOR_CATEGORIES"
          :key="category.id"
          :to="linkTo(`/creator#creator-${category.id}-title`)"
          class="mobile-pressable inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          :class="
            activeCategory === category.id
              ? 'bg-sky-50 text-sky-700 dark:bg-sky-300/10 dark:text-sky-200'
              : 'text-slate-500 hover:bg-slate-50 dark:text-white/60 dark:hover:bg-white/[0.06]'
          "
          :aria-current="
            activeCategory === category.id ? 'location' : undefined
          "
          >{{ productText(category.title) }}</NuxtLink
        >
      </nav>
    </div>

    <div
      id="creator-content"
      tabindex="-1"
      class="site-container site-content min-w-0 flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-5 outline-none sm:pb-12 sm:pt-8"
    >
      <slot />
    </div>

    <LayoutAppFooter />
    <LayoutProductMobileNav v-if="domainProduct" />
    <LayoutMobileBottomNav v-else :route-path="route.path" :account-to="signedIn ? '/account' : '/login'" :show-quick-expense-slot="false" @search="openShellOverlay('search')" />
  </div>
</template>
