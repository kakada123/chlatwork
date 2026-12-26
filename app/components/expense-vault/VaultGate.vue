<script setup lang="ts">
import { LockKeyhole, ScanFace } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import { useExpenseVault } from "~/composables/useExpenseVault";
import { useVaultMessages } from "~/composables/useVaultMessages";
import VaultProgress from "./VaultProgress.vue";
import VaultSecretInput from "./VaultSecretInput.vue";
import VaultTrustDevice from "./VaultTrustDevice.vue";

/** Takes the dashboard's place whenever expenses cannot be shown, so nothing decrypted stays visible. */
const props = defineProps<{ protectedPage: boolean }>();
const emit = defineEmits<{ retry: [] }>();
const { t } = useAppI18n();
const vault = useExpenseVault();
const message = useVaultMessages();
type Mode = "unlock" | "recovery" | "erase";
const mode = ref<Mode>("unlock");
const passphrase = ref("");
const recoveryKey = ref("");
const nextPassphrase = ref("");
const repeated = ref("");
const eraseText = ref("");
const mismatch = ref(false);
const busy = ref(false);
const otherWays = ref(false);
/** Not translated, so the typed confirmation is the same word in every language. */
const ERASE_WORD = "ERASE";
const migrating = computed(() => vault.status.value === "migrating");
/** A reload usually reopens the vault by itself, so it should not claim to be locked first. */
const opening = computed(() => vault.status.value === "unknown" || vault.activity.value?.stage === "opening");
const withPasskey = computed(() => vault.passkeysSupported.value && vault.hasPasskey.value);
/** One tap comes first. Typing is for devices that cannot do that, or after it failed. */
const typing = computed(() => !withPasskey.value || otherWays.value);

function open(target: Mode) {
  mode.value = target;
  vault.failure.value = "";
  mismatch.value = false;
  passphrase.value = recoveryKey.value = nextPassphrase.value = repeated.value = eraseText.value = "";
}

async function attempt(work: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  mismatch.value = false;
  try {
    await work();
    open("unlock");
  } catch {
    // `failure` already explains it.
  } finally {
    busy.value = false;
  }
}

const unlock = () =>
  attempt(() => vault.unlock({ kind: "PASSPHRASE", value: passphrase.value }));

async function recover() {
  // The key alone opens the expenses. A new password is only for someone who forgot the old one,
  // and an interrupted setup has to finish before its password can be replaced.
  if (migrating.value || !nextPassphrase.value)
    return attempt(() => vault.unlock({ kind: "RECOVERY", value: recoveryKey.value }));
  mismatch.value = nextPassphrase.value !== repeated.value;
  if (!mismatch.value)
    await attempt(() => vault.recover(recoveryKey.value, nextPassphrase.value));
}

function erase() {
  if (eraseText.value.trim().toUpperCase() === ERASE_WORD) void attempt(vault.erase);
}
</script>

