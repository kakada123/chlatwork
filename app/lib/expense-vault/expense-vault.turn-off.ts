import { VaultError } from "../encryption/crypto/crypto.types.ts";
import { createMemoryCache } from "../encryption/synchronization/envelope-cache.ts";
import { EncryptedSyncService } from "../encryption/synchronization/encrypted-sync.service.ts";
import type { VaultSession } from "../encryption/vault/vault.store.ts";
import {
  httpStatus,
  type RemoteVault,
  type VaultTransport,
} from "../encryption/vault/vault.types.ts";
import {
  decodeExpensePayload,
  type EntryPayload,
  type ExpensePayload,
  type LegacyInputPayload,
  type ProfilePayload,
} from "./expense-vault.codec.ts";

export type PlaintextExpenses = {
  vaultId: string;
  /** The last change these were decrypted from. The server refuses the switch after a later one. */
  lastSeq: number;
  profile: {
    currency: "USD" | "KHR";
    rangeMode: "all" | "month" | "week" | "today";
    budgetPeriod: "monthly" | "weekly";
    budgetAmount: string;
    raw: string;
  };
  /** In list order. */
  entries: Array<Omit<EntryPayload, "v" | "position"> & { id: string }>;
};
export interface ExpenseTurnOffTransport extends VaultTransport {
  restorePlaintext(body: PlaintextExpenses): Promise<RemoteVault>;
}

/** Below what the server accepts, so a vault that is too large is refused here with a reason. */
export const PLAINTEXT_BODY_LIMIT_BYTES = 3_800_000;
const RANGE_MODES = ["all", "month", "week", "today"] as const;

/**
 * Turns encryption off. Everything is downloaded again and decrypted with `session`, and the
 * server replaces the vault with the result in one step: until that step succeeds the account
 * stays encrypted and no plaintext is stored anywhere, so an interruption changes nothing.
 */
export async function restorePlaintext(options: {
  session: VaultSession;
  transport: ExpenseTurnOffTransport;
}): Promise<RemoteVault> {
  const { session, transport } = options;
  let lastSeq = 0;
  // Starts from nothing instead of this device's copy: only what the server stores now counts.
  const sync = new EncryptedSyncService<ExpensePayload>({
    session,
    transport: {
      getVault: () => transport.getVault(),
      createVault: (body) => transport.createVault(body),
      replaceKeys: (body) => transport.replaceKeys(body),
      retireKeys: (body) => transport.retireKeys(body),
      saveRecords: (changes) => transport.saveRecords(changes),
      getRecords: async (since) => {
        const page = await transport.getRecords(since);
        lastSeq = page.lastSeq;
        return page;
      },
    },
    cache: createMemoryCache(),
    decode: decodeExpensePayload,
  });
  await sync.open();

  const records = [...sync.records.values()];
  const entries = records
    .filter((record) => record.recordType === "entry")
    .map((record) => ({ id: record.id, value: record.value as EntryPayload }))
    .sort(
      (left, right) =>
        left.value.position - right.value.position ||
        left.id.localeCompare(right.id),
    );
  const profile = sync.records.get(session.context.ownerId)?.value as
    | ProfilePayload
    | undefined;
  const rangeMode = RANGE_MODES.find((mode) => mode === profile?.rangeMode);
  const body: PlaintextExpenses = {
    vaultId: session.context.vaultId,
    lastSeq,
    profile: {
      currency: profile?.currency ?? "USD",
      rangeMode: rangeMode ?? "month",
      budgetPeriod: profile?.budgetPeriod ?? "monthly",
      budgetAmount: profile?.budgetAmount ?? "",
      raw: records
        .filter((record) => record.recordType === "legacy-input")
        .map((record) => record.value as LegacyInputPayload)
        .sort((left, right) => left.index - right.index)
        .map((chunk) => chunk.text)
        .join(""),
    },
    entries: entries.map(({ id, value }) => ({
      id,
      type: value.type,
      date: value.date,
      category: value.category,
      ...(value.customCategory ? { customCategory: value.customCategory } : {}),
      note: value.note,
      showNote: value.showNote,
      amount: value.amount,
    })),
  };
  if (
    new TextEncoder().encode(JSON.stringify(body)).length >
    PLAINTEXT_BODY_LIMIT_BYTES
  )
    throw new VaultError("VAULT_TOO_LARGE");
  try {
    return await transport.restorePlaintext(body);
  } catch (error) {
    // An entry was added or changed on another device after this one read them.
    throw httpStatus(error) === 409 ? new VaultError("CONFLICT") : error;
  }
}
