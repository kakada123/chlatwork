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

/** Asks this device to create a passkey for the vault and returns the secret it derives. */
export type RegisterPasskey = (vaultId: string, salt: Bytes) => Promise<PasskeySecret>;

/** A typed string is always the password; the other ways in say what they are. */
export type VaultProof = string | VaultSecret;
const asSecret = (proof: VaultProof): VaultSecret =>
  typeof proof === "string" ? { kind: "PASSPHRASE", value: proof } : proof;

/** False for a vault that only a passkey and the recovery key open. */
export const hasPassphrase = (vault: ExistingVault) =>
  vault.keys.some((key) => key.kind === "PASSPHRASE");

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
/** `authorize` is the only step that may prompt the user, so it can run straight from a tap. */
export type PreparedVault = PreparedSession & { authorize(): Promise<void> };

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
   *
   * With a passkey instead of a password, the device is only asked for it inside `commit`. That
   * keeps the prompt next to the tap that allows it, and leaves no passkey behind when the user
   * stops at the recovery key.
   */
  async prepareCreate(access: string | RegisterPasskey): Promise<PreparedVault> {
    if (typeof access === "string") assertStrongPassphrase(access);
    const vaultId = crypto.randomUUID();
    const context = this.#contextOf({ vaultId });
    const dataKey = await generateDataKey();
    const keyring: Keyring = new Map([[1, dataKey]]);
    const recovery = await this.#wrapForNewRecoveryKey(context, keyring);
    let everyday =
      typeof access === "string"
        ? await this.#wrapForPassphrase(context, keyring, access)
        : null;
    const session = await this.#openSession(context, keyring, 1);
    // Kept for a retry, so a lost connection does not ask for the passkey a second time.
    const authorize = async () => {
      everyday ??= await this.#wrapForNewPasskey(
        context,
        keyring,
        access as RegisterPasskey,
      );
      return everyday;
    };
    return {
      recoveryKey: recovery.text,
      authorize: async () => void (await authorize()),
      commit: async () => {
        const keys = [...(await authorize()), ...recovery.keys];
        return {
          vault: await this.#confirm(keys, () =>
            this.#transport.createVault({ vaultId, keys }),
          ),
          session,
        };
      },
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

  /** The proof is checked before `register` asks the device to create a passkey. */
  async addPasskey(proof: VaultProof, register: RegisterPasskey) {
    const vault = await this.#current();
    const context = this.#contextOf(vault);
    const keyring = await this.#extractable(vault, asSecret(proof));
    return this.#replace(vault, vault.keyVersion, [
      ...vault.keys.filter((key) => key.kind !== "PASSKEY"),
      ...(await this.#wrapForNewPasskey(context, keyring, register)),
    ]);
  }

  /**
   * Unlocks, and keeps the means to add a passkey without asking for the secret again. The offer
   * holds exportable keys, so the caller must `discard` it as soon as the user has answered.
   */
  async unlockOfferingPasskey(vault: ExistingVault, secret: VaultSecret) {
    const context = this.#contextOf(vault);
    let keyring: Keyring | null = await this.#extractable(vault, secret);
    const session = await this.#openSession(context, keyring, vault.keyVersion);
    return {
      session,
      /** `register` runs first: Safari only allows a passkey prompt right after the user's tap. */
      accept: async (register: RegisterPasskey) => {
        if (!keyring) throw new VaultError("LOCKED");
        const added = await this.#wrapForNewPasskey(context, keyring, register);
        const current = await this.#current();
        if (current.vaultId !== vault.vaultId || !keyring.has(current.keyVersion))
          throw new VaultError("KEYS_CHANGED");
        return this.#replace(current, current.keyVersion, [
          ...current.keys.filter((key) => key.kind !== "PASSKEY"),
          ...added.filter((key) =>
            current.keys.some((live) => live.keyVersion === key.keyVersion),
          ),
        ]);
      },
      discard: () => {
        keyring?.clear();
        keyring = null;
      },
    };
  }

  /** A vault without a password keeps its passkey: the recovery key alone is not a daily way in. */
  async removePasskey() {
    const vault = await this.#current();
    const keys = vault.keys.filter((key) => key.kind !== "PASSKEY");
    if (keys.length === vault.keys.length) return vault;
    if (!hasPassphrase(vault)) throw new VaultError("CONFLICT");
    return this.#replace(vault, vault.keyVersion, keys);
  }

  /** On commit the stored recovery wrap is replaced, so the previous recovery key stops working. */
  async prepareRecoveryKey(proof: VaultProof) {
    const vault = await this.#current();
    const context = this.#contextOf(vault);
    const keyring = await this.#extractable(vault, asSecret(proof));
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
   * the synchronization service, and only then does `retire` remove the old key. This is the
   * answer to a leaked secret, so only the way in that was just proven survives, next to a new
   * recovery key. Every other way has to be set up again.
   */
  async prepareRotation(proof: VaultProof): Promise<PreparedSession> {
    const secret = asSecret(proof);
    if (secret.kind !== "PASSPHRASE" && secret.kind !== "PASSKEY")
      throw new VaultError("CONFLICT");
    const vault = await this.#current();
    const context = this.#contextOf(vault);
    const passkey = secret.kind === "PASSKEY" ? passkeyOf(vault) : null;
    // Unwrapping clears the bytes it is given, and the passkey has to wrap the new key too.
    const passkeySecret = secret.kind === "PASSKEY" ? secret.value.slice() : null;
    let everyday: WrappedKey[];
    let keyring: Keyring;
    try {
      keyring = await this.#extractable(vault, secret);
      if (keyring.size !== 1) throw new VaultError("CONFLICT");
      keyring.set(vault.keyVersion + 1, await generateDataKey());
      everyday =
        secret.kind === "PASSPHRASE"
          ? await this.#wrapForPassphrase(context, keyring, secret.value)
          : await wrapKeyring(
              context,
              keyring,
              await createPasskeyWrappingKey(
                context,
                { credentialId: passkey!.credentialId, secret: passkeySecret! },
                passkey!.salt,
              ),
            );
    } finally {
      if (passkeySecret) wipe(passkeySecret);
    }
    const keyVersion = vault.keyVersion + 1;
    const recovery = await this.#wrapForNewRecoveryKey(context, keyring);
    const keys = [...everyday, ...recovery.keys];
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

  async #wrapForNewPasskey(
    context: VaultContext,
    keyring: Keyring,
    register: RegisterPasskey,
  ) {
    const salt = randomBytes(KDF_SALT_BYTES);
    const passkey = await register(context.vaultId, salt);
    try {
      return await wrapKeyring(
        context,
        keyring,
        await createPasskeyWrappingKey(context, passkey, salt),
      );
    } finally {
      wipe(passkey.secret);
    }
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
