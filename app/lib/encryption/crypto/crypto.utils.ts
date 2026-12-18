import { MAX_RECORD_BYTES, PADDING_BLOCK_BYTES } from "./crypto.constants.ts";
import { VaultError, type Bytes } from "./crypto.types.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export const utf8 = (value: string): Bytes => encoder.encode(value) as Bytes;

export function subtle(): SubtleCrypto {
  // Missing on plain-HTTP origins. There is deliberately no fallback cipher.
  const available = globalThis.crypto?.subtle;
  if (!available) throw new VaultError("UNSUPPORTED_BROWSER");
  return available;
}

export function randomBytes(length: number): Bytes {
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8_192)
    binary += String.fromCharCode(...bytes.subarray(index, index + 8_192));
  return btoa(binary);
}

export function fromBase64(value: string): Bytes {
  let binary: string;
  try {
    binary = atob(value);
  } catch {
    throw new VaultError("TAMPERED");
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1)
    bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** JSON arrays give every field an unambiguous boundary, unlike joining values with a separator. */
export const authenticatedData = (fields: readonly (string | number)[]) =>
  utf8(JSON.stringify(fields));

/** Best effort only: engines may already have copied the buffer, and strings cannot be cleared. */
export const wipe = (bytes: Uint8Array) => void bytes.fill(0);

export function padPayload(value: unknown): Bytes {
  const content = utf8(JSON.stringify(value));
  const size =
    Math.ceil((content.length + 4) / PADDING_BLOCK_BYTES) * PADDING_BLOCK_BYTES;
  if (size > MAX_RECORD_BYTES) throw new VaultError("RECORD_TOO_LARGE");
  const padded = new Uint8Array(size);
  new DataView(padded.buffer).setUint32(0, content.length);
  padded.set(content, 4);
  return padded;
}

export function unpadPayload(bytes: Uint8Array): unknown {
  const length =
    bytes.length >= 4
      ? new DataView(bytes.buffer, bytes.byteOffset).getUint32(0)
      : Number.POSITIVE_INFINITY;
  if (length > bytes.length - 4) throw new VaultError("TAMPERED");
  try {
    return JSON.parse(decoder.decode(bytes.subarray(4, 4 + length)));
  } catch {
    throw new VaultError("TAMPERED");
  }
}
