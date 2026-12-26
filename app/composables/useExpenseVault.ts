import { computed, ref, shallowRef } from "vue";
import workerUrl from "~/lib/encryption/crypto/argon2id.worker.ts?worker&url";
import {
  createWorkerRunner,
  useArgon2idRunner,
} from "~/lib/encryption/crypto/key-derivation.service";
import {
  VaultError,
  type VaultErrorCode,
} from "~/lib/encryption/crypto/crypto.types";
import { createIndexedDbCache } from "~/lib/encryption/synchronization/envelope-cache";
import { EncryptedSyncService } from "~/lib/encryption/synchronization/encrypted-sync.service";
import {
  DeviceSession,
  deviceKeyStore,
  forgetDeviceSessions,
  readDeviceSecret,
} from "~/lib/encryption/vault/device-session";
import {
  broadcastLock,
  DEFAULT_AUTO_LOCK_MINUTES,
  lockOptions,
  lockPreference,
  VaultLockService,
} from "~/lib/encryption/vault/vault-lock.service";
import {
  createPasskey,
  passkeyDomain,
  passkeysAvailable,
  readPasskey,
} from "~/lib/encryption/vault/passkey";
import {
  contradictsPin,
  readPin,
  writePin,
} from "~/lib/encryption/vault/vault-pin";
import {
  hasPassphrase,
  passkeyOf,
  VaultService,
  type RegisterPasskey,
  type VaultSecret,
} from "~/lib/encryption/vault/vault.service";
import type { VaultSession } from "~/lib/encryption/vault/vault.store";
import {
  httpStatus,
  type ExistingVault,
  type RemoteVault,
} from "~/lib/encryption/vault/vault.types";
import { EncryptedExpenseStore } from "~/lib/expense-vault/encrypted-expense-store";
import {
  serverExpenseStore,
  type ExpenseStore,
} from "~/lib/expense-vault/expense-store";
import { createExpenseVaultTransport } from "~/lib/expense-vault/expense-vault.transport";
import {
  decodeExpensePayload,
  EXPENSE_VAULT_NAMESPACE,
  type ExpensePayload,
} from "~/lib/expense-vault/expense-vault.codec";
import {
  migrateExpenses,
  type MigrationProgress,
} from "~/lib/expense-vault/expense-vault.migration";
import { restorePlaintext } from "~/lib/expense-vault/expense-vault.turn-off";
import { createDomainConfig } from "~/lib/product-domains";
import { SECURE_DOCUMENT_COOKIE } from "~/lib/secure-document";

export type ExpenseVaultStatus =
  | "unknown"
  | "error"
  | "none"
  /** The server contradicts what this device last opened. Nothing is read or written until the user decides. */
  | "changed"
  | "migrating"
  | "locked"
  | "unlocked";
export type VaultActivity =
  | MigrationProgress
  | { stage: "opening" | "rotating"; done: number; total: number };

const AUTO_LOCK_KEY = "chlatwork-expense-vault-auto-lock";
const TRUST_KEY = "chlatwork-expense-vault-trust";
const PASSKEY_OFFER_KEY = "chlatwork-expense-vault-passkey-offer";
/** An unanswered offer holds exportable keys, so it does not wait forever. */
const PASSKEY_OFFER_MS = 5 * 60_000;

// Deliberately not useState: Nuxt serializes that into the page. These live in one tab's memory and
// are only ever assigned in the browser, so the server never shares them between requests.
const status = ref<ExpenseVaultStatus>("unknown");
const setupEnabled = ref(false);
const activity = shallowRef<VaultActivity | null>(null);
const failure = ref<VaultErrorCode | "NETWORK" | "">("");
const autoLockMinutes = ref<number>(DEFAULT_AUTO_LOCK_MINUTES);
const trusted = ref(false);
const passkeysSupported = ref(false);
const passkeyOffered = ref(false);
type PasskeyOffer = Pick<
  Awaited<ReturnType<VaultService["unlockOfferingPasskey"]>>,
  "accept" | "discard"