<template>
  <section class="mx-auto w-full max-w-md py-6 sm:py-12" aria-labelledby="vault-gate-title">
    <span class="tool-icon-tone tool-icon-tone-blue mx-auto grid size-14 place-items-center rounded-2xl">
      <LockKeyhole class="size-7" aria-hidden="true" />
    </span>
    <h1 id="vault-gate-title" class="mt-4 text-center text-2xl font-semibold tracking-tight">
      {{ vault.status.value === "changed" ? t("tools.expenseVault.changedTitle") : migrating ? t("tools.expenseVault.finishSetupTitle") : opening ? t("tools.expenseVault.openingTitle") : t("tools.expenseVault.lockedTitle") }}
    </h1>

    <div class="mt-5 space-y-4 rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 dark:bg-[#101214] dark:ring-white/[0.08] sm:p-6">
      <VaultProgress v-if="vault.activity.value" :activity="vault.activity.value" />

      <p v-else-if="vault.status.value === 'unknown'" role="status" class="text-center text-sm text-slate-500 dark:text-white/50">
        {{ t("tools.expenseVault.checking") }}
      </p>

      <template v-else-if="vault.status.value === 'error'">
        <p role="alert" class="vault-alert">{{ t("tools.expenseVault.statusUnavailable") }}</p>
        <button type="button" class="vault-primary" @click="emit('retry')">{{ t("tools.expenseVault.tryAgain") }}</button>
      </template>

      <template v-else-if="vault.status.value === 'changed'">
        <p role="alert" class="vault-alert">{{ t("tools.expenseVault.changedWarning") }}</p>
        <p v-if="vault.failure.value" role="alert" class="vault-alert">{{ message(vault.failure.value) }}</p>
        <button type="button" :disabled="busy" class="vault-primary" @click="emit('retry')">{{ t("tools.expenseVault.tryAgain") }}</button>
        <button type="button" :disabled="busy" class="vault-danger" @click="attempt(vault.acceptChangedVault)">
          {{ t("tools.expenseVault.acceptChanged") }}
        </button>
      </template>

      <p v-else-if="!props.protectedPage" role="status" class="text-sm leading-6 text-slate-600 dark:text-white/65">
        {{ t("tools.expenseVault.openingProtectedPage") }}
      </p>

      <template v-else-if="vault.failure.value === 'ROLLBACK'">
        <p role="alert" class="vault-alert">{{ message("ROLLBACK") }}</p>
        <button type="button" :disabled="busy" class="vault-danger" @click="attempt(vault.acceptServerCopy)">
          {{ t("tools.expenseVault.useServerCopy") }}
        </button>
        <button type="button" :disabled="busy" class="vault-secondary w-full" @click="vault.lock(); open('unlock')">
          {{ t("tools.expenseVault.keepLocked") }}
        </button>
      </template>

      <div v-else-if="mode === 'unlock'" class="space-y-4">
        <p class="text-sm leading-6 text-slate-600 dark:text-white/65">
          {{ migrating ? t("tools.expenseVault.finishSetupDescription") : withPasskey ? t("tools.expenseVault.lockedPasskeyDescription") : vault.hasPassphrase.value ? t("tools.expenseVault.lockedDescription") : t("tools.expenseVault.recoverDescription") }}
        </p>
        <button v-if="withPasskey" type="button" :disabled="busy" class="vault-primary" @click="attempt(vault.unlockWithPasskey)">
          <ScanFace class="size-5" aria-hidden="true" />{{ busy && !typing ? t("tools.expenseVault.working") : t("tools.expenseVault.unlockWithPasskey") }}
        </button>
        <form v-if="typing && vault.hasPassphrase.value" class="space-y-4" @submit.prevent="unlock">
          <VaultSecretInput
            v-model="passphrase"
            :label="t('tools.expenseVault.passphrase')"
            autocomplete="current-password"
            :disabled="busy"
          />
          <button type="submit" :disabled="busy" :class="withPasskey ? 'vault-secondary w-full' : 'vault-primary'">
            {{ busy ? t("tools.expenseVault.working") : migrating ? t("tools.expenseVault.continue") : t("tools.expenseVault.unlock") }}
          </button>
        </form>
        <p v-if="vault.failure.value" role="alert" class="vault-alert">{{ message(vault.failure.value) }}</p>
        <VaultTrustDevice :disabled="busy" />
        <button v-if="!typing" type="button" :disabled="busy" class="vault-secondary w-full" @click="otherWays = true">
          {{ t("tools.expenseVault.otherWays") }}
        </button>
        <button v-else type="button" :disabled="busy" :class="vault.hasPassphrase.value || withPasskey ? 'vault-secondary w-full' : 'vault-primary'" @click="open('recovery')">
          {{ t("tools.expenseVault.forgotPassphrase") }}
        </button>
        <button v-if="migrating" type="button" :disabled="busy" class="vault-secondary w-full" @click="attempt(vault.cancelMigration)">
          {{ t("tools.expenseVault.cancelSetup") }}
        </button>
      </div>

      <form v-else-if="mode === 'recovery'" class="space-y-4" @submit.prevent="recover">
        <p class="text-sm leading-6 text-slate-600 dark:text-white/65">
          {{ t("tools.expenseVault.recoverDescription") }}
        </p>
        <VaultSecretInput
          v-model="recoveryKey"
          :label="t('tools.expenseVault.recoveryKey')"
          autocomplete="off"
          :disabled="busy"
        />
        <details v-if="!migrating && vault.hasPassphrase.value" class="text-sm">
          <summary class="cursor-pointer py-1 font-semibold">{{ t("tools.expenseVault.newPassphraseOptional") }}</summary>
          <div class="mt-3 space-y-4">
            <VaultSecretInput
              v-model="nextPassphrase"
              :label="t('tools.expenseVault.newPassphrase')"
              :hint="t('tools.expenseVault.passphraseHint')"
              autocomplete="new-password"
              :required="false"
              :disabled="busy"
            />
            <VaultSecretInput
              v-model="repeated"
              :label="t('tools.expenseVault.repeatPassphrase')"
              autocomplete="new-password"
              :required="false"
              :disabled="busy"
            />
          </div>
        </details>
        <p v-if="mismatch || vault.failure.value" role="alert" class="vault-alert">
          {{ mismatch ? t("tools.expenseVault.passphraseMismatch") : message(vault.failure.value) }}
        </p>
        <VaultTrustDevice :disabled="busy" />
        <button type="submit" :disabled="busy" class="vault-primary">
          {{ busy ? t("tools.expenseVault.working") : t("tools.expenseVault.recover") }}
        </button>
        <button type="button" :disabled="busy" class="vault-secondary w-full" @click="open('unlock')">
          {{ t("tools.expenseVault.back") }}
        </button>
        <button
          v-if="!migrating"
          type="button"
          :disabled="busy"
          class="w-full py-2 text-sm font-semibold text-red-600 underline underline-offset-4 dark:text-red-300"
          @click="open('erase')"
        >
          {{ t("tools.expenseVault.lostBoth") }}
        </button>
      </form>

      <form v-else class="space-y-4" @submit.prevent="erase">
        <p class="vault-alert">{{ t("tools.expenseVault.eraseWarning") }}</p>
        <label class="block text-sm font-semibold">
          {{ t("tools.expenseVault.eraseConfirm", { word: ERASE_WORD }) }}
          <input
            v-model="eraseText"
            :disabled="busy"
            autocomplete="off"
            spellcheck="false"
            required
            class="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/30 dark:border-white/15 dark:bg-white/5"
          />
        </label>
        <p v-if="vault.failure.value" role="alert" class="vault-alert">{{ message(vault.failure.value) }}</p>
        <button type="submit" :disabled="busy || eraseText.trim().toUpperCase() !== ERASE_WORD" class="vault-danger">
          {{ t("tools.expenseVault.eraseNow") }}
        </button>
        <button type="button" :disabled="busy" class="vault-secondary w-full" @click="open('recovery')">
          {{ t("tools.expenseVault.back") }}
        </button>
      </form>
    </div>
  </section>
</template>
