import {
  AES_GCM_ALGORITHM,
  ARGON2ID_DEFAULT,
  ENCRYPTION_VERSION,
  KDF_SALT_BYTES,
  NONCE_BYTES,
  TAG_BITS,
} from "./crypto.constants.ts";
import {
  VaultError,
  type Argon2idParameters,
  type Bytes,
  type KeyKind,
  type VaultErrorCode,
  type VaultContext,
  type WrappedKey,
} from "./crypto.types.ts";
import {
  authenticatedData,
  fromBase64,
  randomBytes,
  subtle,
  toBase64,
  wipe,
} from "./crypto.utils.ts";
import { assertSupportedVersion } from "./encryption.service.ts";
import {
  deriveKeyFromPassphrase,
  deriveKeyFromRandomSecret,
} from "./key-derivation.service.ts";
import { parseRecoveryKey } from "./recovery.service.ts";

const DATA_KEY = { name: "AES-GCM", length: 256 } as const;
const DATA_KEY_USES: KeyUsage[] = ["encrypt", "decrypt"];

/** Data keys by version. During a rotation both the old and the new version are present. */
export type Keyring = Map<number, CryptoKey>;

type WrapHeader = Omit<WrappedKey, "nonce" | "wrappedKey">;

/** A key-encryption key plus the public parameters needed to derive it again. */
export type WrappingKey = {
  key: CryptoKey;
  header: Omit<WrapHeader, "keyVersion">;
};

const wrapData = (context: VaultContext, header: WrapHeader) =>
  authenticatedData([
    "chlatwork.vault.key",
    header.encryptionVersion,
    context.namespace,
    context.ownerId,
    context.vaultId,
    header.kind,
    header.keyVersion,
    header.kdf,
    header.kdfSalt,
    header.kdfMemoryKib ?? 0,
    header.kdfIterations ?? 0,
    header.kdfParallelism ?? 0,
    // Absent rather than empty, so wraps made before passkeys existed still open.
    ...(header.credentialId === undefined ? [] : [header.credentialId]),
  ]);

/** Extractable only so it can be wrapped; callers keep the non-extractable copy from `sealDataKey`. */
export const generateDataKey = (): Promise<CryptoKey> =>
  subtle().generateKey(DATA_KEY, true, DATA_KEY_USES);

export async function sealDataKey(key: CryptoKey): Promise<CryptoKey> {
  const raw = new Uint8Array(await subtle().exportKey("raw", key));
  try {
    return await subtle().importKey("raw", raw, DATA_KEY, false, DATA_KEY_USES);
  } finally {
    wipe(raw);
  }
}

export async function createPassphraseWrappingKey(
  passphrase: string,
  parameters: Argon2idParameters = ARGON2ID_DEFAULT,
): Promise<WrappingKey> {
  const salt = randomBytes(KDF_SALT_BYTES);
  return {
    key: await deriveKeyFromPassphrase(passphrase, salt, parameters),
    header: {
      kind: "PASSPHRASE",
      encryptionVersion: ENCRYPTION_VERSION,
      algorithm: AES_GCM_ALGORITHM,
      kdf: "ARGON2ID",
      kdfSalt: toBase64(salt),
      kdfMemoryKib: parameters.memoryKib,
      kdfIterations: parameters.iterations,
      kdfParallelism: parameters.parallelism,
    },
  };
}

export async function createRecoveryWrappingKey(
  context: VaultContext,
  secret: Uint8Array<ArrayBuffer>,
): Promise<WrappingKey> {
  const salt = randomBytes(KDF_SALT_BYTES);
  return {
    key: await deriveKeyFromRandomSecret("recovery", secret, salt, context),
    header: {
      kind: "RECOVERY",
      encryptionVersion: ENCRYPTION_VERSION,
      algorithm: AES_GCM_ALGORITHM,
      kdf: "HKDF-SHA256",
      kdfSalt: toBase64(salt),
    },
  };
}

/** The salt is chosen by the caller, because the passkey needs it to produce `secret`. */
export async function createPasskeyWrappingKey(
  context: VaultContext,
  passkey: { credentialId: string; secret: Bytes },
  salt: Bytes,
): Promise<WrappingKey> {
  return {
    key: await deriveKeyFromRandomSecret("passkey", passkey.secret, salt, context),
    header: {
      kind: "PASSKEY",
      encryptionVersion: ENCRYPTION_VERSION,
      algorithm: AES_GCM_ALGORITHM,
      kdf: "HKDF-SHA256",
      kdfSalt: toBase64(salt),
      credentialId: passkey.credentialId,
    },
  };
}

