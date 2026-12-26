import type {
  ExistingVault,
  RecordPage,
  RemoteVault,
} from "../encryption/vault/vault.types.ts";
import type {
  ExpenseMigrationTransport,
  LegacyPage,
} from "./expense-vault.migration.ts";
import type { ExpenseTurnOffTransport } from "./expense-vault.turn-off.ts";

export type EraseAction = "CANCEL_MIGRATION" | "ERASE_ENCRYPTED_DATA";
export type ExpenseVaultTransport = ExpenseMigrationTransport &
  ExpenseTurnOffTransport & {
  erase(vaultId: string, action: EraseAction): Promise<RemoteVault>;
};

const BASE = "/api/expenses/vault";

/** Retries are owned by the callers, which can tell a lost response from a rejected write. */
export function createExpenseVaultTransport(): ExpenseVaultTransport {
  const send = <T>(path: string, method: "POST" | "PUT" | "DELETE", body: object) =>
    $fetch<T>(`${BASE}${path}`, { method, body, retry: 0 });
  return {
    getVault: () => $fetch<RemoteVault>(BASE),
    createVault: (body) => send<ExistingVault>("", "POST", body),
    replaceKeys: (body) => send<ExistingVault>("/keys", "PUT", body),
    retireKeys: (body) => send<ExistingVault>("/keys/retire", "POST", body),
    getRecords: (since) =>
      $fetch<RecordPage>(`${BASE}/records`, { query: { since } }),
    saveRecords: (changes) => send("/records", "POST", changes),
    getLegacy: (after) =>
      $fetch<LegacyPage>(`${BASE}/legacy`, {
        query: after === undefined ? {} : { after },
      }),
    commitMigration: (body) => send<ExistingVault>("/commit", "POST", body),
    restorePlaintext: (body) => send<RemoteVault>("/plaintext", "POST", body),
    erase: (vaultId, action) =>
      send<RemoteVault>("", "DELETE", { vaultId, action }),
  };
}
