import {
  VaultError,
  type Argon2idParameters,
  type KeyKind,
  type VaultContext,
  type WrappedKey,
} from "../crypto/crypto.types.ts";
import { wipe } from "../crypto/crypto.utils.ts";
import { assertStrongPassphrase } from "../crypto/key-derivation.service.ts";
import {
  createPassphraseWrappingKey,
  createRecoveryWrappingKey,
  generateDataKey,
  sealDataKey,
  unwrapKeyring,
  wrapKeyring,
  type Keyring,
} from "../crypto/key-management.service.ts";
import { generateRecoveryKey } from "../crypto/recovery.service.ts";
import { VaultSession } from "./vault.store.ts";
import {
  httpStatus,
  type ExistingVault,
  type VaultTransport,
} from "./vault.types.ts";

/** The vault ID is not known until a vault is created or downloaded. */
type VaultOwner = Omit<VaultContext, "vaultId">;

export type VaultSecret = { kind: KeyKind; value: string };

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

  constructor(
    transport: VaultTransport,
    owner: VaultOwner,
    parameters?: Argon2idParameters,
  ) {
    this.#transport = transport;
    this.#owner = owner;
    this.#parameters = parameters;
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
    const sealed: Keyring = new Map([[1, await sealDataKey(dataKey)]]);
    return {
      recoveryKey: recovery.text,
      commit: async () => ({
        vault: await this.#confirm(keys, () =>
          this.#transport.createVault({ vaultId, keys }),
        ),
        session: new VaultSession(context, sealed, 1),
      }),
    };
  }

  async unlock(vault: ExistingVault, secret: VaultSecret) {
    const context = this.#contextOf(vault);
    const keyring = await unwrapKeyring(
      context,
      vault.keys,
      secret.kind,
      secret.value,
    );
    return new VaultSession(context, keyring, vault.keyVersion);
  }

  /** Also how a forgotten passphrase is replaced: prove possession with the recovery key instead. */
  async changePassphrase(secret: VaultSecret, nextPassphrase: string) {
    assertStrongPassphrase(nextPassphrase);
    const vault = await this.#current();
    const context = this.#contextOf(vault);
    const keyring = await this.#extractable(vault, secret);
    const keys = [
      ...(await this.#wrapForPassphrase(context, keyring, nextPassphrase)),
      ...vault.keys.filter((key) => key.kind === "RECOVERY"),
    ];
    return this.#replace(vault, vault.keyVersion, keys);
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
      ...vault.keys.filter((key) => key.kind === "PASSPHRASE"),
      ...recovery.keys,
    ];
    return {
      recoveryKey: recovery.text,
      commit: () => this.#replace(vault, vault.keyVersion, keys),
    };
  }

  /**
   * Adds a new data key while keeping the old one readable. Records are re-encrypted afterwards by
   * the synchronization service, and only then does `retire` remove the old key.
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
    const sealed: Keyring = new Map();
    for (const [version, key] of keyring)
      sealed.set(version, await sealDataKey(key));
    return {
      recoveryKey: recovery.text,
      commit: async () => ({
        vault: await this.#replace(vault, keyVersion, keys),
        session: new VaultSession(context, sealed, keyVersion),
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

  #extractable(vault: ExistingVault, secret: VaultSecret) {
    return unwrapKeyring(
      this.#contextOf(vault),
      vault.keys,
      secret.kind,
      secret.value,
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
      await unwrapKeyring(context, keys, "RECOVERY", text);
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
