<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import {
  findToolDirectoryCategoryBySlug,
  getToolsForDirectoryCategory,
} from "~/data/tool-categories";
import ToolDirectoryCard from "~/components/tools/ToolDirectoryCard.vue";

const { t } = useAppI18n();

const { isKhmer, localizeDirectoryCategory, localizeTool } = useLanguage();
const route = useRoute();
const { websiteEnabled } = useFeatureAvailability();
const siteUrl = "https://chlatwork.com";
const categorySlug = computed(() => String(route.params.categorySlug ?? ""));
const category = computed(() =>
  findToolDirectoryCategoryBySlug(categorySlug.value),
);
const localizedCategory = computed(() =>
  category.value ? localizeDirectoryCategory(category.value) : null,
);
const tools = computed(() =>
  category.value
    ? getToolsForDirectoryCategory(category.value)
        .filter((tool) => websiteEnabled(tool.key))
        .map(localizeTool)
    : [],
);
const pageTitle = computed(() =>
  localizedCategory.value
    ? `${localizedCategory.value.title} - ChlatWork`
    : t("tools.categorySlug.toolsChlatWork"),
);
const pageDescription = computed(() => localizedCategory.value?.description ?? "");
const canonicalUrl = computed(() =>
  category.value ? `${siteUrl}${category.value.path}` : `${siteUrl}/tools`,
);

watchEffect(() => {
  if (!category.value) {
    throw createError({
      statusCode: 404,
      statusMessage: "Tool category not found",
    });
  }
});

useSeoMeta({
  title: pageTitle,
  description: pageDescription,
  ogTitle: pageTitle,
  ogDescription: pageDescription,
  ogType: "website",
  ogUrl: canonicalUrl,
  twitterCard: "summary_large_image",
  twitterTitle: pageTitle,
  twitterDescription: pageDescription,
});

useHead(() => ({
  link: [{ rel: "canonical", href: canonicalUrl.value }],
  script: [
    {
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: t("tools.categorySlug.tools"),
            item: `${siteUrl}/tools`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: localizedCategory.value?.title ?? (t("tools.categorySlug.toolCategory")),
            item: canonicalUrl.value,
          },
        ],
      }),
    },
  ],
}));
</script>

<template>
  <main v-if="localizedCategory" class="mx-auto w-full max-w-[1200px] space-y-8">
    <header class="space-y-3 border-b border-slate-200 pb-5 dark:border-white/10">
      <NuxtLink
        to="/tools"
        class="hidden text-sm font-semibold text-sky-700 hover:text-sky-900 dark:text-cyan-300 dark:hover:text-cyan-200 sm:inline-flex"
      >
        {{ t("tools.categorySlug.allTools") }}
      </NuxtLink>

      <div class="space-y-2">
        <h1 class="text-3xl font-semibold text-slate-950 dark:text-white sm:text-4xl">
          {{ localizedCategory.title }}
        </h1>
        <p class="max-w-3xl text-sm text-slate-500 dark:text-white/55">
          {{ localizedCategory.intro }}
        </p>
      </div>
    </header>

    <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <li
        v-for="tool in tools"
        :key="tool.key"
        class="h-full"
      >
        <ToolDirectoryCard :tool-key="tool.key" :name="tool.name" :route="tool.route" />
      </li>
    </ul>
  </main>
</template>