>;
let passkeyOffer: PasskeyOffer | null = null;
let passkeyOfferTimer: ReturnType<typeof setTimeout> | undefined;
let ownerId = "";
// Reactive, because the lock screen offers a passkey only when this vault has one.
const current = shallowRef<ExistingVault | null>(null);
let session: VaultSession | null = null;
let sync: EncryptedSyncService<ExpensePayload> | null = null;
let store: ExpenseStore | null = null;
let autoLock: VaultLockService | null = null;
let beforeLock: (() => Promise<unknown>) | null = null;

const transport = createExpenseVaultTransport();
const service = () =>
  new VaultService(
    transport,
    { namespace: EXPENSE_VAULT_NAMESPACE, ownerId },
    undefined,
    readDeviceSecret(),
  );
const deviceSession = () =>
  new DeviceSession(EXPENSE_VAULT_NAMESPACE, ownerId, deviceKeyStore(trusted.value));
const forgetDevice = () => forgetDeviceSessions(EXPENSE_VAULT_NAMESPACE, ownerId);
const autoLockMs = () => autoLockMinutes.value * 60_000;

function withdrawPasskeyOffer() {
  clearTimeout(passkeyOfferTimer);
  passkeyOffer?.discard();
  passkeyOffer = null;
  passkeyOffered.value = false;
}

function readLockPreference() {
  const minutes = Number(localStorage.getItem(AUTO_LOCK_KEY)) || DEFAULT_AUTO_LOCK_MINUTES;
  // A person's own device stays open, like any app they are signed in to. Asking to unlock again
  // after a while is the optional app lock, which is remembered here once it was chosen.
  const preference = lockPreference(localStorage.getItem(TRUST_KEY) !== "0", minutes);
  trusted.value = preference.trusted;
  autoLockMinutes.value = preference.minutes;
}

function saveLockPreference(nextTrusted: boolean, minutes: number) {
  const preference = lockPreference(nextTrusted, minutes);
  const moved = preference.trusted !== trusted.value;
  // Before the switch, so the keys leave the place they were kept in until now.
  if (moved) forgetDevice();
  trusted.value = preference.trusted;
  autoLockMinutes.value = preference.minutes;
  localStorage.setItem(TRUST_KEY, preference.trusted ? "1" : "0");
  localStorage.setItem(AUTO_LOCK_KEY, String(preference.minutes));
  if (moved && session && status.value === "unlocked") deviceSession().save(session.deviceKeys);
}
let resuming: Promise<void> | null = null;

type TrustedTypes = {
  createPolicy(
    name: string,
    rules: { createScriptURL(url: string): string },
  ): { createScriptURL(url: string): string };
};
let trustedWorkerUrl: string | undefined;
function createArgon2idWorker() {
  if (!trustedWorkerUrl) {
    const { trustedTypes } = window as unknown as { trustedTypes?: TrustedTypes };
    // This policy can vouch for exactly one script, so it is useless to injected code.
    trustedWorkerUrl =
      trustedTypes
        ?.createPolicy("chlatwork-vault-worker", { createScriptURL: () => workerUrl })
        .createScriptURL(workerUrl) ?? workerUrl;
  }
  return new Worker(trustedWorkerUrl, { type: "module" });
}
if (import.meta.client) useArgon2idRunner(createWorkerRunner(createArgon2idWorker));

/** A hint for the next page load only. It says that a vault exists, never whether it is open. */
function rememberSecureDocument(enabled: boolean) {
  document.cookie = `${SECURE_DOCUMENT_COOKIE}=1; Path=/; SameSite=Lax; Max-Age=${enabled ? 31_536_000 : 0}${location.protocol === "https:" ? "; Secure" : ""}`;
}

function closeSession() {
  withdrawPasskeyOffer();
  autoLock?.stop();
  autoLock = null;
  session?.lock();
  session = sync = store = null;
}

