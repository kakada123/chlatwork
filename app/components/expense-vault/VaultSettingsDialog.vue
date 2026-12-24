<script setup lang="ts">
import { KeyRound, LifeBuoy, RefreshCw, ScanFace } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import { useExpenseVault } from "~/composables/useExpenseVault";
import { useVaultMessages } from "~/composables/useVaultMessages";
import { passkeysAvailable } from "~/lib/encryption/vault/passkey";
import { AUTO_LOCK_MINUTES } from "~/lib/encryption/vault/vault-lock.service";
import VaultDialog from "./VaultDialog.vue";
import VaultRecoveryKeyStep from "./VaultRecoveryKeyStep.vue";
import VaultSecretInput from "./VaultSecretInput.vue";

type View = "menu" | "passphrase" | "recovery" | "rotate" | "passkey";
const emit = defineEmits<{ close: [] }>();
const { t } = useAppI18n();
const vault = useExpenseVault();
const message = useVaultMessages();
const view = ref<View>("menu");
const current = ref("");
const next = ref("");
const repeated = ref("");
const busy = ref(false);
const passkeys = ref(false);
onMounted(async () => (passkeys.value = await passkeysAvailable()));
const mismatch = ref(false);
const done = ref("");
const prepared = shallowRef<{ recoveryKey: string; commit(): Promise<void> } | null>(null);

const title = computed(() => {
  if (prepared.value) return t("tools.expenseVault.saveRecoveryKey");
  if (view.value === "passphrase") return t("tools.expenseVault.changePassphrase");
  if (view.value === "recovery") return t("tools.expenseVault.newRecoveryKey");
  if (view.value === "rotate") return t("tools.expenseVault.rotateKeys");
  if (view.value === "passkey") return t("tools.expenseVault.addPasskey");
  return t("tools.expenseVault.settingsTitle");
});
const description = computed(() => {
  if (prepared.value) return undefined;
  if (view.value === "recovery") return t("tools.expenseVault.newRecoveryKeyDescription");
  if (view.value === "rotate") return t("tools.expenseVault.rotateKeysDescription");
  if (view.value === "passphrase") return t("tools.expenseVault.changePassphraseDescription");
  if (view.value === "passkey") return t("tools.expenseVault.addPasskeyDescription");
  return t("tools.expenseVault.settingsDescription");
});

function open(target: View) {
  view.value = target;
  vault.failure.value = "";
  done.value = current.value = next.value = repeated.value = "";
  mismatch.value = false;
  prepared.value = null;
}
open("menu");

async function attempt(work: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  try {
    await work();
  } catch {
    // `failure` already explains it.
  } finally {
    busy.value = false;
  }
}

const submit = () =>
  attempt(async () => {
    if (view.value === "passphrase") {
      mismatch.value = next.value !== repeated.value;
      if (mismatch.value) return;
      await vault.changePassphrase({ kind: "PASSPHRASE", value: current.value }, next.value);
      open("menu");
      done.value = t("tools.expenseVault.passphraseChanged");
      return;
    }
    if (view.value === "passkey") {
      await vault.addPasskey(current.value, t("tools.expenseVault.passkeyLabel"));
      open("menu");
      done.value = t("tools.expenseVault.passkeyAdded");
      return;
    }
    prepared.value =
      view.value === "recovery"
        ? await vault.prepareRecoveryKey(current.value)
        : await vault.prepareRotation(current.value);
    current.value = "";
  });

const removePasskey = () =>
  attempt(async () => {
    open("menu");
    await vault.removePasskey();
    done.value = t("tools.expenseVault.passkeyRemoved");
  });

const commit = () =>
  attempt(async () => {
    await prepared.value!.commit();
    const rotated = view.value === "rotate";
    open("menu");
    done.value = rotated
      ? t("tools.expenseVault.keysRotated")
      : t("tools.expenseVault.recoveryKeyReplaced");
  });
</script>

<template>
  <VaultDialog :title="title" :description="description" :busy="busy" @close="emit('close')">
    <VaultRecoveryKeyStep
      v-if="prepared"
      :recovery-key="prepared.recoveryKey"
      :busy="busy"
      :submit-label="busy ? t('tools.expenseVault.working') : t('tools.expenseVault.useNewKey')"
      @confirmed="commit"
    >
      <p v-if="vault.failure.value" role="alert" class="vault-alert">{{ message(vault.failure.value) }}</p>
    </VaultRecoveryKeyStep>

    <div v-else-if="view === 'menu'" class="space-y-4">
      <p
        v-if="done"
        role="status"
        class="rounded-xl bg-emerald-50 px-3.5 py-3 text-sm font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"
      >
        {{ done }}
      </p>
      <label class="flex items-center justify-between gap-4 text-sm font-semibold">
        {{ t("tools.expenseVault.autoLock") }}
        <select
          :value="vault.autoLockMinutes.value"
          class="h-11 rounded-xl bg-slate-100 px-3 text-sm font-semibold dark:bg-white/10"
          @change="vault.setAutoLockMinutes(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="minutes in AUTO_LOCK_MINUTES" :key="minutes" :value="minutes">
            {{ minutes === 1_440 ? t("tools.expenseVault.oneDay") : minutes === 10_080 ? t("tools.expenseVault.sevenDays") : t("tools.expenseVault.minutes", { minutes }) }}
          </option>
        </select>
      </label>
      <p v-if="vault.failure.value" role="alert" class="vault-alert">{{ message(vault.failure.value) }}</p>
      <div class="grid gap-2">
        <button v-if="vault.hasPasskey.value" type="button" :disabled="busy" class="vault-secondary !justify-start" @click="removePasskey">
          <ScanFace class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.removePasskey") }}
        </button>
        <button v-else-if="passkeys" type="button" class="vault-secondary !justify-start" @click="open('passkey')">
          <ScanFace class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.addPasskey") }}
        </button>
        <button type="button" class="vault-secondary !justify-start" @click="open('passphrase')">
          <KeyRound class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.changePassphrase") }}
        </button>
        <button type="button" class="vault-secondary !justify-start" @click="open('recovery')">
          <LifeBuoy class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.newRecoveryKey") }}
        </button>
        <button type="button" class="vault-secondary !justify-start" @click="open('rotate')">
          <RefreshCw class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.rotateKeys") }}
        </button>
      </div>
    </div>

    <form v-else class="space-y-4" @submit.prevent="submit">
      <VaultSecretInput
        v-model="current"
        :label="t('tools.expenseVault.currentPassphrase')"
        autocomplete="current-password"
        :disabled="busy"
      />
      <template v-if="view === 'passphrase'">
        <VaultSecretInput
          v-model="next"
          :label="t('tools.expenseVault.newPassphrase')"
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
        {{ busy ? t("tools.expenseVault.working") : t("tools.expenseVault.continue") }}
      </button>
      <button type="button" :disabled="busy" class="vault-secondary w-full" @click="open('menu')">
        {{ t("tools.expenseVault.back") }}
      </button>
    </form>
  </VaultDialog>
</template>
