<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import {
  Heart,
  Moon,
  Shapes,
  Sun,
} from "lucide-vue-next";
import HomeGlobalSearch from "./HomeGlobalSearch.vue";
import MobileHomeToolCard from "./MobileHomeToolCard.vue";
import ToolIcon from "~/components/icons/ToolIcon.vue";
import type { ToolUsageSummaryItem } from "~/composables/useToolUsage";
import type { LandingTool, LandingToolCategory } from "~/data/tools";
import { getToolIconTone } from "~/lib/tool-icon-tones";

const { t } = useAppI18n();


type RecentTool = {
  tool: LandingTool;
  lastUsedAt: string | null;
};

type FeaturedHomeItem = Pick<
  LandingTool,
  "key" | "name" | "route" | "description"
> & {
  ctaLabel: string;
  kind: "tool" | "moment";
};

const props = defineProps<{
  tools: LandingTool[];
  popularTools: LandingTool[];
  categories: LandingToolCategory[];
}>();

const { isKhmer, languageLabel, switchLanguage } = useLanguage();
const { user, isReady } = useAuth();
const { isDark, nextColorModeLabel, toggleColorMode } = useColorMode();
const { favoriteToolKeys, favoritesReady } = useToolFavorites();
const { getToolUsageSummary } = useToolUsage();
const greeting = ref("shared.home.welcome");
const avatarFailed = ref(false);
const usageSummary = ref<ToolUsageSummaryItem[]>([]);
const recentToolsLoading = ref(false);
let loadedUsageForUserId = "";

const visibleUser = computed(() => isReady.value ? user.value : null);
const firstName = computed(() => visibleUser.value?.name?.trim().split(/\s+/)[0] ?? "");
const localizedGreeting = computed(() => t(greeting.value));
const greetingLine = computed(() =>
  firstName.value
    ? `${localizedGreeting.value}, ${firstName.value}! 🙏`
    : `${localizedGreeting.value}! 🙏`,
);
const userInitials = computed(() => {
  const source = visibleUser.value?.name
    || visibleUser.value?.email
    || "A";

  return source
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase() || "A";
});
const visiblePopularTools = computed(() => props.popularTools.slice(0, 15));
const mobileCategories = computed(() => {
  const order = ["pdf", "image", "calculators", "developer-tools", "khmer-tools"];

  return order
    .map((key) => props.categories.find((category) => category.key === key))
    .filter((category): category is LandingToolCategory => Boolean(category));
});
// Moments remains the single focused campaign instead of competing in an auto-rotating tool carousel.
const featuredItem = computed<FeaturedHomeItem>(() => ({
  key: "create-moment",
  name: t("shared.components_layout_product_navigation.create_a_moment"),
  route: "/moments/create",
  description: t("shared.components_landing_mobile_landing_page.turn_photos_and_your_words_into_a_private_page"),
  ctaLabel: t("shared.components_landing_mobile_landing_page.create_now"),
  kind: "moment",
}));
const recentTools = computed<RecentTool[]>(() =>
  usageSummary.value
    .map((usage) => ({
      tool: props.tools.find((tool) => tool.key === usage.toolKey),
      lastUsedAt: usage.lastUsedAt,
    }))
    .filter((item): item is { tool: LandingTool; lastUsedAt: string } => Boolean(item.tool))
    .slice(0, 5),
);
const favoriteTools = computed<RecentTool[]>(() =>
  favoriteToolKeys.value
    .map((key) => props.tools.find((tool) => tool.key === key))
    .filter((tool): tool is LandingTool => Boolean(tool))
    .slice(0, 5)
    .map((tool) => ({ tool, lastUsedAt: null })),
);
function categoryLabel(category: LandingToolCategory) {
  const keys: Record<string, string> = { calculators: "shared.home.utilities", "developer-tools": "shared.home.developer", "khmer-tools": "shared.home.khmer" };
  return keys[category.key] ? t(keys[category.key]!) : category.name;
}

