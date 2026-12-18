import type { ExpenseDashboardSummary } from "../../composables/useExpenseDashboard.ts";
import type { expenseEntryData } from "../expense-entry-changes.ts";
import type { Budget, ExpenseCurrency, ExpenseRow } from "../expense-tracker.ts";

export type ExpenseRange = { from: string; to: string };
export type ExpenseProfileInput = {
  currency: ExpenseCurrency;
  budgetPeriod: Budget["period"];
  budgetAmount: string;
};
export type ExpenseChanges = {
  upserts: (ReturnType<typeof expenseEntryData> & {
    id: string;
    updatedAt?: string;
  })[];
  deleted: { id: string; updatedAt: string }[];
};

/** Where the dashboard reads and writes. The server and the encrypted vault are interchangeable. */
export interface ExpenseStore {
  getProfile(): Promise<unknown>;
  saveProfile(profile: ExpenseProfileInput): Promise<unknown>;
  getSummary(range: ExpenseRange): Promise<ExpenseDashboardSummary>;
  getEntries(range: ExpenseRange): Promise<ExpenseRow[]>;
  saveEntries(changes: ExpenseChanges): Promise<{ rows: ExpenseRow[] }>;
}

export const serverExpenseStore: ExpenseStore = {
  getProfile: () => $fetch("/api/expenses/profile"),
  saveProfile: (profile) =>
    $fetch("/api/expenses/profile", { method: "PUT", body: profile }),
  getSummary: (range) =>
    $fetch<ExpenseDashboardSummary>("/api/expenses/summary", { query: range }),
  getEntries: (range) =>
    $fetch<ExpenseRow[]>("/api/expenses/entries", { query: range }),
  saveEntries: (changes) =>
    $fetch<{ rows: ExpenseRow[] }>("/api/expenses/entries", {
      method: "PATCH",
      body: changes,
    }),
};
