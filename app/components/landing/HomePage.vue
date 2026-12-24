<script setup lang="ts">
import { ArrowRight, ArrowUpRight, ChevronDown, Moon, Sun, UserRound } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import RevealToolIcon from "~/components/animated-icons/RevealToolIcon.vue";
import HomeFarewell from "~/components/landing/HomeFarewell.vue";
import HomeShowcase from "~/components/landing/HomeShowcase.vue";
import HeroMascot from "~/components/motion/HeroMascot.vue";
import ShellSearchField from "~/components/shell/SearchField.vue";
import ToolFavoriteButton from "~/components/tools/ToolFavoriteButton.vue";
import { TOOL_DIRECTORY_CATEGORIES, type ToolDirectoryCategoryKey } from "~/data/tool-categories";
import { pickDockKeys } from "~/lib/home-dock";

const COLLAPSED_TOOL_COUNT = 12;
const FILTERS: { key: string; labelKey: string; categories: ToolDirectoryCategoryKey[] }[] = [
  { key: "all", labelKey: "shared.components_landing_mobile_landing_page.all", categories: [] },
  { key: "pdf", labelKey: "shared.home.tab_pdf", categories: ["pdf"] },
  { key: "image", labelKey: "shared.home.tab_image", categories: ["image"] },
  { key: "codes", labelKey: "shared.home.tab_codes", categories: ["qr-barcode"] },
  { key: "time", labelKey: "shared.home.tab_time", categories: ["date-time", "calculators"] },
  { key: "khmer", labelKey: "shared.home.khmer", categories: ["khmer-tools"] },
  { key: "developer", labelKey: "shared.home.developer", categories: ["developer-tools", "security-encoding"] },
];

const { t } = useAppI18n();
const { languageLabel, switchLanguage } = useLanguage();
const { isDark, nextColorModeLabel, toggleColorMode } = useColorMode();
const { user, isReady } = useAuth();
const { apps, tools, findByToolKey, hrefFor } = useAppCatalog();
const { recentToolKeys, recordOpen } = useRecentTools();
const { favoriteToolKeys } = useToolFavorites();
const { getPopularToolUsage } = useToolUsage();

const popularKeys = ref<string[]>([]);
// Kept across pages, so coming back from a tool finds the list as it was left.
const activeFilter = useState("home-filter", () => "all");
const showAllTools = useState("home-show-all", () => false);
const lastOpened = useState("home-last-opened", () => "");
// The opening plays once per visit, not each time someone returns here.
const introSeen = useState("home-intro-seen", () => false);
const entrance = !introSeen.value;
const root = ref<HTMLElement | null>(null);
const mascot = ref<InstanceType<typeof HeroMascot> | null>(null);
const avatarFailed = ref(false);

// The server never knows the session, so both sides must first render the signed-out state.
const visibleUser = computed(() => (isReady.value ? user.value : null));
const isPersonal = computed(() => [...favoriteToolKeys.value, ...recentToolKeys.value].some((key) => findByToolKey(key)));
const dockItems = computed(() =>
  pickDockKeys([favoriteToolKeys.value, recentToolKeys.value, popularKeys.value], (key) => Boolean(findByToolKey(key)))
    .flatMap((key) => findByToolKey(key) ?? []),
);
const filteredKeys = computed(() => {
  const categories = FILTERS.find((filter) => filter.key === activeFilter.value)?.categories ?? [];
  if (!categories.length) return null;
  return new Set(TOOL_DIRECTORY_CATEGORIES.filter((category) => categories.includes(category.key)).flatMap((category) => category.toolKeys));
});
const canExpand = computed(() => !filteredKeys.value && !showAllTools.value && tools.value.length > COLLAPSED_TOOL_COUNT);

function isToolVisible(key: string, index: number) {
  return filteredKeys.value ? filteredKeys.value.has(key) : !canExpand.value || index < COLLAPSED_TOOL_COUNT;
}

useScrollReveal(root, () => entrance);

function openItem(item: { key: string; toolKey?: string }) {
  lastOpened.value = item.key;
  recordOpen(item.toolKey);
}

onMounted(() => {
  // `forward` exists only when the visitor came here with the Back button.
  if (!entrance && lastOpened.value && window.history.state?.forward) {
    root.value?.querySelector<HTMLElement>(`[data-item="${CSS.escape(lastOpened.value)}"]`)?.focus({ preventScroll: true });
  }
});
onBeforeUnmount(() => { introSeen.value = true; });

