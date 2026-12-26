import type { InjectionKey } from "vue";
import type { ExpenseStore } from "./expense-store.ts";

/**
 * Provided only by the protected calendar page of the Expense Tracker application. With it the
 * calendar reads and writes through the unlocked vault; without it, it never sees decrypted data.
 */
export const VAULT_CALENDAR: InjectionKey<{ store: ExpenseStore }> = Symbol("vault-calendar");
