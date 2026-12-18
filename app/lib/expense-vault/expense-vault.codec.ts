import { VaultError } from "../encryption/crypto/crypto.types.ts";
import type { Budget, ExpenseCurrency, MoneyType } from "../expense-tracker.ts";

/** Binds every key and record to the Expense Tracker. Another ChlatWork app must use its own. */
export const EXPENSE_VAULT_NAMESPACE = "expenses";

export type EntryPayload = {
  v: 1;
  type: MoneyType;
  date: string;
  category: string;
  customCategory?: string;
  note: string;
  showNote: boolean;
  amount: string;
  /** Keeps the list order entries had on the server. */
  position: number;
};
export type ProfilePayload = {
  v: 1;
  currency: ExpenseCurrency;
  rangeMode: string;
  budgetPeriod: Budget["period"];
  budgetAmount: string;
};
/** Old pasted text has no screen any more, but a migration must not be the thing that loses it. */
export type LegacyInputPayload = {
  v: 1;
  index: number;
  total: number;
  text: string;
};
export type ExpensePayload = EntryPayload | ProfilePayload | LegacyInputPayload;

const AMOUNT = /^(?:|(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?)$/;

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max;

function isDateOrEmpty(value: unknown) {
  if (value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

/**
 * The server used to validate these fields and no longer can. Fields are always written in one
 * order, so two equal payloads also serialize to equal JSON.
 */
export function entryPayload(
  input: Partial<Omit<EntryPayload, "v">>,
): EntryPayload | null {
  const { type, date, category, customCategory, note, showNote, amount, position } =
    input;
  if (
    (type !== "expense" && type !== "income") ||
    !isDateOrEmpty(date) ||
    !isText(category, 120) ||
    (customCategory !== undefined && !isText(customCategory, 120)) ||
    !isText(note, 500) ||
    typeof showNote !== "boolean" ||
    !isText(amount, 64) ||
    !AMOUNT.test(amount) ||
    !Number.isSafeInteger(position)
  )
    return null;
  return {
    v: 1,
    type,
    date: date!,
    category,
    ...(customCategory ? { customCategory } : {}),
    note,
    showNote,
    amount,
    position: position!,
  };
}

export function profilePayload(
  input: Partial<Omit<ProfilePayload, "v">>,
): ProfilePayload | null {
  const { currency, rangeMode, budgetPeriod, budgetAmount } = input;
  if (
    (currency !== "USD" && currency !== "KHR") ||
    !isText(rangeMode, 16) ||
    (budgetPeriod !== "monthly" && budgetPeriod !== "weekly") ||
    !isText(budgetAmount, 64) ||
    !AMOUNT.test(budgetAmount)
  )
    return null;
  return { v: 1, currency, rangeMode, budgetPeriod, budgetAmount };
}

export function decodeExpensePayload(
  value: unknown,
  recordType: string,
): ExpensePayload {
  const input = value as { v?: unknown } | null;
  if (!input || typeof input !== "object") throw new VaultError("TAMPERED");
  // Written by a newer app version: refuse it rather than drop fields this version cannot see.
  if (input.v !== 1) throw new VaultError("UNSUPPORTED_VERSION");
  let payload: ExpensePayload | null = null;
  if (recordType === "entry")
    payload = entryPayload(input as Partial<EntryPayload>);
  if (recordType === "profile")
    payload = profilePayload(input as Partial<ProfilePayload>);
  if (recordType === "legacy-input") {
    const { index, total, text } = input as Partial<LegacyInputPayload>;
    if (
      Number.isSafeInteger(index) &&
      Number.isSafeInteger(total) &&
      typeof text === "string"
    )
      payload = { v: 1, index: index!, total: total!, text };
  }
  if (!payload) throw new VaultError("TAMPERED");
  return payload;
}
