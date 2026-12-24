<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { BookOpen, TerminalSquare } from "lucide-vue-next";
import { DEVELOPER_COMMANDS, DEVELOPER_COMMAND_CATEGORIES } from "~/data/developer-commands";
import { DEVELOPER_GUIDES } from "~/data/developer-guides";

const { t } = useAppI18n();

const { isKhmer } = useLanguage();
const { websiteEnabled } = useFeatureAvailability();
</script>

<template>
  <section class="py-12" aria-labelledby="developer-platform-title">
    <div class="flex items-center justify-between gap-3">
      <h2 id="developer-platform-title" class="text-xl font-semibold tracking-tight text-slate-950 dark:text-white">{{ t("shared.components_landing_landing_developer_section.helpful_guides") }}</h2>
    </div>
    <div class="mt-4 grid gap-3 sm:grid-cols-2">
      <NuxtLink
        v-if="websiteEnabled('developer-commands')"
        to="/developer-commands"
        class="group flex min-h-24 items-center gap-4 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-4 transition-colors hover:border-sky-400 hover:from-sky-100 hover:to-cyan-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:border-cyan-300/20 dark:from-cyan-400/10 dark:to-white/[0.04] dark:hover:border-cyan-300/40 dark:hover:from-cyan-400/15 dark:hover:to-white/[0.07]"
      >
        <span class="tool-icon-tone tool-icon-tone-blue grid size-10 shrink-0 place-items-center rounded-xl">
          <TerminalSquare class="h-5 w-5" aria-hidden="true" />
        </span>
        <span class="min-w-0">
          <span class="block font-semibold text-slate-950 dark:text-white">{{ t("shared.components_landing_landing_developer_section.command_hub") }}</span>
          <span class="mt-1 block text-sm leading-5 text-slate-600 dark:text-white/60">
            {{ DEVELOPER_COMMANDS.length }} {{ t("shared.components_landing_landing_developer_section.commands") }}
            {{ DEVELOPER_COMMAND_CATEGORIES.length }} {{ t("shared.components_landing_landing_developer_section.categories") }}
          </span>
        </span>
      </NuxtLink>
      <NuxtLink
        to="/developer-guides"
        class="group flex min-h-24 items-center gap-4 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-4 transition-colors hover:border-sky-400 hover:from-sky-100 hover:to-fuchsia-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:border-sky-300/20 dark:from-sky-400/10 dark:to-white/[0.04] dark:hover:border-sky-300/40 dark:hover:from-sky-400/15 dark:hover:to-white/[0.07]"
      >
        <span class="tool-icon-tone tool-icon-tone-violet grid size-10 shrink-0 place-items-center rounded-xl">
          <BookOpen class="h-5 w-5" aria-hidden="true" />
        </span>
        <span class="min-w-0">
          <span class="block font-semibold text-slate-950 dark:text-white">{{ t("shared.components_landing_landing_developer_section.production_guides") }}</span>
          <span class="mt-1 block text-sm leading-5 text-slate-600 dark:text-white/60">
            {{ DEVELOPER_GUIDES.length }} {{ t("shared.components_landing_landing_developer_section.practical_guides") }}
          </span>
        </span>
      </NuxtLink>
    </div>
  </section>
</template>
