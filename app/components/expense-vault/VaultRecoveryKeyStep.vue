<script setup lang="ts">
import { Copy, Download } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";

/** Shows a new recovery key once, then makes the user prove it was saved before anything depends on it. */
const props = defineProps<{ recoveryKey: string; busy?: boolean; submitLabel: string }>();
const emit = defineEmits<{ confirmed: [] }>();
const { t } = useAppI18n();
const groups = computed(() => props.recoveryKey.split("-"));
const checking = ref(false);
const copied = ref(false);
const mismatch = ref(false);
const answers = ref(["", ""]);
// Asking for two unpredictable groups means a glance at the start or end is not enough.
const asked = ref<number[]>([]);

function startCheck() {
  const [first, second] = crypto.getRandomValues(new Uint32Array(2));
  const count = groups.value.length;
  const one = first! % count;
  const two = (one + 1 + (second! % (count - 1))) % count;
  asked.value = [one, two].sort((left, right) => left - right);
  answers.value = ["", ""];
  mismatch.value = false;
  checking.value = true;
}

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
}

function confirm() {
  mismatch.value = asked.value.some(
    (position, index) =>
      answers.value[index]!.trim().toUpperCase() !== groups.value[position],
  );
  if (!mismatch.value) emit("confirmed");
}
</script>

<template>
  <div v-if="!checking" class="space-y-4">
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
      <button type="button" class="vault-secondary" @click="copy">
        <Copy class="size-4" aria-hidden="true" />{{ copied ? t("tools.expenseVault.copied") : t("tools.expenseVault.copy") }}
      </button>
      <button type="button" class="vault-secondary" @click="download">
        <Download class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.download") }}
      </button>
    </div>
    <p class="rounded-xl bg-amber-50 px-3.5 py-3 text-sm leading-6 text-amber-900 dark:bg-amber-300/10 dark:text-amber-100">
      {{ t("tools.expenseVault.recoveryKeyWarning") }}
    </p>
    <button type="button" class="vault-primary" @click="startCheck">
      {{ t("tools.expenseVault.iSavedIt") }}
    </button>
  </div>

  <form v-else class="space-y-4" @submit.prevent="confirm">
    <p class="text-sm leading-6 text-slate-600 dark:text-white/65">
      {{ t("tools.expenseVault.confirmRecoveryKey") }}
    </p>
    <div class="grid grid-cols-2 gap-3">
      <label v-for="(position, index) in asked" :key="position" class="text-sm font-semibold">
        {{ t("tools.expenseVault.groupNumber", { number: position + 1 }) }}
        <input
          v-model="answers[index]"
          :data-recovery-group="position"
          :disabled="busy"
          maxlength="4"
          autocomplete="off"
          autocapitalize="characters"
          autocorrect="off"
          spellcheck="false"
          required
          class="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-base uppercase outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 disabled:opacity-50 dark:border-white/15 dark:bg-white/5"
        />
      </label>
    </div>
    <p v-if="mismatch" role="alert" class="vault-alert">{{ t("tools.expenseVault.groupMismatch") }}</p>
    <slot />
    <button type="submit" :disabled="busy" class="vault-primary">{{ submitLabel }}</button>
    <button type="button" :disabled="busy" class="vault-secondary w-full" @click="checking = false">
      {{ t("tools.expenseVault.showKeyAgain") }}
    </button>
  </form>
</template>
