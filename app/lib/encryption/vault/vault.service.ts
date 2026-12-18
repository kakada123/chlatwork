import {
  VaultError,
  type Argon2idParameters,
  type Bytes,
  type VaultContext,
  type WrappedKey,
} from "../crypto/crypto.types.ts";
import { fromBase64, randomBytes, wipe } from "../crypto/crypto.utils.ts";
import { KDF_SALT_BYTES } from "../crypto/crypto.constants.ts";
import { assertStrongPassphrase } from "../crypto/key-derivation.service.ts";
import {
  createDeviceWrappingKey,
  createPasskeyWrappingKey,
  createPassphraseWrappingKey,
  createRecoveryWrappingKey,
  generateDataKey,
  sealDataKey,
  unwrapKeyring,
  wrapKeyring,
  type Keyring,
  type VaultSecret,
} from "../crypto/key-management.service.ts";
import { generateRecoveryKey } from "../crypto/recovery.service.ts";
import type { PasskeySecret } from "./passkey.ts";
import { VaultSession } from "./vault.store.ts";
import {
  httpStatus,
  type ExistingVault,
  type VaultTransport,
} from "./vault.types.ts";

/** The vault ID is not known until a vault is created or downloaded. */
type VaultOwner = Omit<VaultContext, "vaultId">;

export type { VaultSecret };

/** Where to find the passkey that opens this vault, or null when none was added. */
export function passkeyOf(vault: ExistingVault) {
  const wrap = vault.keys.find((key) => key.kind === "PASSKEY");
  return wrap?.credentialId
    ? { credentialId: wrap.credentialId, salt: fromBase64(wrap.kdfSalt) }
    : null;
}

/** The recovery key is shown and confirmed between preparing a key change and committing it. */
export type PreparedSession = {
  recoveryKey: string;
  commit(): Promise<{ vault: ExistingVault; session: VaultSession }>;
};

/** Vault lifecycle: create, unlock, and change keys. It never sees or stores a financial record. */
export class VaultService {
  readonly #transport: VaultTransport;
  readonly #owner: VaultOwner;
  readonly #parameters: Argon2idParameters | undefined;
  readonly #deviceSecret: Bytes | null;

  constructor(
    transport: VaultTransport,
    owner: VaultOwner,
    parameters?: Argon2idParameters,
    /** When present, sessions also carry keys that reopen the vault in this browser. */
    deviceSecret: Bytes | null = null,
  ) {
    this.#transport = transport;
    this.#owner = owner;
    this.#parameters = parameters;
    this.#deviceSecret = deviceSecret;
  }

  /**
   * Everything is generated and encrypted on this device. Nothing is uploaded until `commit`, so a
   * user who closes the page before saving the recovery key has not locked anything away.
   */
  async prepareCreate(passphrase: string): Promise<PreparedSession> {
    assertStrongPassphrase(passphrase);
    const vaultId = crypto.randomUUID();
    const context = this.#contextOf({ vaultId });
    const dataKey = await generateDataKey();
    const keyring: Keyring = new Map([[1, dataKey]]);
    const recovery = await this.#wrapForNewRecoveryKey(context, keyring);
    const keys = [
      ...(await this.#wrapForPassphrase(context, keyring, passphrase)),
      ...recovery.keys,
    ];
    const session = await this.#openSession(context, keyring, 1);
    return {
      recoveryKey: recovery.text,
      commit: async () => ({
        vault: await this.#confirm(keys, () =>
          this.#transport.createVault({ vaultId, keys }),
        ),
        session,
      }),
    };
  }

  async unlock(vault: ExistingVault, secret: VaultSecret) {
    const context = this.#contextOf(vault);
    return this.#deviceSecret
      ? this.#openSession(context, await this.#extractable(vault, secret), vault.keyVersion)
      : new VaultSession(
          context,
          await unwrapKeyring(context, vault.keys, secret),
          vault.keyVersion,
        );
  }