onMounted(async () => {
  try {
    popularKeys.value = (await getPopularToolUsage()).map((item) => item.toolKey);
  } catch {
    // The curated list already fills the row.
  }
});

watch(() => visibleUser.value?.avatarUrl, () => { avatarFailed.value = false; });
</script>

<template>
  <div ref="root" class="home w-full" :class="{ 'home-enter': entrance }">
    <header class="flex items-center justify-between gap-3 sm:hidden">
      <p class="text-xl font-semibold">ChlatWork</p>
      <div class="-mr-2 flex shrink-0 items-center">
        <button type="button" class="shell-icon-button" :aria-label="languageLabel" @click="switchLanguage">
          {{ t("shared.components_landing_mobile_landing_page.message") }}
        </button>
        <button type="button" class="shell-icon-button" :aria-label="nextColorModeLabel" @click="toggleColorMode">
          <Sun v-if="isDark" class="size-5" aria-hidden="true" />
          <Moon v-else class="size-5" aria-hidden="true" />
        </button>
        <NuxtLink
          :to="visibleUser ? '/account' : '/login'"
          class="shell-icon-button"
          :aria-label="visibleUser ? t('shared.components_landing_mobile_landing_page.open_account') : t('shared.common.sign_in')"
        >
          <img
            v-if="visibleUser?.avatarUrl && !avatarFailed"
            :src="visibleUser.avatarUrl"
            alt=""
            class="size-8 rounded-full object-cover"
            referrerpolicy="no-referrer"
            @error="avatarFailed = true"
          >
          <UserRound v-else class="size-5" aria-hidden="true" />
        </NuxtLink>
      </div>
    </header>

    <section class="home-hero" aria-labelledby="home-title">
      <div class="home-hero-words">
        <h1 id="home-title" class="home-title"><span class="home-title-line">{{ t("catalog.shell.hero.title") }}</span></h1>
        <p class="home-lead">{{ t("shared.components_landing_hero_section.free_online_tools_for_everyday_work") }}</p>
        <div class="home-search" @pointerenter="mascot?.notice()" @focusin="mascot?.notice()"><ShellSearchField /></div>
        <div class="home-actions">
          <NuxtLink to="/tools" class="ui-button-primary" data-magnetic>{{ t("shared.components_landing_hero_section.view_all_tools") }}<ArrowRight class="size-4" aria-hidden="true" /></NuxtLink>
          <NuxtLink :to="hrefFor('/creator')" class="shell-secondary-button">{{ t("shared.home.feature_creator") }}</NuxtLink>
        </div>
      </div>
      <HeroMascot ref="mascot" class="home-hero-stage" :entrance="entrance" />
    </section>

    <section class="home-dock" aria-labelledby="home-dock-title">
      <h2 id="home-dock-title" class="section-heading">
        {{ isPersonal ? t("shared.home.your_tools") : t("shared.components_landing_hero_section.popular_tools") }}
      </h2>
      <ul class="mt-3 grid grid-cols-4 gap-y-1 sm:gap-3 lg:grid-cols-8">
        <li v-for="item in dockItems" :key="item.key" class="min-w-0">
          <NuxtLink :to="hrefFor(item.path)" class="home-tile home-lift shell-pressable" :data-item="item.key" @click="openItem(item)">
            <RevealToolIcon :name="item.icon" :app="item.kind === 'app'" size="lg" parade />
            <span class="home-tile-name tool-name">{{ item.name }}</span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section class="home-section" aria-labelledby="home-apps-title">
      <h2 id="home-apps-title" class="section-heading mb-[var(--heading-gap)]">{{ t("shared.home.apps_title") }}</h2>
      <ul class="home-panel grid grid-cols-4 gap-y-1 sm:gap-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <li v-for="app in apps" :key="app.key" class="min-w-0" data-rise>
          <NuxtLink :to="hrefFor(app.path)" class="home-tile home-app home-lift shell-pressable" :data-item="app.key" @click="openItem(app)">
            <RevealToolIcon :name="app.icon" app size="lg" parade />
            <span class="min-w-0 max-w-full sm:flex-1">
              <span class="home-tile-name tool-name">{{ app.name }}</span>
              <span class="mt-0.5 hidden truncate text-sm text-[var(--app-color-muted-text)] sm:block">{{ app.description }}</span>
            </span>
            <ArrowUpRight class="home-arrow" aria-hidden="true" />
          </NuxtLink>
        </li>
      </ul>
      <NuxtLink :to="hrefFor('/moments/create')" class="home-moment shell-pressable">
        <RevealToolIcon name="moment" app />
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">{{ t("shared.components_layout_product_navigation.create_a_moment") }}</span>
          <span class="mt-0.5 block text-sm text-[var(--app-color-muted-text)]">{{ t("shared.components_landing_mobile_landing_page.turn_photos_and_your_words_into_a_private_page") }}</span>
        </span>
        <ArrowRight class="size-5 shrink-0" aria-hidden="true" />
      </NuxtLink>
    </section>

    <section class="home-section" aria-labelledby="home-tools-title">
      <div class="flex items-center justify-between gap-3">
        <h2 id="home-tools-title" class="section-heading">{{ t("shared.components_tools_mobile_tools_directory.all_tools") }}</h2>
        <NuxtLink to="/tools" class="shell-text-button -mr-3 text-[var(--app-color-accent)]">{{ t("shared.common.view_all") }}</NuxtLink>
      </div>
      <div class="home-filters sidebar-scrollbar-hidden" role="group" :aria-label="t('shared.home.filter_tools')">
        <button
          v-for="filter in FILTERS"
          :key="filter.key"
          type="button"
          class="home-filter shell-pressable"
          :aria-pressed="activeFilter === filter.key"
          @click="activeFilter = filter.key"
        >
          {{ t(filter.labelKey) }}
        </button>
      </div>
      <!-- Hidden tools stay in the page, so search engines can still follow every link. -->
      <ul class="mt-3 grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        <li v-for="(tool, index) in tools" v-show="isToolVisible(tool.key, index)" :key="tool.key" class="home-tool" data-rise>
          <NuxtLink :to="hrefFor(tool.path)" class="home-tool-link home-lift shell-pressable" :data-item="tool.key" @click="openItem(tool)">
            <RevealToolIcon :name="tool.icon" />
            <span class="min-w-0 flex-1">
              <span class="tool-name block truncate font-semibold">{{ tool.name }}</span>
              <span class="block truncate text-sm text-[var(--app-color-muted-text)]">{{ tool.description }}</span>
            </span>
          </NuxtLink>
          <ToolFavoriteButton class="absolute right-3 top-1/2 -translate-y-1/2" :tool-key="tool.key" :tool-name="tool.name" />
        </li>
      </ul>
      <button v-if="canExpand" type="button" class="shell-secondary-button mt-4 w-full sm:mx-auto sm:flex sm:w-auto" @click="showAllTools = true">
        {{ t("shared.home.show_all_tools", { count: tools.length }) }}
        <ChevronDown class="size-4" aria-hidden="true" />
      </button>
    </section>

    <HomeShowcase class="home-section" />
    <HomeFarewell class="home-section" />
  </div>
