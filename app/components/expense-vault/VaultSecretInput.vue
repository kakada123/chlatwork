<script setup lang="ts">
import { Eye, EyeOff } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";

withDefaults(
  defineProps<{
    label: string;
    autocomplete: "current-password" | "new-password" | "off";
    hint?: string;
    disabled?: boolean;
    required?: boolean;
  }>(),
  { hint: undefined, required: true },
);
const value = defineModel<string>({ required: true });
const { t } = useAppI18n();
const visible = ref(false);
const inputId = useId();
</script>

<template>
  <div>
    <label :for="inputId" class="block text-sm font-semibold">{{ label }}</label>
    <div class="relative mt-1.5">
      <input
        :id="inputId"
        v-model="value"
        :type="visible ? 'text' : 'password'"
        :autocomplete="autocomplete"
        :aria-describedby="hint ? `${inputId}-hint` : undefined"
        :disabled="disabled"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        :required="required"
        class="h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 pr-12 text-base outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:focus:border-cyan-200 dark:focus:ring-cyan-200/30"
      />
      <button
        type="button"
        :aria-label="visible ? t('tools.expenseVault.hide') : t('tools.expenseVault.show')"
        :aria-pressed="visible"
        class="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-500 dark:text-white/50"
        @click="visible = !visible"
      >
        <EyeOff v-if="visible" class="size-5" aria-hidden="true" />
        <Eye v-else class="size-5" aria-hidden="true" />
      </button>
    </div>
    <p v-if="hint" :id="`${inputId}-hint`" class="mt-1.5 text-xs leading-5 text-slate-500 dark:text-white/50">
      {{ hint }}
    </p>
  </div>
</template>
