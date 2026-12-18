import { argon2id, type Argon2idRequest } from "./argon2id.ts";
import {
  ARGON2ID_LIMITS,
  PASSPHRASE_MIN_LENGTH,
} from "./crypto.constants.ts";
import {
  VaultError,
  type Argon2idParameters,
  type Bytes,
  type VaultContext,
} from "./crypto.types.ts";
import { authenticatedData, subtle, wipe } from "./crypto.utils.ts";

export type Argon2idRunner = (request: Argon2idRequest) => Promise<Bytes>;
let runArgon2id: Argon2idRunner = argon2id;

/** The app installs a Web Worker runner; tests and non-browser callers derive in place. */
export function useArgon2idRunner(runner: Argon2idRunner) {
  runArgon2id = runner;
}

export function createWorkerRunner(createWorker: () => Worker): Argon2idRunner {
  return (request) =>
    new Promise<Bytes>((resolve, reject) => {
      const worker = createWorker();
      const finish = (settle: () => void) => {
        worker.terminate();
        settle();
      };
      worker.onmessage = (event: MessageEvent<{ key?: Bytes }>) => {
        const { key } = event.data;
        finish(() =>
          key ? resolve(key) : reject(new VaultError("UNSUPPORTED_BROWSER")),
        );
      };
      worker.onerror = () =>
        finish(() => reject(new VaultError("UNSUPPORTED_BROWSER")));
      worker.postMessage(request);
    });
}

/** Khmer and accented text can be typed as different code points that look identical. */
export const normalizePassphrase = (value: string) => value.normalize("NFKC");

export function assertStrongPassphrase(value: string) {
  const normalized = normalizePassphrase(value);
  if (
    [...normalized].length < PASSPHRASE_MIN_LENGTH ||
    new Set(normalized).size < 6
  )
    throw new VaultError("WEAK_PASSPHRASE");
}

export async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Bytes,
  parameters: Argon2idParameters,
): Promise<CryptoKey> {
  const { memoryKib, iterations, parallelism } = parameters;
  if (
    !Number.isInteger(memoryKib) ||
    !Number.isInteger(iterations) ||
    memoryKib < ARGON2ID_LIMITS.minMemoryKib ||
    memoryKib > ARGON2ID_LIMITS.maxMemoryKib ||
    iterations < ARGON2ID_LIMITS.minIterations ||
    iterations > ARGON2ID_LIMITS.maxIterations ||
    parallelism !== 1 ||
    salt.length !== 16
  )
    throw new VaultError("UNSAFE_PARAMETERS");
  const raw = await runArgon2id({
    passphrase: normalizePassphrase(passphrase),
    salt,
    memoryKib,
    iterations,
    parallelism,
  });
  try {
    return await subtle().importKey("raw", raw, "AES-GCM", false, [
      "wrapKey",
      "unwrapKey",
    ]);
  } finally {
    wipe(raw);
  }
}

/** For secrets that are already 256 random bits: HKDF separation is enough; stretching adds nothing. */
export async function deriveKeyFromRandomSecret(
  purpose: "recovery" | "passkey" | "device",
  secret: Bytes,
  salt: Bytes,
  context: VaultContext,
): Promise<CryptoKey> {
  const material = await subtle().importKey("raw", secret, "HKDF", false, [
    "deriveKey",
  ]);
  return subtle().deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt,
      info: authenticatedData([
        `chlatwork.vault.${purpose}`,
        context.namespace,
        context.ownerId,
      ]),
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}