/** Returns false when the answer needs the user's decision first. */
function adopt(remote: RemoteVault) {
  if (contradictsPin(readPin(EXPENSE_VAULT_NAMESPACE, ownerId), remote)) {
    closeSession();
    forgetDevice();
    current.value = null;
    status.value = "changed";
    return false;
  }
  if (remote.status === "NONE") {
    forgetDevice();
    current.value = null;
    setupEnabled.value = remote.setupEnabled;
    status.value = "none";
    rememberSecureDocument(false);
    return true;
  }
  current.value = remote;
  rememberSecureDocument(true);
  if (!session) status.value = remote.status === "ACTIVE" ? "locked" : "migrating";
  return true;
}

/** The user chose to leave the remembered vault, so its local traces go and other tabs lock. */
async function forgetVault() {
  closeSession();
  forgetDevice();
  broadcastLock(ownerId);
  writePin(EXPENSE_VAULT_NAMESPACE, ownerId, null);
  await createIndexedDbCache(`${EXPENSE_VAULT_NAMESPACE}:${ownerId}`).clear();
}

/** Also removes what a reload would reopen, in the same step, so a quick reload stays locked. */
function lock() {
  if (ownerId) forgetDevice();
  hideSession();
}

function hideSession() {
  if (!session) return;
  closeSession();
  activity.value = null;
  status.value = current.value?.status === "MIGRATING" ? "migrating" : "locked";
}

async function run<T>(work: () => Promise<T>): Promise<T> {
  failure.value = "";
  try {
    return await work();
  } catch (error) {
    failure.value = error instanceof VaultError ? error.code : "NETWORK";
    // The sign-in ended somewhere else, for example by signing out of another ChlatWork app.
    if (httpStatus(error) === 401) lock();
    throw error;
  }
}

/** These mean the open copy can no longer be trusted, so the vault closes and explains why. */
const CLOSING_ERRORS: VaultErrorCode[] = ["KEYS_CHANGED", "ROLLBACK", "TAMPERED"];
function closeOnUntrustedData(inner: ExpenseStore): ExpenseStore {
  const guard =
    <A extends unknown[], R>(call: (...input: A) => Promise<R>) =>
    async (...input: A) => {
      try {
        return await call(...input);
      } catch (error) {
        if (error instanceof VaultError && CLOSING_ERRORS.includes(error.code)) {
          failure.value = error.code;
          lock();
        }
        throw error;
      }
    };
  return {
    getProfile: guard(() => inner.getProfile()),
    saveProfile: guard((profile) => inner.saveProfile(profile)),
    getSummary: guard((range) => inner.getSummary(range)),
    getEntries: guard((range) => inner.getEntries(range)),
    saveEntries: guard((changes) => inner.saveEntries(changes)),
  };
}

