import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from "vue";
import {
  buildCalendarFinanceDays,
  calendarMonthRange,
  readCalendarFinancePreference,
  summarizeCalendarEntries,
  writeCalendarFinancePreference,
  type CalendarFinanceDay,
  type CalendarFinanceTotals,
} from "../lib/calendar-finance.ts";
import { expenseEntryData } from "../lib/expense-entry-changes.ts";
import {
  normalizeExpenseStoredState,
  type ExpenseCurrency,
  type ExpenseRow,
} from "../lib/expense-tracker.ts";
import {
  serverExpenseStore,
  type ExpenseStore,
} from "../lib/expense-vault/expense-store.ts";
import { createExpenseVaultTransport } from "../lib/expense-vault/expense-vault.transport.ts";
import { subtractMoney } from "../lib/money.ts";

/**
 * "encrypted" means this account keeps its expenses in an end-to-end encrypted vault. Those can
 * only be opened on the tracker's protected page, so the calendar shows a pointer instead.
 */
export type CalendarFinanceStatus = "off" | "loading" | "ready" | "encrypted" | "error";

type FinanceOptions = {
  /** Null while signed out, which also clears everything that was loaded. */
  userId: Ref<string | null>;
  year: Ref<number>;
  month: Ref<number>;
  /** The selected civil date as YYYY-MM-DD, the same key expense entries are filed under. */
  selectedDate: Ref<string>;
  store?: ExpenseStore;
  hasVault?: () => Promise<boolean>;
  /**
   * For the protected calendar, which exists to show amounts: they are always on there, and the
   * choice remembered for the ordinary calendar is left alone.
   */
  pinned?: boolean;
  storage?: () => Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
};

const EMPTY_TOTALS: CalendarFinanceTotals = { income: 0, spent: 0, net: 0 };
const statusOf = (error: unknown) => {
  const failure = error as { statusCode?: number; status?: number } | null;
  return failure?.statusCode ?? failure?.status;
};