function formatRecentTime(value: string | null) {
  if (!value) return t("shared.components_landing_mobile_landing_page.saved");

  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return t("shared.components_landing_mobile_landing_page.recently");

  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (elapsedMinutes < 1) return t("shared.components_landing_mobile_landing_page.just_now");
  if (elapsedMinutes < 60) return t("shared.components_landing_mobile_landing_page.m_ago", { elapsedMinutes: elapsedMinutes });

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return t("shared.components_landing_mobile_landing_page.h_ago", { elapsedHours: elapsedHours });

  const elapsedDays = Math.floor(elapsedHours / 24);
  return elapsedDays === 1
    ? (t("shared.components_landing_mobile_landing_page.yesterday"))
    : (t("shared.components_landing_mobile_landing_page.d_ago", { elapsedDays: elapsedDays }));
}

async function loadRecentTools() {
  const activeUserId = visibleUser.value?.id;

  if (!activeUserId) {
    recentToolsLoading.value = false;
    loadedUsageForUserId = "";
    usageSummary.value = [];
    return;
  }

  if (loadedUsageForUserId === activeUserId) {
    return;
  }

  // Never show a previous account's recent tools while the new account loads.
  usageSummary.value = [];
  loadedUsageForUserId = activeUserId;
  recentToolsLoading.value = true;
  try {
    const summary = await getToolUsageSummary();
    if (visibleUser.value?.id === activeUserId) usageSummary.value = summary;
  } catch {
    // Recent activity is optional; favorites and popular tools keep the dashboard useful offline.
    if (visibleUser.value?.id === activeUserId) usageSummary.value = [];
  } finally {
    if (visibleUser.value?.id === activeUserId) recentToolsLoading.value = false;
  }
}

function handleAvatarError() {
  avatarFailed.value = true;
}

onMounted(() => {
  const hour = new Date().getHours();
  greeting.value = hour < 12 ? "shared.home.good_morning" : hour < 18 ? "shared.home.good_afternoon" : "shared.home.good_evening";
  void loadRecentTools();
});

watch([isReady, user], () => {
  void loadRecentTools();
});

watch(() => visibleUser.value?.avatarUrl, () => {
  avatarFailed.value = false;
});
</script>

