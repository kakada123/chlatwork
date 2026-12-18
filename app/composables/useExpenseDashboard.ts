import { nextTick, onBeforeUnmount, ref, watch, type Ref } from "vue";
import type { ExpenseRow, ExpenseStoredState } from "../lib/expense-tracker.ts";
import type {
  ExpenseDateRange,
  ExpenseTrendPoint,
} from "../lib/expense-dashboard-view.ts";
import {
  createDefaultBudget,
  getExpenseMonthISO,
  normalizeExpenseStoredState,
  todayISO,
} from "../lib/expense-tracker.ts";
import {
  buildExpenseEntryChanges,
  expenseEntryData,
} from "../lib/expense-entry-changes.ts";
import {
  serverExpenseStore,
  type ExpenseStore,
} from "../lib/expense-vault/expense-store.ts";

export type ExpenseDashboardSummary = {
  itemsCount: number;
  totalIncome: number;
  totalSpent: number;
  categoryBreakdown: { category: string; categoryKey?: string; total: number; percent: number }[];
  dailyTrend?: ExpenseTrendPoint[];
};

function isExpenseDate(day: string) {
  const date = new Date(`${day}T00:00:00Z`);
  return (
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === day
  );
}

export function useExpenseDashboard(
  signedIn: Ref<boolean>,
  // Resolved for every request, because a vault can lock while the dashboard is open.
  store: () => ExpenseStore = () => serverExpenseStore,
) {
  const currency = ref<"USD" | "KHR">("USD");
  const budget = ref(createDefaultBudget());
  const quickExpenseEnabled = ref(false);
  const rows = ref<ExpenseRow[]>([]);
  const summary = ref<ExpenseDashboardSummary | null>(null);
  const month = getExpenseMonthISO();
  const lastDay = new Date(
    Number(month.slice(0, 4)),
    Number(month.slice(5)),
    0,
  ).getDate();
  const dateFrom = ref(`${month}-01`);
  const dateTo = ref(`${month}-${lastDay}`);
  const activeRange = ref({ from: dateFrom.value, to: dateTo.value });
  const hasAppliedFilter = ref(false);
  const loading = ref(false);
  const entryDate = ref(todayISO());
  const searchedRange = ref<ExpenseDateRange | null>(null);
  const loadingEntries = ref(false);
  const entrySearchError = ref("");
  const entryDeleteError = ref("");
  const editingSaving = ref(false);
  const editError = ref("");
  const loadingSummary = ref(false);
  const ready = ref(false);
  const saving = ref(false);
  const error = ref("");
  const saveError = ref("");
  let savedRows: ExpenseRow[] = [];
  let savedProfile = "";
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let savePromise: Promise<boolean> | null = null;
  let editPromise: Promise<boolean> | null = null;
  let summaryRequest = 0;
  let disposed = false;
  const pendingSavedEntries: ExpenseRow[] = [];

  const profileBody = () => ({
    currency: currency.value,
    budgetPeriod: budget.value.period,
    budgetAmount: budget.value.amount,
  });

  async function refreshSummary() {
    if (!signedIn.value || disposed) return;
    const request = ++summaryRequest;
    loadingSummary.value = true;
    try {
      const result = await store().getSummary(activeRange.value);
      if (request === summaryRequest && !disposed) summary.value = result;
    } catch {
      if (request === summaryRequest && !disposed)
        error.value =
          "Could not load the spending summary. Apply the filter to try again.";
    } finally {
      if (request === summaryRequest && !disposed) loadingSummary.value = false;
    }
  }

  function changes() {
    return buildExpenseEntryChanges(rows.value, savedRows);
  }

  async function persist() {
    if (editPromise) {
      await editPromise;
      return await persist();
    }
    if (!signedIn.value || !ready.value) return !signedIn.value;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (savePromise) {
      if (!(await savePromise)) return false;
      return await persist();
    }
    const initialChanges = changes();
    if (
      !initialChanges.upserts.length &&
      !initialChanges.deleted.length &&
      JSON.stringify(profileBody()) === savedProfile
    )
      return true;
    savePromise = (async () => {
      saving.value = true;
      saveError.value = "";
      try {
        // Serialize requests and compare against the submitted snapshot, preserving edits typed during a save.
        while (!disposed) {
          const snapshot = rows.value.map((row) => ({ ...row }));
          const delta = changes();
          const profile = profileBody();
          const profileJSON = JSON.stringify(profile);
          if (
            !delta.upserts.length &&
            !delta.deleted.length &&
            profileJSON === savedProfile
          )
            break;
          if (delta.upserts.length || delta.deleted.length) {
            const result = await store().saveEntries(delta);
            const versions = new Map(
              result.rows.map((row) => [row.id, row.updatedAt]),
            );
            savedRows = snapshot.map((row) => ({
              ...row,
              updatedAt: versions.get(row.id) ?? row.updatedAt,
            }));
            for (const row of rows.value) {
              if (versions.has(row.id)) row.updatedAt = versions.get(row.id);
            }
          }
          if (profileJSON !== savedProfile) {
            await store().saveProfile(profile);
            savedProfile = profileJSON;
          }
        }
        await refreshSummary();
        return true;
      } catch (caught) {
        const status = caught as { statusCode?: number; status?: number };
        saveError.value =
          (status.statusCode ?? status.status) === 409
            ? "This entry changed elsewhere. Your edits are kept here; reload the page to get the latest version."
            : "Could not save changes. Your edits are kept here. Try saving again.";
        return false;
      } finally {
        saving.value = false;
        savePromise = null;
      }
    })();
    return await savePromise;
  }

  watch(
    [rows, currency, budget],
    () => {
      if (!ready.value || !signedIn.value || loading.value || saveError.value)
        return;
      const delta = changes();
      if (
        !delta.upserts.length &&
        !delta.deleted.length &&
        JSON.stringify(profileBody()) === savedProfile
      )
        return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => void persist(), 700);
    },
    { deep: true },
  );

  async function applyFilter() {
    if (!dateFrom.value || !dateTo.value || dateFrom.value > dateTo.value) {
      error.value = "Choose a valid start and end date.";
      return;
    }
    if (
      loading.value ||
      loadingEntries.value ||
      editingSaving.value ||
      !ready.value
    )
      return;
    if (signedIn.value && !(await persist())) return;
    if (loading.value || loadingEntries.value || editingSaving.value) return;
    const range = { from: dateFrom.value, to: dateTo.value };
    error.value = "";
    loading.value = true;
    summaryRequest += 1;
    loadingSummary.value = false;
    try {
      if (signedIn.value)
        summary.value = await store().getSummary(range);
      activeRange.value = range;
      hasAppliedFilter.value = true;
      await nextTick();
    } catch {
      error.value =
        "Could not load expenses for these dates. Try applying the filter again.";
    } finally {
      loading.value = false;
      for (const row of pendingSavedEntries.splice(0)) acceptSavedEntry(row);
    }
  }

  async function searchEntries(from = entryDate.value, to = from) {
    if (!isExpenseDate(from) || !isExpenseDate(to) || from > to) {
      entrySearchError.value = "products.expenses.invalid_history_dates";
      return false;
    }
    if (
      !ready.value ||
      loading.value ||
      loadingEntries.value ||
      editingSaving.value
    )
      return false;
    loadingEntries.value = true;
    entrySearchError.value = "";
    entryDeleteError.value = "";
    const range = { from, to };
    try {
      if (signedIn.value && !(await persist())) return false;
      if (signedIn.value) {
        const entries = await store().getEntries(range);
        if (disposed) return false;
        savedRows = entries.map((row) => ({ ...row }));
        rows.value = entries;
      }
      searchedRange.value = range;
      if (from === to) entryDate.value = from;
      await nextTick();
      return true;
    } catch {
      entrySearchError.value = "products.expenses.history_load_failed";
      return false;
    } finally {
      loadingEntries.value = false;
      for (const row of pendingSavedEntries.splice(0)) acceptSavedEntry(row);
    }
  }

  function isInEntryHistory(date: string) {
    const range = searchedRange.value;
    return range && date >= range.from && date <= range.to;
  }

  async function mutateEntry(
    write: () => Promise<void>,
    reportError: (conflict: boolean) => void,
  ) {
    if (
      !ready.value ||
      disposed ||
      loading.value ||
      editingSaving.value ||
      loadingEntries.value
    )
      return false;

    // Reserve the list while flushing autosave, then publish the mutation for callers that need to wait.
    editingSaving.value = true;
    try {
      if (!(await persist()) || disposed) return false;
      editPromise = (async () => {
        try {
          await write();
          await nextTick();
          await refreshSummary();
          return true;
        } catch (caught) {
          const status = caught as { statusCode?: number; status?: number } | null;
          reportError((status?.statusCode ?? status?.status) === 409);
          return false;
        }
      })();
      return await editPromise;
    } finally {
      editPromise = null;
      editingSaving.value = false;
    }
  }

  async function updateEntry(draft: ExpenseRow) {
    if (!draft.id) return false;
    editError.value = "";
    const updated = await mutateEntry(
      async () => {
        let saved = { ...draft };
        if (signedIn.value) {
          const result = await store().saveEntries({
            upserts: [
              {
                id: draft.id,
                updatedAt: draft.updatedAt,
                ...expenseEntryData(draft),
              },
            ],
            deleted: [],
          });
          const resultRow = result.rows.find((row) => row.id === draft.id);
          if (!resultRow) throw new Error("Missing saved entry");
          saved = resultRow;
        }
        // Signed-in history only holds the queried period. Guest rows also feed the local summary.
        if (
          signedIn.value &&
          searchedRange.value &&
          !isInEntryHistory(saved.date)
        ) {
          savedRows = savedRows.filter((row) => row.id !== saved.id);
          rows.value = rows.value.filter((row) => row.id !== saved.id);
        } else {
          savedRows = savedRows.map((row) =>
            row.id === saved.id ? { ...saved } : row,
          );
          rows.value = rows.value.map((row) =>
            row.id === saved.id ? { ...saved } : row,
          );
        }
      },
      (conflict) => {
        editError.value = conflict
          ? "This entry changed elsewhere. Close this dialog and search again to load the latest version."
          : "Could not save this entry. Your changes are still in this dialog. Try again.";
      },
    );
    if (!updated && !editError.value) editError.value = saveError.value;
    return updated;
  }

  async function deleteEntry(row: ExpenseRow) {
    const { id, updatedAt } = row;
    if (!id || !updatedAt || !signedIn.value) return false;
    const isCurrent = rows.value.some(
      (current) => current.id === id && current.updatedAt === updatedAt,
    );
    if (!isCurrent) return false;
    entryDeleteError.value = "";
    return await mutateEntry(
      async () => {
        await store().saveEntries({
          upserts: [],
          deleted: [{ id, updatedAt }],
        });
        // Update the saved snapshot first so autosave doesn't send the deletion a second time.
        savedRows = savedRows.filter((current) => current.id !== id);
        rows.value = rows.value.filter((current) => current.id !== id);
      },
      (conflict) => {
        entryDeleteError.value = conflict
          ? "products.expenses.delete_entry_conflict"
          : "products.expenses.delete_entry_failed";
      },
    );
  }

  async function initialize(example?: ExpenseStoredState | null) {
    if (example) {
      currency.value = example.currency;
      budget.value = example.budget;
      rows.value = example.rows.map((row) => ({
        ...row,
        id: crypto.randomUUID(),
      }));
    } else if (signedIn.value) {
      const request = clearCount;
      try {
        const profile = normalizeExpenseStoredState(
          await store().getProfile(),
        );
        // The vault locked while this was loading; showing it now would undo the lock.
        if (request !== clearCount) return;
        if (!profile) throw new Error("Invalid expense profile");
        currency.value = profile.currency;
        budget.value = profile.budget;
        quickExpenseEnabled.value = profile.quickExpenseEnabled;
      } catch {
        if (request !== clearCount) return;
        error.value =
          "Could not load your expense dashboard. Reload the page to try again.";
        return;
      }
    }
    savedProfile = JSON.stringify(profileBody());
    await nextTick();
    ready.value = true;
    // Show the selected day's read-only entries immediately; opening the page must not hide saved records behind Search.
    await Promise.all([
      searchEntries(),
      !example ? refreshSummary() : Promise.resolve(),
    ]);
  }

  async function appendRows(entries: ExpenseRow[]) {
    rows.value = [
      ...rows.value,
      ...entries.map((row) => ({
        ...row,
        id: row.id ?? crypto.randomUUID(),
        updatedAt: undefined,
      })),
    ];
    await nextTick();
    return await persist();
  }

  function acceptSavedEntry(row: ExpenseRow) {
    if (editPromise) {
      void editPromise.then(() => acceptSavedEntry(row));
      return;
    }
    if (saving.value && savePromise) {
      void savePromise.then(() => acceptSavedEntry(row));
      return;
    }
    if (loading.value || loadingEntries.value) {
      pendingSavedEntries.push(row);
      return;
    }
    // Floating quick entry already saved this row; mirroring it must never issue another write.
    if (
      isInEntryHistory(row.date) &&
      row.id &&
      !rows.value.some((item) => item.id === row.id)
    ) {
      savedRows.push({ ...row });
      rows.value = [...rows.value, row];
    }
    void refreshSummary();
  }

  /** Removes every decrypted value from the page when the vault locks. */
  let clearCount = 0;
  function clear() {
    clearCount += 1;
    ready.value = false;
    summaryRequest += 1;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    savedRows = [];
    savedProfile = "";
    pendingSavedEntries.length = 0;
    rows.value = [];
    summary.value = null;
    budget.value = createDefaultBudget();
    searchedRange.value = null;
    loadingSummary.value = false;
    for (const message of [error, saveError, editError, entrySearchError, entryDeleteError])
      message.value = "";
  }

  onBeforeUnmount(() => {
    disposed = true;
    summaryRequest += 1;
    if (saveTimer) clearTimeout(saveTimer);
  });

  return {
    currency,
    budget,
    quickExpenseEnabled,
    rows,
    summary,
    dateFrom,
    dateTo,
    activeRange,
    hasAppliedFilter,
    loading,
    entryDate,
    searchedRange,
    loadingEntries,
    entrySearchError,
    entryDeleteError,
    editingSaving,
    editError,
    loadingSummary,
    ready,
    saving,
    error,
    saveError,
    persist,
    applyFilter,
    searchEntries,
    updateEntry,
    deleteEntry,
    initialize,
    appendRows,
    acceptSavedEntry,
    clear,
  };
}
