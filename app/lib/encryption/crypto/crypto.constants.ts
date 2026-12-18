import type { Argon2idParameters } from "./crypto.types.ts";

export const ENCRYPTION_VERSION = 1;
export const AES_GCM_ALGORITHM = "AES-256-GCM";
export const NONCE_BYTES = 12;
export const TAG_BITS = 128;
export const DATA_KEY_BYTES = 32;
export const KDF_SALT_BYTES = 16;

/** Used for new passphrase wraps. Stored beside each wrap, so raising it later needs no migration. */
export const ARGON2ID_DEFAULT: Readonly<Argon2idParameters> = Object.freeze({
  memoryKib: 65_536,
  iterations: 3,
  parallelism: 1,
});

/**
 * The server supplies these numbers at unlock, so treat them as untrusted: below the OWASP floor a
 * wrap is cheap to brute force, and above the ceiling a hostile value could freeze the device.
 */
export const ARGON2ID_LIMITS = Object.freeze({
  minMemoryKib: 19_456,
  maxMemoryKib: 1_048_576,
  minIterations: 2,
  maxIterations: 16,
});

/** Padding hides note and amount lengths inside 256-byte steps. */
export const PADDING_BLOCK_BYTES = 256;
export const MAX_RECORD_BYTES = 32_768;

export const PASSPHRASE_MIN_LENGTH = 12;
