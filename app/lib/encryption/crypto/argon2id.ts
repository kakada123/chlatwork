import { DATA_KEY_BYTES } from "./crypto.constants.ts";
import type { Argon2idParameters, Bytes } from "./crypto.types.ts";

export type Argon2idRequest = Argon2idParameters & {
  passphrase: string;
  salt: Bytes;
};

/** Web Crypto has no memory-hard KDF, so this one primitive comes from libsodium. */
export async function argon2id(request: Argon2idRequest): Promise<Bytes> {
  const { default: sodium } = await import("libsodium-wrappers-sumo");
  await sodium.ready;
  if (request.parallelism !== 1) throw new Error("Unsupported Argon2id lanes");
  return new Uint8Array(
    sodium.crypto_pwhash(
      DATA_KEY_BYTES,
      request.passphrase,
      request.salt,
      request.iterations,
      request.memoryKib * 1_024,
      sodium.crypto_pwhash_ALG_ARGON2ID13,
    ),
  );
}