  /** Reopens the vault from keys this browser kept. Fails if the vault or its data key changed. */
  async resume(vault: ExistingVault, deviceKeys: WrappedKey[]) {
    if (!this.#deviceSecret) throw new VaultError("LOCKED");
    const context = this.#contextOf(vault);
    const keyring = await unwrapKeyring(context, deviceKeys, {
      kind: "DEVICE",
      // Unwrapping clears the secret it is given, and this one is needed again.
      value: this.#deviceSecret.slice(),
    });
    if (!keyring.has(vault.keyVersion)) throw new VaultError("KEYS_CHANGED");
    return new VaultSession(context, keyring, vault.keyVersion, deviceKeys);
  }

  /** Also how a forgotten passphrase is replaced: prove possession with the recovery key instead. */
  async changePassphrase(secret: VaultSecret, nextPassphrase: string) {
    assertStrongPassphrase(nextPassphrase);
    const vault = await this.#current();
    const context = this.#contextOf(vault);
    const keyring = await this.#extractable(vault, secret);
    const keys = [
      ...(await this.#wrapForPassphrase(context, keyring, nextPassphrase)),
      ...vault.keys.filter((key) => key.kind !== "PASSPHRASE"),
    ];
    return this.#replace(vault, vault.keyVersion, keys);
  }

  /** The passphrase is checked before `register` asks the device to create a passkey. */
  async addPasskey(
    passphrase: string,
    register: (vaultId: string, salt: Bytes) => Promise<PasskeySecret>,
  ) {
    const vault = await this.#current();
    const context = this.#contextOf(vault);
    const keyring = await this.#extractable(vault, {
      kind: "PASSPHRASE",
      value: passphrase,
    });
    const salt = randomBytes(KDF_SALT_BYTES);
    const passkey = await register(vault.vaultId, salt);
    try {
      const added = await wrapKeyring(
        context,
        keyring,
        await createPasskeyWrappingKey(context, passkey, salt),
      );
      return await this.#replace(vault, vault.keyVersion, [
        ...vault.keys.filter((key) => key.kind !== "PASSKEY"),
        ...added,
      ]);
    } finally {
      wipe(passkey.secret);
    }
  }

  async removePasskey() {
    const vault = await this.#current();
    const keys = vault.keys.filter((key) => key.kind !== "PASSKEY");
    return keys.length === vault.keys.length
      ? vault
      : this.#replace(vault, vault.keyVersion, keys);
  }

  /** On commit the stored recovery wrap is replaced, so the previous recovery key stops working. */
  async prepareRecoveryKey(passphrase: string) {
    const vault = await this.#current();
    const context = this.#contextOf(vault);
    const keyring = await this.#extractable(vault, {
      kind: "PASSPHRASE",
      value: passphrase,
    });
    const recovery = await this.#wrapForNewRecoveryKey(context, keyring);
    const keys = [
      ...vault.keys.filter((key) => key.kind !== "RECOVERY"),
      ...recovery.keys,
    ];
    return {
      recoveryKey: recovery.text,
      commit: () => this.#replace(vault, vault.keyVersion, keys),
    };
  }

  /**
   * Adds a new data key while keeping the old one readable. Records are re-encrypted afterwards by
   * the synchronization service, and only then does `retire` remove the old key. A passkey is
   * dropped: this is the answer to a leaked secret, so every way in has to be set up again.
   */
  async prepareRotation(passphrase: string): Promise<PreparedSession> {
    const vault = await this.#current();
    const context = this.#contextOf(vault);
    const keyring = await this.#extractable(vault, {
      kind: "PASSPHRASE",
      value: passphrase,
    });
    if (keyring.size !== 1) throw new VaultError("CONFLICT");
    const keyVersion = vault.keyVersion + 1;
    keyring.set(keyVersion, await generateDataKey());
    const recovery = await this.#wrapForNewRecoveryKey(context, keyring);
    const keys = [
      ...(await this.#wrapForPassphrase(context, keyring, passphrase)),
      ...recovery.keys,
    ];
    const session = await this.#openSession(context, keyring, keyVersion);
    return {
      recoveryKey: recovery.text,
      commit: async () => ({
        vault: await this.#replace(vault, keyVersion, keys),
        session,
      }),
    };
  }

  async retire(session: VaultSession) {
    const vault = await this.#current();
    if (vault.vaultId !== session.context.vaultId) throw new VaultError("KEYS_CHANGED");
    const updated = await this.#transport.retireKeys({
      vaultId: vault.vaultId,
      expectedRevision: vault.revision,
    });
    session.forgetOldKeys();
    return updated;
  }

  #contextOf = ({ vaultId }: { vaultId: string }): VaultContext => ({
    ...this.#owner,
    vaultId,
  });

  async #current(): Promise<ExistingVault> {
    const vault = await this.#transport.getVault();
    if (vault.status !== "ACTIVE") throw new VaultError("CONFLICT");
    return vault;
  }

  async #openSession(context: VaultContext, keyring: Keyring, keyVersion: number) {
    const sealed: Keyring = new Map();
    for (const [version, key] of keyring)
      sealed.set(version, await sealDataKey(key));
    const deviceKeys = this.#deviceSecret
      ? await wrapKeyring(
          context,
          keyring,
          await createDeviceWrappingKey(context, this.#deviceSecret),
        )
      : [];
    return new VaultSession(context, sealed, keyVersion, deviceKeys);
  }

  #extractable(vault: ExistingVault, secret: VaultSecret) {
    return unwrapKeyring(
      this.#contextOf(vault),
      vault.keys,
      secret,
      true,
    );
  }

  async #wrapForPassphrase(
    context: VaultContext,
    keyring: Keyring,
    passphrase: string,
  ) {
    return wrapKeyring(
      context,
      keyring,
      await createPassphraseWrappingKey(passphrase, this.#parameters),
    );
  }

  async #wrapForNewRecoveryKey(context: VaultContext, keyring: Keyring) {
    const { secret, text } = await generateRecoveryKey();
    try {
      const keys = await wrapKeyring(
        context,
        keyring,
        await createRecoveryWrappingKey(context, secret),
      );
      // Prove the text shown to the user opens the vault before anything depends on it.
      await unwrapKeyring(context, keys, { kind: "RECOVERY", value: text });
      return { keys, text };
    } finally {
      wipe(secret);
    }
  }

  #replace(vault: ExistingVault, keyVersion: number, keys: WrappedKey[]) {
    return this.#confirm(keys, () =>
      this.#transport.replaceKeys({
        vaultId: vault.vaultId,
        expectedRevision: vault.revision,
        keyVersion,
        keys,
      }),
    );
  }

  /** A retry after a lost response must recognize its own write instead of reporting a conflict. */
  async #confirm(
    keys: WrappedKey[],
    write: () => Promise<ExistingVault>,
  ): Promise<ExistingVault> {
    try {
      return await write();
    } catch (error) {
      const status = httpStatus(error);
      if (status !== undefined && status >= 400 && status < 500 && status !== 409)
        throw error;
      const stored = await this.#transport.getVault();
      const nonces = new Set(keys.map((key) => key.nonce));
      if (
        stored.status !== "NONE" &&
        stored.keys.length === keys.length &&
        stored.keys.every((key) => nonces.has(key.nonce))
      )
        return stored;
      throw status === 409 ? new VaultError("CONFLICT") : error;
    }
  }
}
