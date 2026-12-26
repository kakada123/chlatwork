export const VAULT_ENCRYPTION_VERSIONS = [1];
export const VAULT_ALGORITHM = 'AES-256-GCM';
export const VAULT_RECORD_TYPES = ['entry', 'profile', 'legacy-input'] as const;
export const VAULT_KEY_KINDS = ['PASSPHRASE', 'RECOVERY', 'PASSKEY'] as const;

// Express keeps its default 100 KB JSON limit, so batches stay small and records are bounded.
export const VAULT_MAX_BATCH = 100;
export const VAULT_MAX_CIPHERTEXT_BASE64 = 43_712;
export const VAULT_MAX_RECORDS = 50_000;
export const VAULT_PAGE_SIZE = 200;
export const VAULT_PAGE_CIPHERTEXT_BYTES = 1_000_000;
export const VAULT_LEGACY_PAGE_SIZE = 500;
// Turning encryption off replaces the vault with its plaintext in one transaction, so every entry
// arrives in one request. Kept under the 4.5 MB the hosted website proxy accepts.
export const VAULT_PLAINTEXT_BODY_BYTES = 4_000_000;

// OWASP minimum for Argon2id. The server cannot verify a derivation, but it can refuse to store
// parameters that would make a stolen database cheap to brute force.
export const ARGON2ID_MIN_MEMORY_KIB = 19_456;
export const ARGON2ID_MAX_MEMORY_KIB = 1_048_576;
export const ARGON2ID_MIN_ITERATIONS = 2;
export const ARGON2ID_MAX_ITERATIONS = 16;