<template>
  <div class="min-w-0">
    <header class="flex items-center justify-between gap-4 sm:hidden">
      <div class="min-w-0">
        <h1 class="truncate text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
          ChlatWork
        </h1>
        <p class="mt-1 truncate text-sm text-slate-500 dark:text-white/55">
          {{ greetingLine }}
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <button
          type="button"
          class="mobile-pressable grid size-11 place-items-center rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-950 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-white"
          :aria-label="languageLabel"
          :title="languageLabel"
          @click="switchLanguage"
        >
          {{ t("shared.components_landing_mobile_landing_page.message") }}
        </button>

        <button
          type="button"
          class="mobile-pressable grid size-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-950 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-white"
          :aria-label="nextColorModeLabel"
          :title="nextColorModeLabel"
          @click="toggleColorMode"
        >
          <Sun v-if="isDark" class="size-5" aria-hidden="true" />
          <Moon v-else class="size-5" aria-hidden="true" />
        </button>

        <span
          v-if="!isReady"
          class="mobile-skeleton size-11 rounded-full"
          aria-hidden="true"
        />
        <NuxtLink
          v-else
          :to="visibleUser ? '/account' : '/login'"
          class="mobile-pressable grid size-11 place-items-center overflow-hidden rounded-full bg-slate-950 text-sm font-semibold text-white shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          :aria-label="visibleUser ? t(&quot;shared.components_landing_mobile_landing_page.open_account&quot;) : t(&quot;shared.common.sign_in&quot;)"
        >
          <img
            v-if="visibleUser?.avatarUrl && !avatarFailed"
            :src="visibleUser.avatarUrl"
            alt=""
            class="size-full object-cover"
            referrerpolicy="no-referrer"
            @error="handleAvatarError"
          />
          <span v-else aria-hidden="true">{{ userInitials }}</span>
        </NuxtLink>
      </div>
    </header>

    <section class="mt-6 sm:mx-auto sm:mt-0 sm:max-w-3xl" :aria-label="t(&quot;shared.components_landing_mobile_landing_page.find_a_chlat_work_tool&quot;)">
      <HomeGlobalSearch input-id="mobile-home-global-search" :tools="props.tools" />
    </section>

    <nav
      class="sidebar-scrollbar-hidden -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      :aria-label="t(&quot;shared.components_landing_mobile_landing_page.mobile_tool_categories&quot;)"
    >
      <NuxtLink
        to="/tools"
        class="mobile-pressable inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
      >
        <Shapes class="size-4" aria-hidden="true" /> {{ t("shared.components_landing_mobile_landing_page.all") }}
      </NuxtLink>
      <NuxtLink
        v-for="category in mobileCategories"
        :key="category.key"
        :to="category.route"
        class="mobile-pressable inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-950 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-white/10 dark:bg-white/[0.05] dark:text-white"
      >
        <span class="grid size-6 place-items-center rounded-lg" :class="getToolIconTone(category.key)" aria-hidden="true">
          <ToolIcon :name="category.key" class="size-4" />
        </span>
        {{ categoryLabel(category) }}
      </NuxtLink>
    </nav>

    <section
      class="relative mt-6 overflow-hidden rounded-3xl border border-rose-100 bg-gradient-to-br from-rose-50 via-white to-amber-50 px-5 py-5 shadow-sm sm:px-8 sm:py-8 dark:border-rose-300/15 dark:from-rose-400/10 dark:via-white/[0.04] dark:to-amber-300/10"
      aria-labelledby="mobile-featured-item-title"
    >
      <div
        class="absolute right-1 top-3 size-24 opacity-20 [background-image:radial-gradient(#e11d48_1.5px,transparent_1.5px)] [background-size:10px_10px]"
        aria-hidden="true"
      />
      <div class="relative z-10">
        <div class="max-w-[58%] sm:max-w-[60%] lg:max-w-xl">
          <p class="inline-flex rounded-lg bg-rose-100 px-2 py-1 text-[12px] font-semibold uppercase tracking-wide text-rose-700 dark:bg-rose-300/15 dark:text-rose-200">
            {{ t("shared.components_landing_mobile_landing_page.featured") }}
          </p>
          <h2 id="mobile-featured-item-title" class="mt-3 line-clamp-2 h-14 text-2xl font-semibold leading-7 text-slate-950 dark:text-white">
            {{ featuredItem.name }}
          </h2>
          <p class="mt-2 line-clamp-2 h-10 text-sm leading-5 text-slate-600 dark:text-white/60">
            {{ featuredItem.description }}
          </p>
          <NuxtLink
            :to="featuredItem.route"
            class="mobile-pressable mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
          >
            {{ featuredItem.ctaLabel }} <span aria-hidden="true">→</span>
          </NuxtLink>
        </div>
        <div
          class="absolute right-0 top-1/2 grid size-20 -translate-y-1/2 place-items-center rounded-2xl bg-white text-rose-600 shadow-xl sm:right-8 sm:size-28 dark:bg-slate-950 dark:text-rose-300"
          aria-hidden="true"
        >
          <Heart class="size-12 fill-current sm:size-16" />
        </div>
      </div>
    </section>

    <section
      v-if="recentToolsLoading"
      class="mt-7"
      :aria-label="t(&quot;shared.components_landing_mobile_landing_page.loading_recent_tools&quot;)"
    >
      <div class="flex items-center justify-between gap-3" aria-hidden="true">
        <div class="mobile-skeleton h-5 w-48 rounded-md" />
        <div class="mobile-skeleton h-3 w-12 rounded-full" />
      </div>
      <div class="-mx-4 mt-3 flex gap-2 overflow-hidden px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 lg:grid-cols-5" aria-hidden="true">
        <div v-for="index in 5" :key="index" class="w-32 shrink-0 rounded-2xl border border-slate-200 bg-white p-3 sm:w-auto dark:border-white/10 dark:bg-white/[0.05]">
          <div class="mobile-skeleton size-10 rounded-xl" />
          <div class="mobile-skeleton mt-3 h-4 w-20 rounded-md" />
          <div class="mobile-skeleton mt-2 h-4 w-16 rounded-md" />
          <div class="mobile-skeleton mt-5 h-3 w-12 rounded-md" />
        </div>
      </div>
    </section>

    <section
      v-else-if="recentTools.length"
      class="mt-7"
      aria-labelledby="mobile-resume-tools-title"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 id="mobile-resume-tools-title" class="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">
          {{ t("shared.components_landing_mobile_landing_page.continue_where_you_left_off") }}
        </h2>
        <NuxtLink to="/account" class="shrink-0 text-xs font-semibold text-slate-950 dark:text-cyan-300">
          {{ t("shared.components_landing_mobile_landing_page.view_all") }}
        </NuxtLink>
      </div>
      <ul class="mobile-stagger-list sidebar-scrollbar-hidden -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 lg:grid-cols-5" :aria-label="t(&quot;shared.components_landing_mobile_landing_page.recently_used_tools&quot;)">
        <li v-for="item in recentTools" :key="item.tool.key" class="shrink-0 sm:min-w-0">
          <MobileHomeToolCard
            :tool="item.tool"
            variant="recent"
            :meta="formatRecentTime(item.lastUsedAt)"
          />
        </li>
      </ul>
    </section>

    <section
      v-if="favoritesReady && favoriteTools.length"
      class="mt-7"
      aria-labelledby="mobile-favorite-tools-title"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 id="mobile-favorite-tools-title" class="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">
          {{ t("shared.components_landing_mobile_landing_page.favorite_tools") }}
        </h2>
        <NuxtLink to="/account" class="shrink-0 text-xs font-semibold text-slate-950 dark:text-cyan-300">
          {{ t("shared.components_landing_mobile_landing_page.manage") }}
        </NuxtLink>
      </div>
      <ul class="mobile-stagger-list sidebar-scrollbar-hidden -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 lg:grid-cols-5" :aria-label="t(&quot;shared.components_landing_mobile_landing_page.favorite_tools&quot;)">
        <li v-for="item in favoriteTools" :key="item.tool.key" class="shrink-0 sm:min-w-0">
          <MobileHomeToolCard :tool="item.tool" variant="recent" :meta="t(&quot;shared.components_landing_mobile_landing_page.saved&quot;)" />
        </li>
      </ul>
    </section>

    <section class="mt-7" aria-labelledby="mobile-popular-tools-title">
      <div class="flex items-center justify-between gap-3">
        <h2 id="mobile-popular-tools-title" class="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">
          {{ t("shared.components_landing_hero_section.popular_tools") }}
        </h2>
        <NuxtLink to="/tools" class="text-xs font-semibold text-slate-950 dark:text-cyan-300">
          {{ t("shared.components_landing_mobile_landing_page.see_all") }}
        </NuxtLink>
      </div>
      <ul class="mobile-stagger-list mt-3 grid grid-flow-col auto-cols-[calc((100%_-_1.5rem)/4)] gap-2 overflow-x-auto pb-3 sm:auto-cols-[calc((100%_-_2.25rem)/4)] sm:gap-3 lg:auto-cols-[calc((100%_-_5.25rem)/8)]" :aria-label="t(&quot;shared.components_landing_hero_section.popular_tools&quot;)">
        <li v-for="tool in visiblePopularTools" :key="tool.key">
          <MobileHomeToolCard :tool="tool" />
        </li>
      </ul>
    </section>

  </div>
</template>
