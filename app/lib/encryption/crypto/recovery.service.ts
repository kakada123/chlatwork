import { VaultError, type Bytes } from "./crypto.types.ts";
import { randomBytes, subtle, utf8 } from "./crypto.utils.ts";

// Crockford base32 leaves out I, L, O, and U, so a handwritten key is hard to misread.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const SECRET_BYTES = 32;
const CHECKSUM_BYTES = 3;
const KEY_CHARACTERS = ((SECRET_BYTES + CHECKSUM_BYTES) * 8) / 5;

async function checksum(secret: Bytes): Promise<Bytes> {
  const label = utf8("chlatwork.vault.recovery-key.v1");
  const input = new Uint8Array(label.length + secret.length);
  input.set(label);
  input.set(secret, label.length);
  const digest = await subtle().digest("SHA-256", input);
  return new Uint8Array(digest).slice(0, CHECKSUM_BYTES);
}

export async function formatRecoveryKey(secret: Bytes): Promise<string> {
  const bytes = new Uint8Array(SECRET_BYTES + CHECKSUM_BYTES);
  bytes.set(secret);
  bytes.set(await checksum(secret), SECRET_BYTES);
  let text = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      text += ALPHABET[(buffer >> bits) & 31];
    }
    buffer &= (1 << bits) - 1;
  }
  return text.match(/.{4}/g)!.join("-");
}

export async function generateRecoveryKey() {
  const secret = randomBytes(SECRET_BYTES);
  return { secret, text: await formatRecoveryKey(secret) };
}

/** The checksum separates a typing mistake from a key that belongs to another vault. */
export async function parseRecoveryKey(input: string): Promise<Bytes> {
  const text = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (
    text.length !== KEY_CHARACTERS ||
    [...text].some((character) => !ALPHABET.includes(character))
  )
    throw new VaultError("INVALID_RECOVERY_KEY");
  const bytes = new Uint8Array(SECRET_BYTES + CHECKSUM_BYTES);
  let buffer = 0;
  let bits = 0;
  let offset = 0;
  for (const character of text) {
    buffer = (buffer << 5) | ALPHABET.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes[offset] = (buffer >> bits) & 255;
      offset += 1;
      buffer &= (1 << bits) - 1;
    }
  }
  const secret = bytes.slice(0, SECRET_BYTES);
  const expected = await checksum(secret);
  if (expected.some((byte, index) => byte !== bytes[SECRET_BYTES + index]))
    throw new VaultError("INVALID_RECOVERY_KEY");
  return secret;
}
