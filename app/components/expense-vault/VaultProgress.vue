<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import type { VaultActivity } from "~/composables/useExpenseVault";

const props = defineProps<{ activity: VaultActivity }>();
const { t } = useAppI18n();
const label = computed(() => {
  switch (props.activity.stage) {
    case "reading": return t("tools.expenseVault.stageReading");
    case "encrypting": return t("tools.expenseVault.stageEncrypting");
    case "verifying": return t("tools.expenseVault.stageVerifying");
    case "finishing": return t("tools.expenseVault.stageFinishing");
    case "rotating": return t("tools.expenseVault.stageRotating");
    default: return t("tools.expenseVault.stageOpening");
  }
});
const percent = computed(() =>
  props.activity.total
    ? Math.round((props.activity.done / props.activity.total) * 100)
    : null,
);
</script>

<template>
  <div role="status" class="space-y-2">
    <p class="flex justify-between gap-3 text-sm font-semibold">
      <span>{{ label }}</span>
      <span v-if="percent !== null" class="tabular-nums">{{ activity.done }} / {{ activity.total }}</span>
    </p>
    <div class="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" aria-hidden="true">
      <div
        class="h-full rounded-full bg-sky-600 transition-[width] dark:bg-cyan-200"
        :class="percent === null ? 'w-1/3 animate-pulse' : ''"
        :style="percent === null ? undefined : { width: `${percent}%` }"
      />
    </div>
    <p class="text-xs leading-5 text-slate-500 dark:text-white/50">{{ t("tools.expenseVault.safeToInterrupt") }}</p>
  </div>
</template>
