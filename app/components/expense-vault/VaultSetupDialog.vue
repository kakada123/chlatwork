<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { useExpenseVault } from "~/composables/useExpenseVault";
import { useVaultMessages } from "~/composables/useVaultMessages";
import VaultDialog from "./VaultDialog.vue";
import VaultRecoveryKeyStep from "./VaultRecoveryKeyStep.vue";
import VaultSecretInput from "./VaultSecretInput.vue";

const emit = defineEmits<{ close: [] }>();
const { t } = useAppI18n();
const vault = useExpenseVault();
const message = useVaultMessages();
const passphrase = ref("");
const repeated = ref("");
const understood = ref(false);
const busy = ref(false);
const mismatch = ref(false);
type Prepared = Awaited<ReturnType<typeof vault.prepareSetup>>;
const prepared = shallowRef<Prepared | null>(null);

vault.failure.value = "";

async function prepare() {
  mismatch.value = passphrase.value !== repeated.value;
  if (mismatch.value || busy.value) return;
  busy.value = true;
  try {
    prepared.value = await vault.prepareSetup(passphrase.value);
    passphrase.value = repeated.value = "";
  } catch {
    // `failure` already explains it.
  } finally {
    busy.value = false;
  }
}

async function commit() {
  if (!prepared.value || busy.value) return;
  busy.value = true;
  try {
    // The page swaps to the progress screen as soon as the vault exists, which unmounts this dialog.
    await prepared.value.commit();
    emit("close");
  } catch {
    // `failure` already explains it, here or on the screen that continues an interrupted setup.
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <VaultDialog
    :title="prepared ? t('tools.expenseVault.saveRecoveryKey') : t('tools.expenseVault.setupTitle')"
    :description="prepared ? undefined : t('tools.expenseVault.setupDescription')"
    :busy="busy"
    @close="emit('close')"
  >
    <form v-if="!prepared" class="space-y-4" @submit.prevent="prepare">
      <ul class="list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-600 dark:text-white/65">
        <li>{{ t("tools.expenseVault.setupPointPrivate") }}</li>
        <li>{{ t("tools.expenseVault.setupPointMove") }}</li>
        <li>{{ t("tools.expenseVault.setupPointTelegram") }}</li>
        <li class="font-semibold text-slate-950 dark:text-white">{{ t("tools.expenseVault.setupPointRecovery") }}</li>
      </ul>
      <VaultSecretInput
        v-model="passphrase"
        :label="t('tools.expenseVault.passphrase')"
        :hint="t('tools.expenseVault.passphraseHint')"
        autocomplete="new-password"
        :disabled="busy"
      />
      <VaultSecretInput
        v-model="repeated"
        :label="t('tools.expenseVault.repeatPassphrase')"
        autocomplete="new-password"
        :disabled="busy"
      />
      <label class="flex items-start gap-3 text-sm leading-6">
        <input v-model="understood" type="checkbox" required :disabled="busy" class="mt-1 size-5 shrink-0 accent-sky-600" />
        <span>{{ t("tools.expenseVault.understandNoRecovery") }}</span>
      </label>
      <p v-if="mismatch || vault.failure.value" role="alert" class="vault-alert">
        {{ mismatch ? t("tools.expenseVault.passphraseMismatch") : message(vault.failure.value) }}
      </p>
      <button type="submit" :disabled="busy || !understood" class="vault-primary">
        {{ busy ? t("tools.expenseVault.working") : t("tools.expenseVault.continue") }}
      </button>
    </form>
    <VaultRecoveryKeyStep
      v-else
      :recovery-key="prepared.recoveryKey"
      :busy="busy"
      :submit-label="busy ? t('tools.expenseVault.working') : t('tools.expenseVault.encryptNow')"
      @confirmed="commit"
    >
      <p v-if="vault.failure.value" role="alert" class="vault-alert">{{ message(vault.failure.value) }}</p>
    </VaultRecoveryKeyStep>
  </VaultDialog>
</template>
