<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { useLanguage } from "~/composables/useLanguage";
import { downloadBlob, formatFileSize } from "~/lib/pdf-tools";

const { t } = useAppI18n();

const { isKhmer } = useLanguage();

const props = defineProps<{
  results: Array<{
    name: string;
    blob: Blob;
    url: string;
    pageNumber?: number;
  }>;
}>();
</script>

<template>
  <section
    v-if="props.results.length"
    class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.06]"
  >
    <div class="mb-3 flex items-center justify-between gap-3">
      <h2 class="text-sm font-semibold text-slate-950 dark:text-white">{{ t("tools.pdf.result") }}</h2>
      <span class="text-xs text-slate-500 dark:text-white/50">
        {{ t("tools.pdf.fileReady", { resultsLength: props.results.length, resultsLengthS: props.results.length === 1 ? "" : "s" }) }}
      </span>
    </div>

    <div class="grid gap-2">
      <div
        v-for="result in props.results"
        :key="result.url"
        class="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.05]"
      >
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-semibold text-slate-900 dark:text-white">
            {{ result.name }}
          </span>
          <span class="text-xs text-slate-500 dark:text-white/50">
            {{ formatFileSize(result.blob.size) }}
          </span>
        </span>

        <button
          type="button"
          class="h-11 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 hover:text-white dark:bg-slate-950 dark:text-white dark:ring-1 dark:ring-white/15 dark:hover:bg-slate-800 dark:hover:text-white"
          @click="downloadBlob(result.blob, result.name)"
        >
          {{ t("tools.pdf.download") }}
        </button>
      </div>
    </div>
  </section>
</template>
