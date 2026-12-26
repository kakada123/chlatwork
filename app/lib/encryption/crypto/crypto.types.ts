export type Bytes = Uint8Array<ArrayBuffer>;

export type KeyKind = "PASSPHRASE" | "RECOVERY" | "PASSKEY" | "DEVICE";
export type KdfName = "ARGON2ID" | "HKDF-SHA256";

export type Argon2idParameters = {
  memoryKib: number;
  iterations: number;
  parallelism: number;
};

/** Everything authenticated data needs to know about whose data this is. */
export type VaultContext = {
  /** Separates ChlatWork products, so a wrap or record from one can never be replayed in another. */
  namespace: string;
  ownerId: string;
  /** Random per vault, so nothing from an erased vault is accepted by the one that replaced it. */
  vaultId: string;
};

/** An encrypted data key exactly as the server stores it. */
export type WrappedKey = {
  keyVersion: number;
  kind: KeyKind;
  encryptionVersion: number;
  algorithm: string;
  kdf: KdfName;
  kdfSalt: string;
  kdfMemoryKib?: number;
  kdfIterations?: number;
  kdfParallelism?: number;
  /** Only for passkeys: which one to ask for. Public, but authenticated with the wrap. */
  credentialId?: string;
  nonce: string;
  wrappedKey: string;
};

export type RecordHeader = {
  id: string;
  recordType: string;
  revision: number;
  encryptionVersion: number;
  keyVersion: number;
  algorithm: string;
};

export type EncryptedRecord = RecordHeader & {
  nonce: string;
  /** AES-GCM output: ciphertext followed by its 128-bit authentication tag. */
  ciphertext: string;
};

export type VaultErrorCode =
  | "WRONG_PASSPHRASE"
  | "WRONG_RECOVERY_KEY"
  | "INVALID_RECOVERY_KEY"
  | "WEAK_PASSPHRASE"
  | "PASSKEY_FAILED"
  | "PASSKEY_UNSUPPORTED"
  | "UNSUPPORTED_VERSION"
  | "UNSAFE_PARAMETERS"
  | "TAMPERED"
  | "ROLLBACK"
  | "KEYS_CHANGED"
  | "CONFLICT"
  | "LOCKED"
  | "RECORD_TOO_LARGE"
  | "VAULT_TOO_LARGE"
  | "VERIFICATION_FAILED"
  | "UNSUPPORTED_BROWSER";

/** Messages never contain record content, keys, or passphrases, so they are safe to report. */
export class VaultError extends Error {
  readonly code: VaultErrorCode;
  constructor(code: VaultErrorCode, message: string = code) {
    super(message);
    this.name = "VaultError";
    this.code = code;
  }
}
