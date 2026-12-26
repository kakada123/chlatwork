<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { useExpenseVault } from "~/composables/useExpenseVault";
import { useVaultDuration } from "~/composables/useVaultMessages";

/** One clear choice: does this device keep the expenses open after the browser closes? */
defineProps<{ disabled?: boolean }>();
const { t } = useAppI18n();
const vault = useExpenseVault();
const duration = useVaultDuration();
</script>

<template>
  <label class="flex items-start gap-3 text-sm leading-6">
    <input
      type="checkbox"
      :checked="vault.trusted.value"
      :disabled="disabled"
      class="mt-1 size-5 shrink-0 accent-sky-600"
      data-vault-trust
      @change="vault.setTrusted(($event.target as HTMLInputElement).checked)"
    />
    <span>
      <span class="font-semibold">{{ t("tools.expenseVault.trustDevice") }}</span>
      <span class="block text-xs leading-5 text-slate-500 dark:text-white/55">
        {{ vault.trusted.value ? t("tools.expenseVault.trustDeviceHint", { duration: duration(vault.autoLockMinutes.value) }) : t("tools.expenseVault.untrustedHint") }}
      </span>
    </span>
  </label>
</template>
