<script setup lang="ts">
import { Copy, Download } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";

/**
 * Shows a new recovery key once. Nothing may depend on the key before the user has taken a copy,
 * so the last step stays closed until they downloaded it, copied it, or said they wrote it down.
 */
const props = defineProps<{ recoveryKey: string; busy?: boolean; submitLabel: string }>();
const emit = defineEmits<{ confirmed: [] }>();
const { t } = useAppI18n();
const groups = computed(() => props.recoveryKey.split("-"));
const copied = ref(false);
const downloaded = ref(false);
const byHand = ref(false);
const saved = computed(() => copied.value || downloaded.value || byHand.value);

async function copy() {
  try {
    await navigator.clipboard.writeText(props.recoveryKey);
    copied.value = true;
  } catch {
    copied.value = false;
  }
}

function download() {
  const text = `${t("tools.expenseVault.recoveryFileTitle")}\n\n${props.recoveryKey}\n\n${t("tools.expenseVault.recoveryKeyWarning")}\n`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "chlatwork-recovery-key.txt";
  link.click();
  URL.revokeObjectURL(url);
  downloaded.value = true;
}
</script>

<template>
  <div class="space-y-4">
    <p class="text-sm leading-6 text-slate-600 dark:text-white/65">
      {{ t("tools.expenseVault.recoveryKeyIntro") }}
    </p>
    <ol
      class="grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl bg-slate-50 p-4 font-mono text-base font-semibold dark:bg-white/5 min-[420px]:grid-cols-3 sm:grid-cols-4"
      :aria-label="t('tools.expenseVault.recoveryKey')"
      data-recovery-key
    >
      <li v-for="(group, index) in groups" :key="index" class="flex items-baseline gap-2">
        <span class="w-5 text-right text-[12px] font-medium text-slate-400 dark:text-white/40">{{ index + 1 }}</span>
        <span class="select-all tracking-wider">{{ group }}</span>
      </li>
    </ol>
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="vault-secondary" :disabled="busy" @click="download">
        <Download class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.download") }}
      </button>
      <button type="button" class="vault-secondary" :disabled="busy" @click="copy">
        <Copy class="size-4" aria-hidden="true" />{{ copied ? t("tools.expenseVault.copied") : t("tools.expenseVault.copy") }}
      </button>
    </div>
    <p class="rounded-xl bg-amber-50 px-3.5 py-3 text-sm leading-6 text-amber-900 dark:bg-amber-300/10 dark:text-amber-100">
      {{ t("tools.expenseVault.recoveryKeyWarning") }}
    </p>
    <label class="flex items-center gap-3 text-sm font-semibold">
      <input v-model="byHand" type="checkbox" :disabled="busy" class="size-5 shrink-0 accent-sky-600" />
      {{ t("tools.expenseVault.savedByHand") }}
    </label>
    <slot />
    <p v-if="!saved" class="text-xs leading-5 text-slate-500 dark:text-white/55">
      {{ t("tools.expenseVault.saveKeyFirst") }}
    </p>
    <!-- A plain click handler: the next step may ask for a passkey, which needs this very tap. -->
    <button type="button" :disabled="busy || !saved" class="vault-primary" @click="emit('confirmed')">
      {{ submitLabel }}
    </button>
  </div>
</template>
