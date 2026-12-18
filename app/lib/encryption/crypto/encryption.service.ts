import {
  AES_GCM_ALGORITHM,
  ENCRYPTION_VERSION,
  NONCE_BYTES,
  TAG_BITS,
} from "./crypto.constants.ts";
import {
  VaultError,
  type Bytes,
  type EncryptedRecord,
  type RecordHeader,
  type VaultContext,
} from "./crypto.types.ts";
import {
  authenticatedData,
  fromBase64,
  padPayload,
  randomBytes,
  subtle,
  toBase64,
  unpadPayload,
  wipe,
} from "./crypto.utils.ts";

/**
 * Every field the server could swap is authenticated. Moving ciphertext to another account, record,
 * type, key version, or revision makes decryption fail instead of showing someone the wrong data.
 */
const recordData = (context: VaultContext, header: RecordHeader) =>
  authenticatedData([
    "chlatwork.vault.record",
    header.encryptionVersion,
    context.namespace,
    context.ownerId,
    context.vaultId,
    header.recordType,
    header.id,
    header.keyVersion,
    header.revision,
  ]);

export function assertSupportedVersion(value: {
  encryptionVersion: number;
  algorithm: string;
}) {
  // Add a branch per version here; older records stay readable while new writes use the latest.
  if (
    value.encryptionVersion !== ENCRYPTION_VERSION ||
    value.algorithm !== AES_GCM_ALGORITHM
  )
    throw new VaultError("UNSUPPORTED_VERSION");
}

export async function encryptRecord(
  context: VaultContext,
  key: CryptoKey,
  target: Pick<RecordHeader, "id" | "recordType" | "revision" | "keyVersion">,
  value: unknown,
): Promise<EncryptedRecord> {
  const header: RecordHeader = {
    id: target.id,
    recordType: target.recordType,
    revision: target.revision,
    encryptionVersion: ENCRYPTION_VERSION,
    keyVersion: target.keyVersion,
    algorithm: AES_GCM_ALGORITHM,
  };
  const nonce: Bytes = randomBytes(NONCE_BYTES);
  const plaintext = padPayload(value);
  try {
    const ciphertext = await subtle().encrypt(
      {
        name: "AES-GCM",
        iv: nonce,
        additionalData: recordData(context, header),
        tagLength: TAG_BITS,
      },
      key,
      plaintext,
    );
    return {
      ...header,
      nonce: toBase64(nonce),
      ciphertext: toBase64(new Uint8Array(ciphertext)),
    };
  } finally {
    wipe(plaintext);
  }
}

export async function decryptRecord(
  context: VaultContext,
  key: CryptoKey,
  record: EncryptedRecord,
): Promise<unknown> {
  assertSupportedVersion(record);
  let plaintext: Bytes;
  try {
    plaintext = new Uint8Array(
      await subtle().decrypt(
        {
          name: "AES-GCM",
          iv: fromBase64(record.nonce),
          additionalData: recordData(context, record),
          tagLength: TAG_BITS,
        },
        key,
        fromBase64(record.ciphertext),
      ),
    );
  } catch {
    throw new VaultError("TAMPERED");
  }
  try {
    return unpadPayload(plaintext);
  } finally {
    wipe(plaintext);
  }
}
