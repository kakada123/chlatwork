import { VaultError, type VaultContext, type WrappedKey } from "../crypto/crypto.types.ts";
import type { Keyring } from "../crypto/key-management.service.ts";

/**
 * The unlocked half of a vault: non-extractable keys, in memory, for one document. The keys are
 * never written to storage; only `deviceKeys`, which are encrypted, may outlive the page.
 */
export class VaultSession {
  readonly context: VaultContext;
  readonly keyVersion: number;
  #keyring: Keyring | null;
  readonly #deviceKeys: WrappedKey[];
  #onLock = new Set<() => void>();

  constructor(
    context: VaultContext,
    keyring: Keyring,
    keyVersion: number,
    deviceKeys: WrappedKey[] = [],
  ) {
    this.context = context;
    this.keyVersion = keyVersion;
    this.#keyring = new Map(keyring);
    this.#deviceKeys = deviceKeys;
    if (!keyring.has(keyVersion)) throw new VaultError("TAMPERED");
  }

  get locked() {
    return this.#keyring === null;
  }

  get rotating() {
    return (this.#keyring?.size ?? 0) > 1;
  }

  /** Encrypted copies of the keys still in use, for reopening the vault in this browser. */
  get deviceKeys() {
    return this.#deviceKeys.filter((wrap) => this.#keyring?.has(wrap.keyVersion));
  }

  key(version: number): CryptoKey {
    if (!this.#keyring) throw new VaultError("LOCKED");
    const key = this.#keyring.get(version);
    // Another device rotated the data key after this session was unlocked.
    if (!key) throw new VaultError("KEYS_CHANGED");
    return key;
  }

  forgetOldKeys() {
    for (const version of [...(this.#keyring?.keys() ?? [])])
      if (version !== this.keyVersion) this.#keyring!.delete(version);
  }

  onLock(listener: () => void) {
    this.#onLock.add(listener);
    return () => this.#onLock.delete(listener);
  }

  /** Drops every key reference. JavaScript cannot prove the engine erased the memory behind them. */
  lock() {
    if (!this.#keyring) return;
    this.#keyring.clear();
    this.#keyring = null;
    for (const listener of this.#onLock) listener();
    this.#onLock.clear();
  }
}
