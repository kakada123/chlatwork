<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { findStarterGuideByPath } from "~/data/guides";
import { getStarterGuideKm } from "~/data/starter-guides-km";

const { t } = useAppI18n();

const { isKhmer } = useLanguage();
const route = useRoute();
const siteUrl = "https://chlatwork.com";
const guide = computed(() => findStarterGuideByPath(route.path));
const guideKm = computed(() =>
  guide.value ? getStarterGuideKm(guide.value.slug) : null,
);
const metaTitle = computed(() => isKhmer.value ? guideKm.value?.metaTitle ?? guideKm.value?.title ?? t("shared.guides.fallback_title") : guide.value?.metaTitle ?? t("shared.guides.fallback_title"));
const metaDescription = computed(() => isKhmer.value ? guideKm.value?.metaDescription ?? guideKm.value?.summary ?? "" : guide.value?.metaDescription ?? "");
const canonicalUrl = computed(() =>
  guide.value ? `${siteUrl}${guide.value.path}` : `${siteUrl}/guides`,
);

watchEffect(() => {
  if (!guide.value) {
    throw createError({
      statusCode: 404,
      statusMessage: t("shared.pages_guides_guide_slug.guide_not_found"),
    });
  }
});

useSeoMeta({
  title: metaTitle,
  description: metaDescription,
  ogTitle: metaTitle,
  ogDescription: metaDescription,
  ogType: "article",
  ogUrl: canonicalUrl,
  ogImage: `${siteUrl}/og-home.png?v=20261104`,
  twitterCard: "summary_large_image",
  twitterTitle: metaTitle,
  twitterDescription: metaDescription,
  twitterImage: `${siteUrl}/og-home.png?v=20261104`,
});

useHead(() => {
  const currentGuide = guide.value;

  if (!currentGuide) {
    return {};
  }

  return {
    link: [{ rel: "canonical", href: canonicalUrl.value }],
    meta: [
      {
        name: "keywords",
        content: currentGuide.keywords.join(", "),
      },
    ],
    script: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Article",
              headline: isKhmer.value ? guideKm.value?.title ?? currentGuide.title : currentGuide.title,
              description: metaDescription.value,
              url: canonicalUrl.value,
              mainEntityOfPage: canonicalUrl.value,
              publisher: {
                "@type": "Organization",
                name: "ChlatWork",
                url: siteUrl,
              },
            },
            {
              "@type": "FAQPage",
              mainEntity: (isKhmer.value ? guideKm.value?.faqs ?? currentGuide.faqs : currentGuide.faqs).map((faq) => ({
                "@type": "Question",
                name: faq.question,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: faq.answer,
                },
              })),
            },
          ],
        }),
      },
    ],
  };
});
</script>

<template>
  <main
    v-if="guide"
    class="mx-auto w-full max-w-[920px] space-y-8 text-slate-950 dark:text-white"
  >
    <header class="space-y-4">
      <NuxtLink
        to="/guides"
        class="inline-flex text-sm font-semibold text-sky-700 hover:text-sky-900 dark:text-cyan-300 dark:hover:text-cyan-100"
      >
        {{ t("shared.pages_guides_guide_slug.all_guides") }}
      </NuxtLink>
      <div class="space-y-3">
        <p class="text-xs font-semibold uppercase text-sky-700 dark:text-cyan-300">
          {{ t("shared.pages_guides_guide_slug.chlat_work_guide") }}
        </p>
        <h1 class="text-3xl font-semibold leading-tight sm:text-5xl">
          {{ isKhmer && guideKm ? guideKm.title : guide.title }}
        </h1>
        <p class="text-base leading-7 text-slate-600 dark:text-white/65">
          {{ isKhmer && guideKm ? guideKm.summary : guide.summary }}
        </p>
      </div>
      <div class="flex flex-wrap gap-3">
        <NuxtLink
          :to="guide.primaryTool.path"
          class="inline-flex h-11 items-center justify-center rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-sky-700 dark:bg-white dark:text-slate-950 dark:hover:bg-cyan-100"
        >
          {{ t("shared.components_landing_mobile_home_tool_card.open", { toolName: isKhmer && guideKm ? guideKm.primaryToolLabel : guide.primaryTool.label }) }}
        </NuxtLink>
        <NuxtLink
          to="/tools"
          class="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:border-sky-200 hover:text-sky-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-white/75 dark:hover:border-cyan-300/40 dark:hover:text-cyan-200"
        >
          {{ t("shared.pages_guides_guide_slug.browse_tools") }}
        </NuxtLink>
      </div>
    </header>

    <section
      class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.06]"
    >
      <h2 class="text-2xl font-semibold">{{ t("shared.pages_guides_guide_slug.steps") }}</h2>
      <ol class="mt-4 space-y-3">
        <li
          v-for="(step, index) in (isKhmer && guideKm ? guideKm.steps : guide.steps)"
          :key="step"
          class="flex gap-3 text-sm leading-6 text-slate-600 dark:text-white/65"
        >
          <span
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
          >
            {{ index + 1 }}
          </span>
          <span class="pt-0.5">{{ step }}</span>
        </li>
      </ol>
    </section>

    <article class="space-y-8">
      <section
        v-for="section in (isKhmer && guideKm ? guideKm.sections : guide.sections)"
        :key="section.heading"
        class="space-y-3"
      >
        <h2 class="text-2xl font-semibold">{{ section.heading }}</h2>
        <p
          v-for="paragraph in section.paragraphs"
          :key="paragraph"
          class="text-sm leading-7 text-slate-600 dark:text-white/65"
        >
          {{ paragraph }}
        </p>
        <ul
          v-if="section.bullets?.length"
          class="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600 dark:text-white/65"
        >
          <li v-for="bullet in section.bullets" :key="bullet">
            {{ bullet }}
          </li>
        </ul>
      </section>
    </article>

    <section
      class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.06]"
    >
      <h2 class="text-2xl font-semibold">{{ t("shared.pages_guides_guide_slug.examples") }}</h2>
      <ul class="mt-4 space-y-3">
        <li
          v-for="example in (isKhmer && guideKm ? guideKm.examples : guide.examples)"
          :key="example"
          class="flex gap-3 text-sm leading-6 text-slate-600 dark:text-white/65"
        >
          <span class="mt-2 h-2 w-2 shrink-0 rounded-full bg-sky-500" />
          <span>{{ example }}</span>
        </li>
      </ul>
    </section>

    <section
      class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.06]"
    >
      <h2 class="text-2xl font-semibold">{{ t("shared.components_tools_tool_content_layout.faq") }}</h2>
      <div class="mt-4 space-y-3">
        <details
          v-for="faq in (isKhmer && guideKm ? guideKm.faqs : guide.faqs)"
          :key="faq.question"
          class="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.05]"
        >
          <summary class="cursor-pointer text-sm font-semibold">
            {{ faq.question }}
          </summary>
          <p class="mt-2 text-sm leading-6 text-slate-600 dark:text-white/65">
            {{ faq.answer }}
          </p>
        </details>
      </div>
    </section>

    <section class="space-y-3">
      <h2 class="text-2xl font-semibold">{{ t("shared.components_tools_tool_content_layout.related_tools") }}</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <NuxtLink
          v-for="tool in guide.relatedTools"
          :key="tool.path"
          :to="tool.path"
          class="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:border-sky-200 hover:text-sky-700 hover:shadow-md dark:border-white/10 dark:bg-white/[0.06] dark:text-white/75 dark:hover:bg-white/[0.10] dark:hover:text-cyan-200"
        >
          {{ tool.label }}
        </NuxtLink>
      </div>
    </section>
  </main>
</template>
