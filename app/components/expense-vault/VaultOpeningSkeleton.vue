<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";

/**
 * Stands where the dashboard is about to appear while a trusted device reopens its expenses in the
 * background. It shows no amount and no lock: nothing is being asked of the user.
 */
const { t } = useAppI18n();
</script>

<template>
  <div class="flex w-full flex-col gap-5" role="status" aria-busy="true" data-vault-opening>
    <span class="sr-only">{{ t("tools.expenseVault.stageOpening") }}</span>
    <div class="h-10 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-white/[0.06]" aria-hidden="true" />
    <div class="grid gap-4 sm:grid-cols-3" aria-hidden="true">
      <div v-for="card in 3" :key="card" class="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-white/[0.06]" />
    </div>
    <div class="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 dark:bg-[#101214] dark:ring-white/[0.08]" aria-hidden="true">
      <div class="h-5 w-40 animate-pulse rounded-lg bg-slate-200/70 dark:bg-white/[0.06]" />
      <div v-for="row in 6" :key="row" class="h-11 animate-pulse rounded-xl bg-slate-100 dark:bg-white/[0.04]" />
    </div>
  </div>
</template>