/** For the copy that only this browser keeps. It is never uploaded; see `device-session.ts`. */
export async function createDeviceWrappingKey(
  context: VaultContext,
  secret: Bytes,
): Promise<WrappingKey> {
  const salt = randomBytes(KDF_SALT_BYTES);
  return {
    key: await deriveKeyFromRandomSecret("device", secret, salt, context),
    header: {
      kind: "DEVICE",
      encryptionVersion: ENCRYPTION_VERSION,
      algorithm: AES_GCM_ALGORITHM,
      kdf: "HKDF-SHA256",
      kdfSalt: toBase64(salt),
    },
  };
}

export async function wrapDataKey(
  context: VaultContext,
  dataKey: CryptoKey,
  keyVersion: number,
  wrapping: WrappingKey,
): Promise<WrappedKey> {
  const header: WrapHeader = { ...wrapping.header, keyVersion };
  const nonce = randomBytes(NONCE_BYTES);
  // wrapKey keeps the raw data key inside Web Crypto rather than exposing it to JavaScript.
  const wrapped = await subtle().wrapKey("raw", dataKey, wrapping.key, {
    name: "AES-GCM",
    iv: nonce,
    additionalData: wrapData(context, header),
    tagLength: TAG_BITS,
  });
  return {
    ...header,
    nonce: toBase64(nonce),
    wrappedKey: toBase64(new Uint8Array(wrapped)),
  };
}

export const wrapKeyring = (
  context: VaultContext,
  keyring: Keyring,
  wrapping: WrappingKey,
): Promise<WrappedKey[]> =>
  Promise.all(
    [...keyring].map(([version, key]) =>
      wrapDataKey(context, key, version, wrapping),
    ),
  );

const WRONG_SECRET: Record<KeyKind, VaultErrorCode> = {
  PASSPHRASE: "WRONG_PASSPHRASE",
  RECOVERY: "WRONG_RECOVERY_KEY",
  PASSKEY: "PASSKEY_FAILED",
  DEVICE: "LOCKED",
};

const RANDOM_SECRET_PURPOSE = {
  RECOVERY: "recovery",
  PASSKEY: "passkey",
  DEVICE: "device",
} as const;

/** Passkey and device secrets are bytes; the other two are typed by a person. */
export type VaultSecret =
  | { kind: "PASSPHRASE"; value: string }
  | { kind: "RECOVERY"; value: string }
  | { kind: "PASSKEY" | "DEVICE"; value: Bytes };

/**
 * Opens every live data key with one secret. `extractable` is for rewrapping only; the keys held by
 * an unlocked session are always non-extractable.
 */
export async function unwrapKeyring(
  context: VaultContext,
  wraps: readonly WrappedKey[],
  secret: VaultSecret,
  extractable = false,
): Promise<Keyring> {
  const matching = wraps.filter((wrap) => wrap.kind === secret.kind);
  if (!matching.length) throw new VaultError("TAMPERED");
  const random =
    secret.kind === "RECOVERY"
      ? await parseRecoveryKey(secret.value)
      : secret.kind === "PASSPHRASE"
        ? null
        : secret.value;
  const derived = new Map<string, Promise<CryptoKey>>();
  const derive = (wrap: WrappedKey) => {
    assertSupportedVersion(wrap);
    const id = [wrap.kdf, wrap.kdfSalt, wrap.kdfMemoryKib, wrap.kdfIterations].join();
    let key = derived.get(id);
    if (!key) {
      if (wrap.kdf !== (random ? "HKDF-SHA256" : "ARGON2ID"))
        throw new VaultError("UNSAFE_PARAMETERS");
      const salt = fromBase64(wrap.kdfSalt);
      key = secret.kind !== "PASSPHRASE"
        ? deriveKeyFromRandomSecret(
            RANDOM_SECRET_PURPOSE[secret.kind], random!, salt, context,
          )
        : deriveKeyFromPassphrase(secret.value, salt, {
            memoryKib: wrap.kdfMemoryKib ?? 0,
            iterations: wrap.kdfIterations ?? 0,
            parallelism: wrap.kdfParallelism ?? 0,
          });
      derived.set(id, key);
    }
    return key;
  };
  const keyring: Keyring = new Map();
  try {
    for (const wrap of matching) {
      const key = await derive(wrap);
      try {
        keyring.set(
          wrap.keyVersion,
          await subtle().unwrapKey(
            "raw",
            fromBase64(wrap.wrappedKey),
            key,
            {
              name: "AES-GCM",
              iv: fromBase64(wrap.nonce),
              additionalData: wrapData(context, wrap),
              tagLength: TAG_BITS,
            },
            DATA_KEY,
            extractable,
            DATA_KEY_USES,
          ),
        );
      } catch {
        // GCM cannot tell a wrong secret from a modified wrap, and neither may open the vault.
        throw new VaultError(WRONG_SECRET[secret.kind]);
      }
    }
    return keyring;
  } finally {
    if (random) wipe(random);
  }
}