async function openSession(next: VaultSession) {
  if (session !== next) closeSession();
  autoLock?.stop();
  session = next;
  store = null;
  // Closes the dashboard while records are opened or re-encrypted.
  status.value = current.value?.status === "MIGRATING" ? "migrating" : "locked";
  autoLock = new VaultLockService({
    ownerId,
    timeoutMs: autoLockMs,
    onLock: lock,
    // Looked up on each use, because trusting the device moves where activity is recorded.
    shared: {
      lastActivity: (now) => deviceSession().lastActivity(now),
      recordActivity: (now) => deviceSession().recordActivity(now),
    },
  });
  autoLock.start();
  try {
    if (current.value?.status === "MIGRATING") {
      current.value = await migrateExpenses({
        session: next,
        transport,
        onProgress: (progress) => (activity.value = progress),
      });
    }
    activity.value = { stage: "opening", done: 0, total: 0 };
    const opened = new EncryptedSyncService<ExpensePayload>({
      session: next,
      transport,
      cache: createIndexedDbCache(`${EXPENSE_VAULT_NAMESPACE}:${ownerId}`),
      decode: decodeExpensePayload,
    });
    sync = opened;
    await opened.open();
    if (next.rotating) await finishRotation(next, opened);
    const encrypted = new EncryptedExpenseStore(opened, ownerId, {
      load: () => $fetch("/api/expenses/quick-entry/settings"),
      saveCurrency: async (currency) => {
        const { enabled } = await $fetch<{ enabled: boolean }>(
          "/api/expenses/quick-entry/settings",
        );
        await $fetch("/api/expenses/quick-entry/settings", {
          method: "PUT",
          body: { enabled, currency },
        });
      },
    });
    // The vault may have been locked from another tab or by inactivity while it was opening.
    if (session !== next || next.locked) throw new VaultError("LOCKED");
    store = closeOnUntrustedData(encrypted);
    const { vaultId } = next.context;
    writePin(EXPENSE_VAULT_NAMESPACE, ownerId, { vaultId, keyVersion: next.keyVersion });
    // Clears a copy left where an earlier trust setting kept it.
    forgetDevice();
    deviceSession().save(next.deviceKeys);
    status.value = "unlocked";
  } catch (error) {
    // Keep the session for a rollback warning, so the user can choose the server copy knowingly.
    if (!(error instanceof VaultError)) hideSession();
    // A lost connection is not a reason to ask for the passphrase again after the next reload.
    else if (error.code !== "ROLLBACK") lock();
    throw error;
  } finally {
    activity.value = null;
  }
}

async function finishRotation(
  active: VaultSession,
  opened: EncryptedSyncService<ExpensePayload>,
) {
  await opened.reencrypt((done, total) => {
    activity.value = { stage: "rotating", done, total };
  });
  current.value = await service().retire(active);
}

/** Pending dashboard edits must be stored before the place they are stored in changes. */
async function flushPendingEdits() {
  if ((await beforeLock?.()) === false) throw new Error("Unsaved changes");
}

/** Continues where the last page left off, unless the vault was locked, changed, or left idle. */
async function resumeSession() {
  if (session || current.value?.status !== "ACTIVE" || !readDeviceSecret()) return;
  const saved = deviceSession().load(autoLockMs());
  if (!saved) return;
  // Shows progress instead of a lock screen that is about to disappear.
  activity.value = { stage: "opening", done: 0, total: 0 };
  let resumed: VaultSession;
  try {
    resumed = await service().resume(current.value, saved);
  } catch {
    // The lock screen is the right answer to keys that no longer fit; there is nothing to explain.
    forgetDevice();
    activity.value = null;
    return;
  }
  // The user may have locked, signed out, or unlocked while the keys were being read.
  const stale = session || resumed.context.ownerId !== ownerId;
  if (stale || !deviceSession().load(autoLockMs())) {
    resumed.lock();
    if (!session) activity.value = null;
    return;
  }
  await run(() => openSession(resumed));
}

async function refresh(userId: string) {
  if (ownerId !== userId) {
    closeSession();
    ownerId = userId;
    current.value = null;
    status.value = "unknown";
  }
  readLockPreference();
  passkeysSupported.value = await passkeysAvailable();
  try {
    adopt(await run(() => transport.getVault()));
    // The page and the quick-add button may both ask; only one may open the vault.
    resuming ??= resumeSession().finally(() => (resuming = null));
    await resuming;
  } catch (error) {
    // Never fall back to plaintext because the answer is missing: that could leak a vault owner's data.
    if (status.value === "unknown") status.value = "error";
    throw error;
  }
}

/**
 * Opens the vault. After a typed secret, on a device that could use a passkey for a vault that has
 * none, it also keeps what is needed to add one with a single tap.
 */
