import type { EncryptedRecord, WrappedKey } from "../crypto/crypto.types.ts";

export type RemoteVault =
  | { status: "NONE"; setupEnabled: boolean }
  | {
      vaultId: string;
      status: "MIGRATING" | "ACTIVE";
      keyVersion: number;
      revision: number;
      keys: WrappedKey[];
    };
export type ExistingVault = Exclude<RemoteVault, { status: "NONE" }>;

/** A stored record as returned by the server. Tombstones carry no ciphertext. */
export type StoredRecord = Omit<EncryptedRecord, "nonce" | "ciphertext"> & {
  ownerId: string;
  nonce: string | null;
  ciphertext: string | null;
  deleted: boolean;
  changeSeq: number;
};

export type RecordPage = {
  records: StoredRecord[];
  cursor: number;
  hasMore: boolean;
  lastSeq: number;
  vaultId: string;
};

export type RecordDeletion = { id: string; revision: number };
export type RecordChanges = {
  upserts: EncryptedRecord[];
  deletes: RecordDeletion[];
};

/** Names the vault a write was made for, and whether it belongs to the first migration. */
export type RecordWrite = RecordChanges & { vaultId: string; migrating: boolean };

/** The only surface between the vault and a server. It can carry nothing but ciphertext and metadata. */
export interface VaultTransport {
  getVault(): Promise<RemoteVault>;
  createVault(body: { vaultId: string; keys: WrappedKey[] }): Promise<ExistingVault>;
  replaceKeys(body: {
    vaultId: string;
    expectedRevision: number;
    keyVersion: number;
    keys: WrappedKey[];
  }): Promise<ExistingVault>;
  retireKeys(body: {
    vaultId: string;
    expectedRevision: number;
  }): Promise<ExistingVault>;
  getRecords(since: number): Promise<RecordPage>;
  saveRecords(
    changes: RecordWrite,
  ): Promise<{ previousSeq: number; lastSeq: number }>;
}

export function httpStatus(error: unknown): number | undefined {
  const value = error as { statusCode?: number; status?: number } | null;
  return value?.statusCode ?? value?.status;
}
