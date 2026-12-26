<script setup lang="ts">
import { KeyRound, LifeBuoy, LockOpen, RefreshCw, ScanFace } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import { useExpenseVault } from "~/composables/useExpenseVault";
import { useVaultDuration, useVaultMessages } from "~/composables/useVaultMessages";
import { lockOptions } from "~/lib/encryption/vault/vault-lock.service";
import type { VaultSecret } from "~/lib/encryption/vault/vault.service";
import VaultDialog from "./VaultDialog.vue";
import VaultRecoveryKeyStep from "./VaultRecoveryKeyStep.vue";
import VaultSecretInput from "./VaultSecretInput.vue";

type View = "menu" | "passphrase" | "recovery" | "rotate" | "passkey" | "off";
const emit = defineEmits<{ close: [] }>();
const { t } = useAppI18n();
const vault = useExpenseVault();
const message = useVaultMessages();
const duration = useVaultDuration();
const view = ref<View>("menu");
const current = ref("");
const recoveryKey = ref("");
/** For someone whose passkey is gone and who has no password: the recovery key proves ownership too. */
const byRecoveryKey = ref(false);
const next = ref("");
const repeated = ref("");
const busy = ref(false);
const mismatch = ref(false);
const done = ref("");
const prepared = shallowRef<{ recoveryKey: string; commit(): Promise<void> } | null>(null);
/**
 * A change to the keys needs proof that it is still the owner: one tap where that is possible. Not
 * when the passkey itself is being set up again, which is for a passkey that no longer works.
 */
const byPasskey = computed(
  () => vault.passkeysSupported.value && vault.hasPasskey.value && view.value !== "passkey",
);
const typesPassword = computed(() => vault.hasPassphrase.value && !byRecoveryKey.value);
/** Replacing every key keeps the way in that was proven, and the recovery key is replaced by it. */
const mayUseRecoveryKey = computed(() => view.value !== "rotate" && !byRecoveryKey.value);

const title = computed(() => {
  if (prepared.value) return t("tools.expenseVault.saveRecoveryKey");
  if (view.value === "passphrase")
    return vault.hasPassphrase.value
      ? t("tools.expenseVault.changePassphrase")
      : t("tools.expenseVault.addPassphrase");
  if (view.value === "recovery") return t("tools.expenseVault.newRecoveryKey");
  if (view.value === "rotate") return t("tools.expenseVault.rotateKeys");
  if (view.value === "passkey") return t("tools.expenseVault.addPasskey");
  if (view.value === "off") return t("tools.expenseVault.turnOff");
  return t("tools.expenseVault.settingsTitle");
});
const description = computed(() => {
  if (prepared.value) return undefined;
  if (view.value === "recovery") return t("tools.expenseVault.newRecoveryKeyDescription");
  if (view.value === "rotate") return t("tools.expenseVault.rotateKeysDescription");
  if (view.value === "passphrase")
    return vault.hasPassphrase.value
      ? t("tools.expenseVault.changePassphraseDescription")
      : t("tools.expenseVault.addPassphraseDescription");
  if (view.value === "passkey") return t("tools.expenseVault.addPasskeyDescription");
  if (view.value === "off") return t("tools.expenseVault.turnOffDescription");
  return t("tools.expenseVault.settingsDescription");
});

