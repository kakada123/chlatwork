<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
const { isKhmer } = useLanguage();
import type { CommandPlatform } from "~/types/developer-command";

const { t } = useAppI18n();
defineProps<{ modelValue: "all" | CommandPlatform; counts: Record<CommandPlatform, number> }>();
const emit = defineEmits<{ "update:modelValue": [value: "all" | CommandPlatform] }>();
const platforms = [{ value: "all" }, { value: "macos" }, { value: "linux" }, { value: "windows" }] as const;
</script>

<template>
  <fieldset>
    <legend class="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/45">{{ t("tools.developerCommands.platform") }}</legend>
    <div class="inline-flex rounded-xl border border-slate-200 bg-white/80 p-1 dark:border-slate-700 dark:bg-slate-950/70">
      <button v-for="item in platforms" :key="item.value" type="button" class="rounded-lg px-3 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-35" :class="modelValue === item.value ? 'bg-slate-900 text-white shadow-sm dark:bg-cyan-500 dark:text-slate-950' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'" :disabled="item.value !== 'all' && counts[item.value] === 0" :aria-pressed="modelValue === item.value" @click="emit('update:modelValue', item.value)">{{ t(`tools.developerCommands.platforms.${item.value}`) }}<span v-if="item.value !== 'all'" class="ml-1 text-[12px] opacity-60">{{ counts[item.value] }}</span></button>
    </div>
  </fieldset>
</template>