export function useCalendarFinance(options: FinanceOptions) {
  const store = options.store ?? serverExpenseStore;
  const hasVault =
    options.hasVault ??
    (async () => (await createExpenseVaultTransport().getVault()).status !== "NONE");
  const storage =
    options.storage ??
    (() => (typeof localStorage === "undefined" ? null : localStorage));

  const enabled = ref(false);
  const status = ref<CalendarFinanceStatus>("off");
  const currency = ref<ExpenseCurrency>("USD");
  const days = shallowRef(new Map<string, CalendarFinanceDay>());
  const monthTotals = ref<CalendarFinanceTotals>({ ...EMPTY_TOTALS });
  const entries = ref<ExpenseRow[]>([]);
  const entriesDate = ref("");
  const entriesLoading = ref(false);
  /** Translation keys, so the page can show them in the calendar's own language. */
  const entriesError = ref("");
  const actionError = ref("");
  const busy = ref(false);

  let access: "unknown" | "account" | "encrypted" = "unknown";
  let accessLookup: Promise<void> | null = null;
  let generation = 0;
  let monthRequest = 0;
  let dayRequest = 0;
  let loadedAt = 0;
  let pendingDay = "";
  let started = false;
  let disposed = false;
  const dayCache = new Map<string, ExpenseRow[]>();

  const active = computed(() => enabled.value && Boolean(options.userId.value));
  const visible = computed(() => active.value && status.value === "ready");
  const dayTotals = computed(() => summarizeCalendarEntries(entries.value));

  function forget() {
    generation += 1;
    monthRequest += 1;
    dayRequest += 1;
    dayCache.clear();
    pendingDay = "";
    days.value = new Map();
    monthTotals.value = { ...EMPTY_TOTALS };
    entries.value = [];
    entriesDate.value = "";
    entriesLoading.value = false;
    entriesError.value = "";
    actionError.value = "";
    status.value = "off";
  }

  /** Decides once per account where its expenses live. It never falls back to plaintext on doubt. */
  function resolveAccess() {
    if (access !== "unknown") return Promise.resolve();
    const current = generation;
    accessLookup ??= (async () => {
      const encrypted = await hasVault();
      const profile = encrypted
        ? null
        : normalizeExpenseStoredState(await store.getProfile());
      if (current !== generation) return;
      if (!encrypted && !profile) throw new Error("Invalid expense profile");
      if (profile) currency.value = profile.currency;
      access = encrypted ? "encrypted" : "account";
    })().finally(() => (accessLookup = null));
    return accessLookup;
  }

  async function loadMonth() {
    const request = ++monthRequest;
    // The whole month, daily totals included, arrives in this one aggregated request.
    const summary = await store.getSummary(
      calendarMonthRange(options.year.value, options.month.value),
    );
    if (request !== monthRequest || disposed) return;
    days.value = buildCalendarFinanceDays(summary.dailyTrend);
    monthTotals.value = {
      income: summary.totalIncome,
      spent: summary.totalSpent,
      net: subtractMoney(summary.totalIncome, summary.totalSpent),
    };
  }

  async function loadDay(recheck = true) {
    const date = options.selectedDate.value;
    // Selecting a date in another month asks twice: once for the date, once for the month.
    if (pendingDay === date) return;
    const request = ++dayRequest;
    entriesError.value = "";
    const cached = dayCache.get(date);
    if (cached) {
      entries.value = cached;
      entriesDate.value = date;
      entriesLoading.value = false;
      pendingDay = "";
      return;
    }
    entriesLoading.value = true;
    pendingDay = date;
    try {
      const rows = await store.getEntries({ from: date, to: date });
      if (request !== dayRequest || disposed) return;
      dayCache.set(date, rows);
      entries.value = rows;
      entriesDate.value = date;
    } catch (error) {
      if (request !== dayRequest || disposed) return;
      entries.value = [];
      entriesDate.value = date;
      pendingDay = "";
      if (statusOf(error) === 409 && recheck) await recheckAccess();
      else entriesError.value = "tools.khmerCalendar.finance.loadDayFailed";
    } finally {
      if (request === dayRequest) {
        entriesLoading.value = false;
        pendingDay = "";
      }
    }
  }

  /** A 409 means a vault appeared after this page decided the account had none. Asked once only. */
  async function recheckAccess() {
    access = "unknown";
    await load(true);
  }

  async function load(rechecked = false) {
    if (!active.value || disposed) return;
    const current = generation;
    if (status.value !== "ready") status.value = "loading";
    try {
      await resolveAccess();
      if (current !== generation || !active.value) return;
      if (access === "encrypted") {
        status.value = "encrypted";
        return;
      }
      await loadMonth();
      if (current !== generation) return;
      status.value = "ready";
      loadedAt = Date.now();
      void loadDay(!rechecked);
    } catch (error) {
      if (current !== generation || disposed) return;
      if (statusOf(error) === 409 && !rechecked) return await recheckAccess();
      status.value = "error";
    }
  }

  /** Re-reads the month and the selected day, e.g. after the tracker changed them in another tab. */
  async function refresh(minimumAgeMs = 0) {
    if (!active.value || busy.value) return;
    if (status.value === "loading" || Date.now() - loadedAt < minimumAgeMs) return;
    dayCache.clear();
    await load();
  }

  function setEnabled(next: boolean) {
    const userId = options.userId.value;
    if (!userId || options.pinned) return;
    writeCalendarFinancePreference(storage(), userId, next);
    enabled.value = next;
  }

  async function change(dates: string[], write: () => Promise<unknown>) {
    // One write at a time: a second tap on Save must never create a second entry.
    if (busy.value || !visible.value) return false;
    busy.value = true;
    actionError.value = "";
    const current = generation;
    try {
      await write();
    } catch (error) {
      if (current === generation && !disposed) {
        const conflict = statusOf(error) === 409;
        actionError.value = conflict
          ? "tools.khmerCalendar.finance.changedElsewhere"
          : "tools.khmerCalendar.finance.saveFailed";
        if (conflict) {
          busy.value = false;
          dayCache.clear();
          await recheckAccess();
        }
      }
      return false;
    } finally {
      busy.value = false;
    }
    if (current !== generation || disposed) return true;
    // A moved entry changes two days, so both the old and the new date are re-read.
    for (const date of dates) dayCache.delete(date);
    await Promise.all([
      loadMonth().catch(() => {
        status.value = "error";
      }),
      loadDay(),
    ]);
    return true;
  }

  /** Creates the entry when it has no saved version yet, otherwise updates that exact version. */
  function saveEntry(row: ExpenseRow, previousDate = row.date) {
    const { id } = row;
    if (!id) return Promise.resolve(false);
    return change([previousDate, row.date], async () => {
      const result = await store.saveEntries({
        upserts: [{ id, updatedAt: row.updatedAt, ...expenseEntryData(row) }],
        deleted: [],
      });
      if (!result.rows.some((saved) => saved.id === id))
        throw new Error("Missing saved entry");
    });
  }

  function deleteEntry(row: ExpenseRow) {
    const { id, updatedAt } = row;
    if (!id || !updatedAt) return Promise.resolve(false);
    return change([row.date], () =>
      store.saveEntries({ upserts: [], deleted: [{ id, updatedAt }] }),
    );
  }

  function restorePreference() {
    const userId = options.userId.value;
    enabled.value =
      started && userId
        ? options.pinned || readCalendarFinancePreference(storage(), userId)
        : false;
  }

  /**
   * Called once the page is mounted. The preference lives in the browser, so reading it earlier
   * would make the first client render differ from the server's.
   */
  function start() {
    started = true;
    restorePreference();
  }

  watch(options.userId, () => {
    access = "unknown";
    forget();
    restorePreference();
  });
  // Nothing is requested until the account turns the toggle on.
  watch(
    active,
    (on) => {
      if (on) void load();
      else forget();
    },
    { immediate: true },
  );
  watch([options.year, options.month], () => {
    if (!active.value || access === "encrypted") return;
    // Another month's amounts must not sit under this month's dates while the request is open.
    days.value = new Map();
    monthTotals.value = { ...EMPTY_TOTALS };
    void load();
  });
  watch(options.selectedDate, () => {
    if (visible.value) void loadDay();
  });

  onBeforeUnmount(() => {
    disposed = true;
    forget();
  });

  return {
    enabled: computed(() => enabled.value),
    status: computed(() => status.value),
    /** True only while amounts are actually on screen. */
    visible,
    currency: computed(() => currency.value),
    days: computed(() => days.value),
    monthTotals: computed(() => monthTotals.value),
    entries: computed(() => entries.value),
    entriesDate: computed(() => entriesDate.value),
    entriesLoading: computed(() => entriesLoading.value),
    entriesError: computed(() => entriesError.value),
    dayTotals,
    actionError,
    busy: computed(() => busy.value),
    setEnabled,
    refresh,
    start,
    retry: () => load(),
    retryDay: () => loadDay(),
    saveEntry,
    deleteEntry,
  };
}
