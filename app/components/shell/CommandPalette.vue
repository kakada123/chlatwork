<script setup lang="ts">
import { CornerDownLeft, Search, X } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import { useProductCopy } from "~/composables/useProductCopy";
import IconTile from "~/components/icons/IconTile.vue";
import { DEFAULT_TOOL_KEYS, type CatalogItem } from "~/lib/app-catalog";
import type { SitePageResult } from "~/lib/site-search";
import { rankSearch } from "~/lib/tool-search";

type Option = {
  key: string;
  icon: string;
  app: boolean;
  title: string;
  description: string;
  href: string;
  label?: string;
  toolKey?: string;
};

const { t } = useAppI18n();
const { locale, localizeDirectoryCategory } = useLanguage();
const { productText } = useProductCopy();
const { websiteEnabled, creatorEnabled } = useFeatureAvailability();
const { items, findByToolKey, hrefFor } = useAppCatalog();
const { recentToolKeys, recordOpen } = useRecentTools();
const { close } = useShellOverlay();

const dialog = ref<HTMLDialogElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);
const query = ref("");
const selectedIndex = ref(0);
const siteSearch = shallowRef<typeof import("~/lib/site-search") | null>(null);
const hasQuery = computed(() => query.value.trim().length > 0);

function toOption(item: CatalogItem): Option {
  return {
    key: item.key,
    icon: item.icon,
    app: item.kind === "app",
    title: item.name,
    description: item.description,
    href: hrefFor(item.path),
    toolKey: item.toolKey,
  };
}

const recentItems = computed(() => recentToolKeys.value.flatMap((key) => findByToolKey(key) ?? []).slice(0, 6));
const suggestedItems = computed(() => DEFAULT_TOOL_KEYS.flatMap((key) => findByToolKey(key) ?? []).slice(0, 6));
const matches = computed(() => {
  const byKey = new Map(items.value.map((item) => [item.key, item]));
  return rankSearch(items.value.map((item) => item.search), query.value, {
    recentKeys: recentItems.value.map((item) => item.key),
  }).map(({ key }) => byKey.get(key)!);
});
const pageMatches = computed<SitePageResult[]>(() => hasQuery.value && siteSearch.value
  ? siteSearch.value.searchSitePages(query.value, {
      locale: locale.value, t, productText, localizeDirectoryCategory, websiteEnabled, creatorEnabled,
    }, matches.value.length ? 5 : 8)
  : []);
const nothingFound = computed(() => hasQuery.value && !matches.value.length && !pageMatches.value.length);

const groups = computed(() => {
  if (!hasQuery.value) {
    return recentItems.value.length
      ? [{ title: t("shared.search_palette.recent"), options: recentItems.value.map(toOption) }]
      : [{ title: t("shared.search_palette.suggested"), options: suggestedItems.value.map(toOption) }];
  }
  if (nothingFound.value) return [{ title: "", options: suggestedItems.value.slice(0, 4).map(toOption) }];
  return [
    { title: t("shared.search_palette.results"), options: matches.value.map(toOption) },
    {
      title: t("shared.search_palette.more"),
      options: pageMatches.value.map((page) => ({
        key: page.key, icon: "page", app: false, title: page.title, description: page.description, href: hrefFor(page.path), label: page.label,
      })),
    },
  ].filter((group) => group.options.length);
});
const options = computed<Option[]>(() => groups.value.flatMap((group) => group.options));
const optionIndex = (option: Option) => options.value.indexOf(option);
const optionId = (index: number) => `command-option-${index}`;

watch(query, () => {
  selectedIndex.value = 0;
  if (list.value) list.value.scrollTop = 0;
  // Guides and posts are a separate download, needed only by people who actually search.
  if (hasQuery.value && !siteSearch.value) {
    void import("~/lib/site-search").then((module) => { siteSearch.value = module; }).catch(() => undefined);
  }
});

function select(index: number) {
  const total = options.value.length;
  if (!total) return;
  selectedIndex.value = (index + total) % total;
  void nextTick(() => document.getElementById(optionId(selectedIndex.value))?.scrollIntoView({ block: "nearest" }));
}