async function unlockWith(secret: VaultSecret) {
  if (!adopt(await transport.getVault()) || !current.value) return;
  const vault = current.value;
  const offering =
    secret.kind !== "PASSKEY" &&
    vault.status === "ACTIVE" &&
    passkeysSupported.value &&
    !passkeyOf(vault) &&
    !!readDeviceSecret() &&
    localStorage.getItem(PASSKEY_OFFER_KEY) !== "0";
  if (!offering) return openSession(await service().unlock(vault, secret));
  const { session: opened, ...offer } = await service().unlockOfferingPasskey(vault, secret);
  try {
    await openSession(opened);
  } catch (error) {
    offer.discard();
    throw error;
  }
  passkeyOffer = offer;
  passkeyOffered.value = true;
  passkeyOfferTimer = setTimeout(withdrawPasskeyOffer, PASSKEY_OFFER_MS);
}

export function useExpenseVault() {
  const domain = passkeyDomain(
    useRequestURL().hostname,
    createDomainConfig(useRuntimeConfig().public.domains).mainOrigin,
  );
  const registerPasskey =
    (label: string): RegisterPasskey =>
    (vaultId, salt) =>
      createPasskey(domain, vaultId, label, salt);
  /** Asks for Face ID, Touch ID or the screen lock, and returns the secret the passkey derives. */
  async function passkeyProof(): Promise<VaultSecret> {
    const known = current.value && passkeyOf(current.value);
    if (!known) throw new VaultError("PASSKEY_FAILED");
    const { secret } = await readPasskey(domain, known.credentialId, known.salt);
    return { kind: "PASSKEY", value: secret };
  }
  return {
    status: computed(() => status.value),
    setupEnabled: computed(() => setupEnabled.value),
    activity: computed(() => activity.value),
    failure,
    autoLockMinutes: computed(() => autoLockMinutes.value),
    trusted: computed(() => trusted.value),
    passkeysSupported: computed(() => passkeysSupported.value),
    passkeyOffered: computed(() => passkeyOffered.value),
    /**
     * True while the expenses are being reopened without anything to ask the user. The page shows
     * its own outline then, never a lock.
     */
    opening: computed(
      () =>
        !failure.value &&
        (status.value === "unknown" || activity.value?.stage === "opening"),
    ),
    refresh,

    /** The only way to read or write expenses. It fails closed while the vault state is uncertain. */
    store(): ExpenseStore {
      if (status.value === "none") return serverExpenseStore;
      if (status.value === "unlocked" && store) return store;
      throw new VaultError("LOCKED");
    },

    unlock: (secret: VaultSecret) => run(() => unlockWith(secret)),

    hasPasskey: computed(() => !!current.value && passkeyOf(current.value) !== null),
    /** False when only a passkey and the recovery key open this vault. */
    hasPassphrase: computed(() => !!current.value && hasPassphrase(current.value)),

    /** Asks for the passkey first: Safari only allows that right after the user's tap. */
    unlockWithPasskey: () => run(async () => unlockWith(await passkeyProof())),

    /** For settings that must know it is still the owner. Call it directly from the tap. */
    passkeyProof: () => run(passkeyProof),

    addPasskey: (proof: VaultSecret, label: string) =>
      run(async () => {
        current.value = await service().addPasskey(proof, registerPasskey(label));
      }),

    /** One tap after a typed unlock: nothing has to be entered again. */
    acceptPasskeyOffer: (label: string) =>
      run(async () => {
        if (!passkeyOffer) throw new VaultError("LOCKED");
        current.value = await passkeyOffer.accept(registerPasskey(label));
        withdrawPasskeyOffer();
      }),

    /** Remembered on this device, so the tracker does not ask on every unlock. */
    declinePasskeyOffer() {
      localStorage.setItem(PASSKEY_OFFER_KEY, "0");
      withdrawPasskeyOffer();
    },

    removePasskey: () =>
      run(async () => {
        current.value = await service().removePasskey();
      }),

    /**
     * Nothing is uploaded until `commit`, after the user saved the recovery key. Without a
     * password, `commit` asks this device for a passkey, so it must run directly from a tap.
     */
    prepareSetup: (access: { passphrase: string } | { passkeyLabel: string }) =>
      run(async () => {
        const prepared = await service().prepareCreate(
          "passphrase" in access ? access.passphrase : registerPasskey(access.passkeyLabel),
        );
        return {
          recoveryKey: prepared.recoveryKey,
          commit: () =>
            run(async () => {
              // First, while the tap that started this still allows a passkey prompt.
              await prepared.authorize();
              await flushPendingEdits();
              const created = await prepared.commit();
              adopt(created.vault);
              await openSession(created.session);
            }),
        };
      }),

    changePassphrase: (secret: VaultSecret, next: string) =>
      run(async () => {
        current.value = await service().changePassphrase(secret, next);
      }),

    prepareRecoveryKey: (proof: VaultSecret) =>
      run(async () => {
        const prepared = await service().prepareRecoveryKey(proof);
        return {
          recoveryKey: prepared.recoveryKey,
          commit: () =>
            run(async () => {
              current.value = await prepared.commit();
            }),
        };
      }),

    prepareRotation: (proof: VaultSecret) =>
      run(async () => {
        const prepared = await service().prepareRotation(proof);
        return {
          recoveryKey: prepared.recoveryKey,
          commit: () =>
            run(async () => {
              await flushPendingEdits();
              const rotated = await prepared.commit();
              current.value = rotated.vault;
              await openSession(rotated.session);
            }),
        };
      }),

    acceptServerCopy: () =>
      run(async () => {
        if (!session || !sync) throw new VaultError("LOCKED");
        await sync.discardLocalCopy();
        await openSession(session);
      }),

    cancelMigration: () =>
      run(async () => {
        if (!current.value) throw new VaultError("CONFLICT");
        const remote = await transport.erase(current.value.vaultId, "CANCEL_MIGRATION");
        await forgetVault();
        adopt(remote);
      }),

    erase: () =>
      run(async () => {
        if (!current.value) throw new VaultError("CONFLICT");
        const remote = await transport.erase(current.value.vaultId, "ERASE_ENCRYPTED_DATA");
        await forgetVault();
        adopt(remote);
      }),

    /**
     * Turns encryption off and keeps every entry. `proof` opens a session of its own, so the
     * records are read by what the user just confirmed with, whatever this tab still holds.
     */
    turnOff: (proof: VaultSecret) =>
      run(async () => {
        if (current.value?.status !== "ACTIVE") throw new VaultError("CONFLICT");
        const proven = await service().unlock(current.value, proof);
        let remote: RemoteVault;
        try {
          await flushPendingEdits();
          remote = await restorePlaintext({ session: proven, transport });
        } finally {
          proven.lock();
        }
        await forgetVault();
        adopt(remote);
      }),

    /** Only after the user confirms that they erased or restored the vault themselves. */
    acceptChangedVault: () =>
      run(async () => {
        const remote = await transport.getVault();
        await forgetVault();
        adopt(remote);
      }),

    /** Replaces a forgotten passphrase by proving possession of the recovery key. */
    recover: (recoveryKey: string, nextPassphrase: string) =>
      run(async () => {
        if (!adopt(await transport.getVault())) return;
        current.value = await service().changePassphrase(
          { kind: "RECOVERY", value: recoveryKey },
          nextPassphrase,
        );
        await unlockWith({ kind: "PASSPHRASE", value: nextPassphrase });
      }),

    /** Manual lock saves pending edits first, then locks every tab of this account. */
    async lockNow() {
      await beforeLock?.().catch(() => undefined);
      autoLock?.broadcast();
      lock();
    },
    lock,

    onBeforeLock(handler: (() => Promise<unknown>) | null) {
      beforeLock = handler;
    },

    /** Trusting keeps the vault open after the browser closes; see `deviceKeyStore`. */
    setTrusted(next: boolean) {
      saveLockPreference(next, autoLockMinutes.value);
    },

    setAutoLockMinutes(minutes: number) {
      if (lockOptions(trusted.value).some((option) => option === minutes))
        saveLockPreference(trusted.value, minutes);
    },
  };
}
