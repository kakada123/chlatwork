<script setup lang="ts">
import { ScanFace } from "lucide-vue-next";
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
/** A passkey is the default wherever the device has one; a password is the way for all others. */
const withPasskey = ref(vault.passkeysSupported.value);
const passphrase = ref("");
const repeated = ref("");
const busy = ref(false);
const mismatch = ref(false);
type Prepared = Awaited<ReturnType<typeof vault.prepareSetup>>;
const prepared = shallowRef<Prepared | null>(null);
const passkeyRefused = computed(
  () =>
    withPasskey.value &&
    (vault.failure.value === "PASSKEY_FAILED" || vault.failure.value === "PASSKEY_UNSUPPORTED"),
);

vault.failure.value = "";

function choose(passkey: boolean) {
  withPasskey.value = passkey;
  prepared.value = null;
  mismatch.value = false;
  vault.failure.value = "";
}

async function prepare() {
  mismatch.value = !withPasskey.value && passphrase.value !== repeated.value;
  if (mismatch.value || busy.value) return;
  busy.value = true;
  try {
    prepared.value = await vault.prepareSetup(
      withPasskey.value
        ? { passkeyLabel: t("tools.expenseVault.passkeyLabel") }
        : { passphrase: passphrase.value },
    );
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
      <p v-if="withPasskey" class="text-sm leading-6 text-slate-600 dark:text-white/65">
        {{ t("tools.expenseVault.setupPasskeyHint") }}
      </p>
      <template v-else>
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
      </template>
      <p v-if="mismatch || vault.failure.value" role="alert" class="vault-alert">
        {{ mismatch ? t("tools.expenseVault.passphraseMismatch") : message(vault.failure.value) }}
      </p>
      <button type="submit" :disabled="busy" class="vault-primary">
        <ScanFace v-if="withPasskey" class="size-5" aria-hidden="true" />
        {{ busy ? t("tools.expenseVault.working") : withPasskey ? t("tools.expenseVault.setupWithPasskey") : t("tools.expenseVault.continue") }}
      </button>
      <button v-if="withPasskey" type="button" :disabled="busy" class="vault-secondary w-full" @click="choose(false)">
        {{ t("tools.expenseVault.usePasswordInstead") }}
      </button>
      <button v-else-if="vault.passkeysSupported.value" type="button" :disabled="busy" class="vault-secondary w-full" @click="choose(true)">
        {{ t("tools.expenseVault.usePasskeyInstead") }}
      </button>
    </form>
    <VaultRecoveryKeyStep
      v-else
      :recovery-key="prepared.recoveryKey"
      :busy="busy"
      :submit-label="busy ? t('tools.expenseVault.working') : withPasskey ? t('tools.expenseVault.turnOnWithPasskey') : t('tools.expenseVault.encryptNow')"
      @confirmed="commit"
    >
      <p v-if="vault.failure.value" role="alert" class="vault-alert">{{ message(vault.failure.value) }}</p>
      <!-- Nothing was saved yet, so a device that refuses a passkey can still start over with a password. -->
      <button v-if="passkeyRefused" type="button" :disabled="busy" class="vault-secondary w-full" @click="choose(false)">
        {{ t("tools.expenseVault.usePasswordInstead") }}
      </button>
    </VaultRecoveryKeyStep>
  </VaultDialog>
</template>