function open(target: View) {
  view.value = target;
  vault.failure.value = "";
  done.value = current.value = recoveryKey.value = next.value = repeated.value = "";
  byRecoveryKey.value = false;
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

/** `proof` is asked for first, because a passkey prompt has to follow the tap directly. */
const submit = (proof: () => VaultSecret | Promise<VaultSecret>) =>
  attempt(async () => {
    if (view.value === "passphrase") {
      mismatch.value = next.value !== repeated.value;
      if (mismatch.value) return;
      await vault.changePassphrase(await proof(), next.value);
      open("menu");
      done.value = t("tools.expenseVault.passphraseChanged");
      return;
    }
    if (view.value === "off") {
      await vault.turnOff(await proof());
      // The expenses are ordinary again, so there is nothing left here to set.
      emit("close");
      return;
    }
    if (view.value === "passkey") {
      await vault.addPasskey(await proof(), t("tools.expenseVault.passkeyLabel"));
      open("menu");
      done.value = t("tools.expenseVault.passkeyAdded");
      return;
    }
    prepared.value =
      view.value === "recovery"
        ? await vault.prepareRecoveryKey(await proof())
        : await vault.prepareRotation(await proof());
    current.value = "";
  });

const withPasskey = () => submit(vault.passkeyProof);
/** Enter in a vault without a password has nothing typed to prove, so it asks the device. */
const withPassword = () =>
  byRecoveryKey.value
    ? submit(() => ({ kind: "RECOVERY", value: recoveryKey.value }))
    : vault.hasPassphrase.value && current.value
      ? submit(() => ({ kind: "PASSPHRASE", value: current.value }))
      : byPasskey.value
        ? withPasskey()
        : undefined;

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
      <!-- A real lock has to drop the keys this device kept, so app lock and trust are one switch. -->
      <label class="flex items-start gap-3 text-sm leading-6">
        <input
          type="checkbox"
          :checked="!vault.trusted.value"
          :disabled="busy"
          class="mt-1 size-5 shrink-0 accent-sky-600"
          data-vault-app-lock
          @change="vault.setTrusted(!($event.target as HTMLInputElement).checked)"
        />
        <span>
          <span class="font-semibold">{{ t("tools.expenseVault.appLock") }}</span>
          <span class="block text-xs leading-5 text-slate-500 dark:text-white/55">{{ t("tools.expenseVault.appLockHint") }}</span>
        </span>
      </label>
      <label class="flex items-center justify-between gap-4 text-sm font-semibold">
        {{ vault.trusted.value ? t("tools.expenseVault.stayUnlockedFor") : t("tools.expenseVault.autoLock") }}
        <select
          :value="vault.autoLockMinutes.value"
          class="h-11 rounded-xl bg-slate-100 px-3 text-sm font-semibold dark:bg-white/10"
          @change="vault.setAutoLockMinutes(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="minutes in lockOptions(vault.trusted.value)" :key="minutes" :value="minutes">
            {{ duration(minutes) }}
          </option>
        </select>
      </label>
      <p v-if="vault.failure.value" role="alert" class="vault-alert">{{ message(vault.failure.value) }}</p>
      <div class="grid gap-2">
        <!-- A vault without a password keeps its passkey: the recovery key is not a daily way in. -->
        <button v-if="vault.hasPasskey.value && vault.hasPassphrase.value" type="button" :disabled="busy" class="vault-secondary !justify-start" @click="removePasskey">
          <ScanFace class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.removePasskey") }}
        </button>
        <button v-if="vault.passkeysSupported.value" type="button" class="vault-secondary !justify-start" @click="open('passkey')">
          <ScanFace class="size-4" aria-hidden="true" />{{ vault.hasPasskey.value ? t("tools.expenseVault.resetPasskey") : t("tools.expenseVault.addPasskey") }}
        </button>
        <button type="button" class="vault-secondary !justify-start" @click="open('passphrase')">
          <KeyRound class="size-4" aria-hidden="true" />{{ vault.hasPassphrase.value ? t("tools.expenseVault.changePassphrase") : t("tools.expenseVault.addPassphrase") }}
        </button>
        <button type="button" class="vault-secondary !justify-start" @click="open('recovery')">
          <LifeBuoy class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.newRecoveryKey") }}
        </button>
      </div>
      <details class="text-sm">
        <summary class="cursor-pointer py-1 font-semibold text-slate-500 dark:text-white/55">{{ t("tools.expenseVault.advanced") }}</summary>
        <button type="button" class="vault-secondary mt-2 w-full !justify-start" @click="open('rotate')">
          <RefreshCw class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.rotateKeys") }}
        </button>
        <button type="button" class="vault-secondary mt-2 w-full !justify-start" data-vault-turn-off @click="open('off')">
          <LockOpen class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.turnOff") }}
        </button>
      </details>
    </div>

    <form v-else class="space-y-4" @submit.prevent="withPassword">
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
      <VaultSecretInput
        v-if="byRecoveryKey"
        v-model="recoveryKey"
        :label="t('tools.expenseVault.recoveryKey')"
        autocomplete="off"
        :disabled="busy"
      />
      <p v-else-if="!vault.hasPassphrase.value" class="text-sm leading-6 text-slate-600 dark:text-white/65">
        {{ t("tools.expenseVault.confirmDescription") }}
      </p>
      <VaultSecretInput
        v-else
        v-model="current"
        :label="t('tools.expenseVault.currentPassphrase')"
        autocomplete="current-password"
        :required="!byPasskey"
        :disabled="busy"
      />
      <p v-if="mismatch || vault.failure.value" role="alert" class="vault-alert">
        {{ mismatch ? t("tools.expenseVault.passphraseMismatch") : message(vault.failure.value) }}
      </p>
      <button v-if="typesPassword || byRecoveryKey" type="submit" :disabled="busy || !(byRecoveryKey ? recoveryKey : current)" class="vault-primary">
        {{ busy ? t("tools.expenseVault.working") : view === "off" ? t("tools.expenseVault.turnOffNow") : t("tools.expenseVault.continue") }}
      </button>
      <!-- Not a submit button: its own tap has to reach the passkey prompt. -->
      <button
        v-if="byPasskey && !byRecoveryKey"
        type="button"
        :disabled="busy || (view === 'passphrase' && (!next || !repeated))"
        :class="typesPassword ? 'vault-secondary w-full' : 'vault-primary'"
        @click="withPasskey"
      >
        <ScanFace class="size-5" aria-hidden="true" />{{ t("tools.expenseVault.confirmWithPasskey") }}
      </button>
      <button v-if="mayUseRecoveryKey" type="button" :disabled="busy" class="vault-secondary w-full" @click="byRecoveryKey = true; vault.failure.value = ''">
        {{ t("tools.expenseVault.useRecoveryKeyInstead") }}
      </button>
      <button type="button" :disabled="busy" class="vault-secondary w-full" @click="open('menu')">
        {{ t("tools.expenseVault.back") }}
      </button>
    </form>
  </VaultDialog>
</template>