function handleKeydown(event: KeyboardEvent) {
  // Khmer and other input methods use these keys while a word is being composed.
  if (event.isComposing) return;
  if (event.key === "ArrowDown") select(selectedIndex.value + 1);
  else if (event.key === "ArrowUp") select(selectedIndex.value - 1);
  else if (event.key === "Enter") document.getElementById(optionId(selectedIndex.value))?.click();
  else return;
  event.preventDefault();
}

function handleOpen(option: Option, event: MouseEvent) {
  recordOpen(option.toolKey);
  if (!event.metaKey && !event.ctrlKey && !event.shiftKey) dialog.value?.close();
}

function clear() {
  query.value = "";
  input.value?.focus();
}

onMounted(() => {
  dialog.value?.showModal();
  input.value?.focus();
});
// Closing before removal hands focus back to whatever opened the window.
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="shell-dialog command-palette"
      :aria-label="t('shared.search_palette.title')"
      @close="close"
      @click.self="dialog?.close()"
    >
      <div class="command-palette-body">
        <div class="flex shrink-0 items-center gap-3 border-b border-[var(--app-color-border)] px-4 pt-[env(safe-area-inset-top)] sm:pt-0">
          <Search class="size-5 shrink-0 text-[var(--app-color-accent)]" aria-hidden="true" />
          <input
            ref="input"
            v-model="query"
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="command-palette-results"
            :aria-activedescendant="options.length ? optionId(selectedIndex) : undefined"
            :aria-label="t('shared.search_palette.title')"
            :placeholder="t('shared.search_palette.placeholder')"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            enterkeyhint="go"
            class="command-palette-input h-16 min-w-0 flex-1 bg-transparent text-lg outline-none"
            @keydown="handleKeydown"
          >
          <button v-if="query" type="button" class="shell-text-button" @click="clear">{{ t("shared.common.clear") }}</button>
          <button type="button" class="shell-icon-button -mr-2" :aria-label="t('shared.common.close')" @click="dialog?.close()">
            <X class="size-5" aria-hidden="true" />
          </button>
        </div>

        <p class="sr-only" role="status">
          {{ hasQuery && !nothingFound ? t("shared.search_palette.result_count", { count: options.length }) : "" }}
        </p>
        <div v-if="nothingFound" class="px-5 pb-1 pt-6" role="status">
          <p class="text-base font-semibold">{{ t("shared.search_palette.empty", { query: query.trim() }) }}</p>
          <p class="mt-1 text-sm text-[var(--app-color-muted-text)]">{{ t("shared.search_palette.empty_help") }}</p>
        </div>

        <div
          id="command-palette-results"
          ref="list"
          role="listbox"
          :aria-label="t('shared.search_palette.title')"
          class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <div v-for="(group, groupIndex) in groups" :key="groupIndex" role="group" :aria-label="group.title || undefined">
            <p v-if="group.title" class="px-3 pb-1.5 pt-3 text-[13px] font-semibold text-[var(--app-color-muted-text)]" aria-hidden="true">{{ group.title }}</p>
            <NuxtLink
              v-for="option in group.options"
              :id="optionId(optionIndex(option))"
              :key="option.key"
              :to="option.href"
              role="option"
              tabindex="-1"
              :aria-selected="optionIndex(option) === selectedIndex"
              class="command-option"
              @pointermove="selectedIndex = optionIndex(option)"
              @click="handleOpen(option, $event)"
            >
              <IconTile :name="option.icon" :app="option.app" size="sm" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[15px] font-semibold">{{ option.title }}</span>
                <span class="block truncate text-[13px] text-[var(--app-color-muted-text)]">{{ option.description }}</span>
              </span>
              <span v-if="option.label" class="shrink-0 text-xs text-[var(--app-color-muted-text)]">{{ option.label }}</span>
              <CornerDownLeft class="command-option-enter size-4 shrink-0" aria-hidden="true" />
            </NuxtLink>
          </div>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