</template>

<style scoped>
.home { position: relative; isolation: isolate; color: var(--app-color-text); }
/* A quiet dot grid behind the opening that fades out before the lists begin. */
.home::before { content: ""; position: absolute; inset: -2rem calc(50% - 50vw) auto; z-index: -1; height: 44rem; background: radial-gradient(circle, var(--app-color-border-strong) 1px, transparent 1.5px) center / 1.75rem 1.75rem; mask-image: radial-gradient(70% 90% at 65% 30%, #000, transparent); opacity: 0.22; pointer-events: none; }

.home-section { margin-top: var(--section-gap); }
.home-dock { margin-top: 1.5rem; }
.home-hero { display: flex; flex-direction: column-reverse; text-align: center; }
.home .home-title { --size-page: var(--size-hero); font-weight: var(--weight-hero) !important; line-height: var(--leading-hero); letter-spacing: var(--tracking-hero); text-wrap: balance; }
.home-title-line { display: block; }
.home-lead { margin-top: 0.5rem; color: var(--app-color-muted-text); }
.home-search { margin-top: 1.25rem; }
.home-actions { display: none; margin-top: 1.25rem; flex-wrap: wrap; gap: 0.75rem; }

/* The opening is plain CSS, so it runs, and ends visible, with or without JavaScript. Whole lines only: Khmer letters must never be split. */
.home-enter .home-title-line { animation: home-line 420ms var(--ease-out) 100ms both; }
.home-enter .home-lead { animation: home-up 400ms var(--ease-out) 300ms both; }
.home-enter .home-search { animation: home-open 420ms var(--ease-out) 340ms both; }
.home-enter .home-actions, .home-enter .home-dock { animation: home-up 420ms var(--ease-out) 580ms both; }
@keyframes home-line { from { clip-path: inset(-20% 0 100%); transform: translateY(40%); } to { clip-path: inset(-20% 0 -20%); transform: none; } }
@keyframes home-up { from { opacity: 0; transform: translateY(14px); } }
@keyframes home-open { from { opacity: 0; transform: scaleX(0.86); } }


.home-panel { border: 1px solid var(--app-color-border); border-radius: 1rem; background: var(--app-color-card-bg); box-shadow: var(--app-shadow-raised); padding: 0.5rem; }

.home-tile { display: flex; height: 100%; flex-direction: column; align-items: center; gap: 0.5rem; border-radius: 1.125rem; padding-block: 0.75rem; text-align: center; }
.home-lift { transition: transform var(--motion-component) var(--ease-out), background-color var(--motion-hover) ease, box-shadow var(--motion-component) ease; }
.home-arrow { display: none; }
@media (hover: hover) {
  .home-lift:hover { background: var(--app-color-hover); box-shadow: var(--app-shadow-raised); transform: translateY(-3px); }
}
[data-rise="wait"] { opacity: 0; transform: translateY(24px) scale(0.97); }
[data-rise="in"] { transition: opacity 520ms var(--ease-out) var(--rise-delay, 0ms), transform 520ms var(--ease-out) var(--rise-delay, 0ms); }
.home-tile-name { display: -webkit-box; max-width: 100%; overflow: hidden; font-size: 0.8125rem; font-weight: 500; line-height: 1.6; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }

/* The row is refilled with popular tools after loading; room for two lines keeps the page from moving. */
.home-dock .home-tile-name { min-height: 3.2em; }

.home-moment { display: flex; min-height: 4rem; align-items: center; gap: 0.875rem; margin-top: 0.75rem; border-radius: 1rem; background: var(--app-color-accent-soft); padding: 0.875rem 1.125rem; }

.home-filters { display: flex; gap: 0.5rem; margin: 0.75rem -1rem 0; overflow-x: auto; padding: 0.25rem 1rem; }
.home-filter { min-height: 2.75rem; flex: none; border: 1px solid var(--app-color-border); border-radius: 999px; background: var(--app-color-card-bg); padding-inline: 1rem; font-size: 0.875rem; font-weight: 500; }
.home-filter:hover { border-color: var(--app-color-border-strong); }
.home-filter[aria-pressed="true"] { border-color: var(--app-color-brand); background: var(--app-color-brand); color: var(--app-color-on-brand); }

.home-tool { position: relative; min-width: 0; }
.home-tool-link { display: flex; min-height: 4.25rem; align-items: center; gap: 0.875rem; border-radius: 1.125rem; padding: 0.625rem 3.5rem 0.625rem 0.625rem; }

@media (min-width: 640px) {
  .home-tile-name { font-size: 0.875rem; }
  .home-arrow { display: block; width: 1.125rem; height: 1.125rem; flex: none; color: var(--app-color-muted-text); opacity: 0; transform: translate(-6px, 6px); transition: opacity var(--motion-hover) ease, transform var(--motion-component) var(--ease-out); }
  .home-lift:is(:hover, :focus-visible) .home-arrow { opacity: 1; transform: none; }
  .home-app { flex-direction: row; gap: 0.875rem; padding: 0.75rem; text-align: left; }
  .home-app .home-tile-name { font-size: 1rem; font-weight: 600; }
  .home-filters { flex-wrap: wrap; margin-inline: 0; padding-inline: 0; }
}
@media (min-width: 1024px) {
  .home-hero { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); align-items: center; gap: 2rem; text-align: left; }
  .home-search { transform-origin: left; }
  .home-actions { display: flex; }
  .home-dock { margin-top: 2rem; }
}
@media (prefers-reduced-motion: reduce) {
  .home-enter :is(.home-title-line, .home-lead, .home-search, .home-actions, .home-dock), .home-enter .home-dock { animation: none; }
  .home-lift, .home-lift:hover, .home-arrow { transform: none; transition: none; }
}
</style>
