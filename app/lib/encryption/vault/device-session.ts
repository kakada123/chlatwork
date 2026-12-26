import { fromBase64 } from "../crypto/crypto.utils.ts";
import type { Bytes, WrappedKey } from "../crypto/crypto.types.ts";

/**
 * Keeps a vault open across reloads and page changes. Two halves are needed: the encrypted keys
 * saved here, and a secret in an HttpOnly cookie that the server only writes into the protected
 * Expense Tracker page. Scripts on other pages can read the first half but never the second, and
 * the server sees the second half but never the first.
 */
export type DeviceKeyStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * Where the encrypted keys wait between page loads. A trusted device keeps them after the browser
 * closes; any other device keeps them for this tab only, so a reload stays open but a closed tab
 * does not.
 */
export const deviceKeyStore = (trusted: boolean): DeviceKeyStore =>
  trusted ? localStorage : sessionStorage;

/** Sign-out and "stop trusting" must leave nothing behind, wherever the keys were kept. */
export function forgetDeviceSessions(namespace: string, ownerId: string) {
  for (const trusted of [true, false])
    try {
      new DeviceSession(namespace, ownerId, deviceKeyStore(trusted)).forget();
    } catch {
      // Storage can be unavailable in private modes; then there was nothing to forget.
    }
}

const keysItem = (namespace: string, ownerId: string) =>
  `chlatwork-vault-device:${namespace}:${ownerId}`;
const activityItem = (namespace: string, ownerId: string) =>
  `chlatwork-vault-activity:${namespace}:${ownerId}`;

export class DeviceSession {
  readonly #keys: string;
  readonly #activity: string;
  readonly #storage: DeviceKeyStore;

  constructor(namespace: string, ownerId: string, storage: DeviceKeyStore = localStorage) {
    this.#keys = keysItem(namespace, ownerId);
    this.#activity = activityItem(namespace, ownerId);
    this.#storage = storage;
  }

  /** Full storage only costs the convenience, so it must never stop the vault from opening. */
  save(keys: WrappedKey[], now = Date.now()) {
    if (!keys.length) return;
    try {
      this.#storage.setItem(this.#keys, JSON.stringify(keys));
      this.recordActivity(now);
    } catch {
      this.forget();
    }
  }

  /** Expired keys are deleted on sight, so a late visit cannot reopen the vault. */
  load(timeoutMs: number, now = Date.now()): WrappedKey[] | null {
    const stored = this.#storage.getItem(this.#keys);
    if (!stored) return null;
    if (now - this.lastActivity(now) < timeoutMs)
      try {
        const keys: unknown = JSON.parse(stored);
        if (Array.isArray(keys) && keys.length) return keys as WrappedKey[];
      } catch {
        // Unreadable keys are as good as none.
      }
    this.forget();
    return null;
  }

  forget() {
    this.#storage.removeItem(this.#keys);
    this.#storage.removeItem(this.#activity);
  }

  /** Shared by every tab, so using one tab keeps the others open. A future time is never trusted. */
  lastActivity(now = Date.now()) {
    const at = Number(this.#storage.getItem(this.#activity));
    return at > 0 && at <= now ? at : 0;
  }

  recordActivity(now = Date.now()) {
    try {
      this.#storage.setItem(this.#activity, String(now));
    } catch {
      // The tab still tracks its own activity.
    }
  }
}

let deviceSecret: Bytes | null | undefined;

/** Null outside the protected page, where the vault must not open at all. */
export function readDeviceSecret(): Bytes | null {
  if (deviceSecret === undefined) {
    const { dataset } = document.documentElement;
    deviceSecret = dataset.vaultDevice ? fromBase64(dataset.vaultDevice) : null;
    delete dataset.vaultDevice;
  }
  return deviceSecret;
}
