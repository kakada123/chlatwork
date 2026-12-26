import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileStyle, parse } from "@vue/compiler-sfc";
import postcss from "postcss";
import { createRenderer, createSSRApp, h, nextTick, ref } from "vue";
import { renderToString } from "vue/server-renderer";
import { useCalendarFinance } from "../app/composables/useCalendarFinance.ts";
import {
  buildCalendarFinanceDays,
  calendarFinancePreferenceKey,
  calendarMonthRange,
  formatCalendarAmount,
  placeFloatingMenu,
  readCalendarFinancePreference,
  summarizeCalendarEntries,
} from "../app/lib/calendar-finance.ts";
import type { ExpenseRow } from "../app/lib/expense-tracker.ts";
import type {
  ExpenseChanges,
  ExpenseStore,
} from "../app/lib/expense-vault/expense-store.ts";
import { loadCalendarComponent } from "./helpers/load-calendar-component.ts";

const entry = (overrides: Partial<ExpenseRow> = {}): ExpenseRow => ({
  id: "00000000-0000-4000-8000-000000000001",
  updatedAt: "2026-11-04T02:30:00.000Z",
  type: "expense",
  date: "2026-11-04",
  category: "Food",
  note: "Lunch",
  showNote: true,
  amount: "12.50",
  ...overrides,
});

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

/** An in-memory stand-in for the tracker's server store that records every call. */
function fakeStore(rows: ExpenseRow[] = [entry()], currency = "USD") {
  const calls: string[] = [];
  let version = 0;
  const store: ExpenseStore & { saved: ExpenseChanges[]; failNextSave?: unknown } = {
    saved: [],
    async getProfile() {
      calls.push("profile");
      return { currency, budgetPeriod: "monthly", budgetAmount: "" };
    },
    async saveProfile() {
      throw new Error("The calendar never changes the tracker's settings");
    },
    async getSummary(range) {
      calls.push(`summary ${range.from}..${range.to}`);
      const inRange = rows.filter((row) => row.date >= range.from && row.date <= range.to);
      const totals = summarizeCalendarEntries(inRange);
      const days = new Map<string, ExpenseRow[]>();
      for (const row of inRange) days.set(row.date, [...(days.get(row.date) ?? []), row]);
      return {
        itemsCount: inRange.length,
        totalIncome: totals.income,
        totalSpent: totals.spent,
        categoryBreakdown: [],
        dailyTrend: [...days].map(([date, items]) => {
          const day = summarizeCalendarEntries(items);
          return { date, spent: day.spent, income: day.income };
        }),
      };
    },
    async getEntries(range) {
      calls.push(`entries ${range.from}..${range.to}`);
      return rows
        .filter((row) => row.date >= range.from && row.date <= range.to)
        .map((row) => ({ ...row }));
    },
    async saveEntries(changes) {
      calls.push("save");
      if (store.failNextSave) {
        const failure = store.failNextSave;
        store.failNextSave = undefined;
        throw failure;
      }
      store.saved.push(changes);
      const result: ExpenseRow[] = [];
      for (const upsert of changes.upserts) {
        const saved = { ...upsert, updatedAt: `2026-11-05T00:00:0${++version}.000Z` } as ExpenseRow;
        const index = rows.findIndex((row) => row.id === upsert.id);
        if (index >= 0) rows[index] = saved;
        else rows.push(saved);
        result.push(saved);
      }
      for (const removed of changes.deleted) {
        const index = rows.findIndex((row) => row.id === removed.id);
        if (index >= 0) rows.splice(index, 1);
      }
      return { rows: result };
    },
  };
  return { store, calls, rows };
}

function mountFinance(options: {
  store: ExpenseStore;
  hasVault?: () => Promise<boolean>;
  storage?: ReturnType<typeof memoryStorage>;
  userId?: string | null;
  pinned?: boolean;
}) {
  const userId = ref<string | null>(options.userId === undefined ? "user-a" : options.userId);
  const year = ref(2026);
  const month = ref(11);
  const selectedDate = ref("2026-11-04");
  const storage = options.storage ?? memoryStorage();
  // A minimal Vue host exercises real reactivity and lifecycle without a browser or Nuxt server.
  const renderer = createRenderer<any, any>({
    createElement: () => ({}),
    createText: () => ({}),
    createComment: () => ({}),
    insert() {},
    remove() {},
    setText() {},
    setElementText() {},
    patchProp() {},
    parentNode: () => null,
    nextSibling: () => null,
  });
  let finance!: ReturnType<typeof useCalendarFinance>;
  const app = renderer.createApp({
    setup() {
      finance = useCalendarFinance({
        userId,
        year,
        month,
        selectedDate,
        store: options.store,
        hasVault: options.hasVault ?? (async () => false),
        storage: () => storage,
        pinned: options.pinned,
      });
      finance.start();
      return () => null;
    },
  });
  app.mount({});
  return { finance, userId, year, month, selectedDate, storage, unmount: () => app.unmount() };
}

async function settle() {
  for (let turn = 0; turn < 12; turn += 1) {
    await nextTick();
    await new Promise((resolve) => setImmediate(resolve));
  }
}

test("a month range covers exactly the days of that month, leap years included", () => {
  assert.deepEqual(calendarMonthRange(2026, 11), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(calendarMonthRange(2028, 2), { from: "2028-02-01", to: "2028-02-29" });
});

test("daily totals keep cents exact and leave days without money out of the grid", () => {
  const days = buildCalendarFinanceDays([
    { date: "2026-11-04", income: 0.1, spent: 0.2 },
    { date: "2026-11-04", income: 0.2, spent: 0 },
    { date: "2026-11-05", income: 0, spent: 0 },
  ]);
  assert.deepEqual(days.get("2026-11-04"), { income: 0.3, spent: 0.2, net: 0.1 });
  assert.equal(days.has("2026-11-05"), false);
});

test("amounts carry a sign so income and expense differ without colour", () => {
  assert.equal(formatCalendarAmount(25, "USD", "income"), "+$25.00");
  assert.equal(formatCalendarAmount(12.5, "USD", "expense"), "-$12.50");
  assert.equal(formatCalendarAmount(12.5, "USD", "net"), "$12.50");
  assert.equal(formatCalendarAmount(-7, "USD", "net"), "-$7.00");
  assert.equal(formatCalendarAmount(0, "USD", "expense"), "$0.00");
});

test("the visibility preference is off by default and separate for every account", () => {
  const storage = memoryStorage({ [calendarFinancePreferenceKey("user-a")]: "1" });
  assert.equal(readCalendarFinancePreference(storage, "user-a"), true);
  assert.equal(readCalendarFinancePreference(storage, "user-b"), false);
  assert.equal(readCalendarFinancePreference(null, "user-a"), false);
});

test("a floating menu flips and clamps to stay inside the viewport", () => {
  const viewport = { width: 400, height: 300 };
  const menu = { width: 200, height: 180 };
  assert.deepEqual(placeFloatingMenu({ x: 20, y: 20 }, menu, viewport), { left: 20, top: 20 });
  assert.deepEqual(placeFloatingMenu({ x: 390, y: 290 }, menu, viewport), { left: 190, top: 110 });
  assert.deepEqual(placeFloatingMenu({ x: 100, y: 200 }, menu, viewport), { left: 100, top: 20 });
  // A menu larger than the pointer's room still starts inside the margin.
  assert.equal(placeFloatingMenu({ x: 5, y: 290 }, { width: 200, height: 400 }, viewport).top, 8);
});

test("nothing is requested while the toggle is off", async () => {
  const { store, calls } = fakeStore();
  const { finance, unmount } = mountFinance({ store });
  await settle();
  assert.equal(finance.enabled.value, false);
  assert.equal(finance.status.value, "off");
  assert.deepEqual(calls, []);
  unmount();
});

test("turning it on loads the month in one aggregated request and remembers the choice", async () => {
  const { store, calls } = fakeStore(
    [entry(), entry({ id: "b", type: "income", category: "Salary", amount: "100", date: "2026-11-20" })],
    "KHR",
  );
  const { finance, storage, unmount } = mountFinance({ store });
  finance.setEnabled(true);
  await settle();
  assert.equal(finance.status.value, "ready");
  assert.equal(finance.currency.value, "KHR");
  assert.deepEqual(calls, [
    "profile",
    "summary 2026-11-01..2026-11-30",
    "entries 2026-11-04..2026-11-04",
  ]);
  assert.deepEqual(finance.monthTotals.value, { income: 100, spent: 12.5, net: 87.5 });
  assert.deepEqual(finance.days.value.get("2026-11-04"), { income: 0, spent: 12.5, net: -12.5 });
  assert.deepEqual(finance.dayTotals.value, { income: 0, spent: 12.5, net: -12.5 });
  assert.equal(storage.values.get(calendarFinancePreferenceKey("user-a")), "1");
  unmount();
});

test("a remembered preference belongs to its account and is cleared with the session", async () => {
  const { store, calls } = fakeStore();
  const storage = memoryStorage({ [calendarFinancePreferenceKey("user-a")]: "1" });
  const { finance, userId, unmount } = mountFinance({ store, storage });
  await settle();
  assert.equal(finance.visible.value, true);

  userId.value = "user-b";
  await settle();
  assert.equal(finance.enabled.value, false, "another account starts hidden");
  assert.equal(finance.days.value.size, 0, "the first account's amounts are gone");
  assert.deepEqual(finance.entries.value, []);

  calls.length = 0;
  userId.value = null;
  await settle();
  assert.deepEqual(calls, []);
  unmount();
});

test("hiding removes every amount at once", async () => {
  const { store } = fakeStore();
  const { finance, storage, unmount } = mountFinance({ store });
  finance.setEnabled(true);
  await settle();
  finance.setEnabled(false);
  await nextTick();
  assert.equal(finance.visible.value, false);
  assert.equal(finance.days.value.size, 0);
  assert.deepEqual(finance.entries.value, []);
  assert.deepEqual(finance.monthTotals.value, { income: 0, spent: 0, net: 0 });
  assert.equal(storage.values.has(calendarFinancePreferenceKey("user-a")), false);
  unmount();
});

test("an encrypted vault is never read as plaintext from the calendar", async () => {
  const { store, calls } = fakeStore();
  const { finance, unmount } = mountFinance({ store, hasVault: async () => true });
  finance.setEnabled(true);
  await settle();
  assert.equal(finance.status.value, "encrypted");
  assert.equal(finance.visible.value, false);
  assert.deepEqual(calls, []);
  assert.equal(await finance.saveEntry(entry({ id: "new", updatedAt: undefined })), false);
  assert.deepEqual(calls, []);
  unmount();
});

test("the protected calendar shows amounts without a toggle and leaves the ordinary preference alone", async () => {
  const { store, calls } = fakeStore();
  const storage = memoryStorage();
  const { finance, unmount } = mountFinance({ store, storage, pinned: true });
  await settle();
  assert.equal(finance.enabled.value, true);
  assert.equal(finance.status.value, "ready");
  assert.ok(calls.some((call) => call.startsWith("summary")), "the month comes from the store it was given");
  finance.setEnabled(false);
  await settle();
  assert.equal(finance.visible.value, true, "amounts cannot be hidden here; leaving the page does that");
  assert.equal(storage.values.size, 0, "nothing is remembered on the Expense Tracker's origin");
  assert.equal(await finance.saveEntry(entry({ id: "new", updatedAt: undefined })), true);
  unmount();
});

test("a vault that locks while the protected calendar is open stops every read and write", async () => {
  const { store } = fakeStore();
  let locked = false;
  const guard = <A extends unknown[], R>(call: (...input: A) => Promise<R>) => async (...input: A) => {
    if (locked) throw new Error("LOCKED");
    return call(...input);
  };
  const vaultStore: ExpenseStore = {
    getProfile: guard(() => store.getProfile()),
    saveProfile: guard((profile) => store.saveProfile(profile)),
    getSummary: guard((range) => store.getSummary(range)),
    getEntries: guard((range) => store.getEntries(range)),
    saveEntries: guard((changes) => store.saveEntries(changes)),
  };
  const { finance, selectedDate, unmount } = mountFinance({ store: vaultStore, pinned: true });
  await settle();
  assert.equal(finance.status.value, "ready");
  locked = true;
  assert.equal(await finance.saveEntry(entry({ id: "late", updatedAt: undefined })), false);
  assert.ok(finance.actionError.value);
  selectedDate.value = "2026-11-09";
  await settle();
  assert.deepEqual(finance.entries.value, []);
  assert.ok(finance.entriesError.value);
  unmount();
});

test("a failed vault lookup fails closed and can be retried", async () => {
  const { store, calls } = fakeStore();
  let online = false;
  const { finance, unmount } = mountFinance({
    store,
    hasVault: async () => {
      if (!online) throw new Error("offline");
      return false;
    },
  });
  finance.setEnabled(true);
  await settle();
  assert.equal(finance.status.value, "error");
  assert.deepEqual(calls, []);
  online = true;
  await finance.retry();
  await settle();
  assert.equal(finance.status.value, "ready");
  unmount();
});

test("changing month replaces the amounts instead of leaving the old month on screen", async () => {
  const { store, calls } = fakeStore([entry(), entry({ id: "dec", date: "2026-12-02", amount: "3" })]);
  const { finance, month, selectedDate, unmount } = mountFinance({ store });
  finance.setEnabled(true);
  await settle();
  calls.length = 0;
  month.value = 12;
  selectedDate.value = "2026-12-04";
  await nextTick();
  assert.equal(finance.days.value.size, 0);
  await settle();
  assert.deepEqual(calls.filter((call) => call.startsWith("summary")), ["summary 2026-12-01..2026-12-31"]);
  assert.deepEqual(calls.filter((call) => call.startsWith("entries")), ["entries 2026-12-04..2026-12-04"]);
  assert.deepEqual([...finance.days.value.keys()], ["2026-12-02"]);
  unmount();
});

test("adding an entry refreshes the cell, the day list and the month totals", async () => {
  const { store } = fakeStore([]);
  const { finance, unmount } = mountFinance({ store });
  finance.setEnabled(true);
  await settle();
  const draft = entry({ id: "draft-1", updatedAt: undefined, amount: "4.25" });
  assert.equal(await finance.saveEntry(draft), true);
  assert.equal(store.saved[0]!.upserts[0]!.updatedAt, undefined, "a new entry is created, not updated");
  assert.deepEqual(finance.days.value.get("2026-11-04"), { income: 0, spent: 4.25, net: -4.25 });
  assert.equal(finance.entries.value.length, 1);
  assert.equal(finance.monthTotals.value.spent, 4.25);
  unmount();
});

test("moving an entry to another date refreshes both the old and the new day", async () => {
  const { store, calls } = fakeStore();
  const { finance, selectedDate, unmount } = mountFinance({ store });
  finance.setEnabled(true);
  await settle();
  // Visit the destination first, so a stale cached copy would be noticed.
  selectedDate.value = "2026-11-03";
  await settle();
  assert.deepEqual(finance.entries.value, []);
  selectedDate.value = "2026-11-04";
  await settle();

  const [saved] = finance.entries.value;
  assert.equal(await finance.saveEntry({ ...saved!, date: "2026-11-03" }, "2026-11-04"), true);
  assert.deepEqual(finance.entries.value, [], "the original day no longer lists it");
  assert.equal(finance.days.value.has("2026-11-04"), false);
  assert.equal(finance.days.value.get("2026-11-03")?.spent, 12.5);

  calls.length = 0;
  selectedDate.value = "2026-11-03";
  await settle();
  assert.deepEqual(calls, ["entries 2026-11-03..2026-11-03"], "the destination is read again");
  assert.equal(finance.entries.value.length, 1);
  unmount();
});

test("a second save while one is in flight never writes twice", async () => {
  const { store } = fakeStore([]);
  const { finance, unmount } = mountFinance({ store });
  finance.setEnabled(true);
  await settle();
  const draft = entry({ id: "draft-2", updatedAt: undefined });
  const [first, second] = await Promise.all([finance.saveEntry(draft), finance.saveEntry(draft)]);
  assert.deepEqual([first, second], [true, false]);
  assert.equal(store.saved.length, 1);
  unmount();
});

test("deleting needs the saved version and removes the amount from the grid", async () => {
  const { store } = fakeStore();
  const { finance, unmount } = mountFinance({ store });
  finance.setEnabled(true);
  await settle();
  assert.equal(await finance.deleteEntry(entry({ updatedAt: undefined })), false);
  assert.equal(await finance.deleteEntry(finance.entries.value[0]!), true);
  assert.deepEqual(store.saved[0]!.deleted, [
    { id: "00000000-0000-4000-8000-000000000001", updatedAt: "2026-11-04T02:30:00.000Z" },
  ]);
  assert.equal(finance.days.value.size, 0);
  assert.deepEqual(finance.entries.value, []);
  unmount();
});

test("a failed write reports the error and leaves the calendar unchanged", async () => {
  const { store } = fakeStore();
  const { finance, unmount } = mountFinance({ store });
  finance.setEnabled(true);
  await settle();
  store.failNextSave = new Error("network");
  assert.equal(await finance.saveEntry({ ...finance.entries.value[0]!, amount: "99" }), false);
  assert.equal(finance.actionError.value, "tools.khmerCalendar.finance.saveFailed");
  assert.equal(finance.days.value.get("2026-11-04")?.spent, 12.5);
  assert.equal(finance.busy.value, false);

  store.failNextSave = Object.assign(new Error("conflict"), { statusCode: 409 });
  assert.equal(await finance.saveEntry({ ...finance.entries.value[0]!, amount: "99" }), false);
  assert.equal(finance.actionError.value, "tools.khmerCalendar.finance.changedElsewhere");
  await settle();
  assert.equal(finance.status.value, "ready", "a conflict reloads instead of hiding the calendar");
  unmount();
});

function calendarStyles() {
  const filename = new URL("../app/pages/tools/khmer-calendar/index.vue", import.meta.url);
  const { descriptor } = parse(readFileSync(filename, "utf8"));
  return postcss.parse(
    compileStyle({ source: descriptor.styles[0]!.content, id: "data-v-grid", scoped: false }).code,
  );
}
function declarations(root: postcss.Root, selector: string, media?: string) {
  const found: Record<string, string> = {};
  root.walkRules((rule) => {
    const parent = rule.parent as postcss.AtRule | postcss.Root;
    const inMedia = parent.type === "atrule" ? (parent as postcss.AtRule).params : undefined;
    if (inMedia !== media) return;
    if (!rule.selectors.includes(selector)) return;
    rule.walkDecls((declaration) => void (found[declaration.prop] = declaration.value));
  });
  return found;
}

test("the month grid has single 1px lines, a shaded header and a pink selected day", () => {
  const root = calendarStyles();
  const light = declarations(root, ".khmer-calendar");
  assert.equal(light["--grid-line"], "#dde1e6");
  assert.equal(light["--grid-head"], "#f5f6f8");
  assert.equal(light["--cell-hover"], "#f3f4f6");
  assert.equal(light["--selected-bg"], "#fff1f4");
  assert.equal(light["--selected-line"], "#d12d52");
  const dark = declarations(root, ".dark .khmer-calendar");
  for (const token of ["--grid-line", "--grid-head", "--cell-hover", "--selected-bg", "--selected-line"])
    assert.ok(dark[token] && dark[token] !== light[token], `${token} has its own dark value`);

  // Top and left only: a cell never draws the edge its neighbour already drew.
  const cell = declarations(root, ".month-grid td");
  assert.equal(cell["border-top"], "1px solid var(--grid-line)");
  assert.equal(cell["border-left"], "1px solid var(--grid-line)");
  assert.equal(cell["border-right"], undefined);
  assert.equal(cell["border-bottom"], undefined);
  assert.equal(declarations(root, ".month-grid td:first-child")["border-left"], "0");
  assert.equal(declarations(root, ".month-grid th").background, "var(--grid-head)");

  assert.equal(declarations(root, ".day-button:hover").background, "var(--cell-hover)");
  const selected = declarations(root, ".day-button.is-selected");
  assert.equal(selected.background, "var(--selected-bg)");
  assert.equal(selected["border-color"], "var(--selected-line)");

  // No floating cards: days are square, touch their grid lines and cast no shadow.
  const day = declarations(root, ".day-button");
  assert.equal(day["border-radius"], undefined);
  assert.equal(day["box-shadow"], undefined);
  assert.match(declarations(root, ".day-button", "(min-width: 851px)").inset ?? "", /^0$/);
  assert.equal(declarations(root, ".is-today .day-number").background, "var(--today)");
});

const sampleDayProps = {
  khmer: false,
  dateLabel: "Wednesday 4 November 2026",
  status: "ready",
  currency: "USD",
  entries: [entry(), entry({ id: "b", type: "income", category: "Salary", note: "", amount: "100" })],
  totals: { income: 100, spent: 12.5, net: 87.5 },
  loading: false,
  busy: false,
  error: "",
  actionError: "",
  trackerHref: "/tools/expense-tracker",
  privateHref: "https://expense.chlatwork.com/tools/expense-calendar?date=2026-11-04",
};

test("the day panel lists totals, transactions and both add buttons", async () => {
  const panel = loadCalendarComponent("app/components/khmer-calendar/CalendarFinanceDay.vue");
  const html = await renderToString(createSSRApp({ render: () => h(panel, sampleDayProps) }));
  assert.match(html, /\+\$100\.00/);
  assert.match(html, /-\$12\.50/);
  assert.match(html, /\$87\.50/);
  assert.match(html, /Lunch/);
  assert.match(html, /Add expense/);
  assert.match(html, /Add income/);
  assert.match(html, /aria-haspopup="menu"/);
  assert.match(html, /href="\/tools\/expense-tracker"/);
  // Newest first, like the tracker's own history.
  assert.ok(html.indexOf("Salary") < html.indexOf("Food"));
});

test("the day panel speaks Khmer and explains an encrypted vault instead of showing amounts", async () => {
  const panel = loadCalendarComponent("app/components/khmer-calendar/CalendarFinanceDay.vue");
  const khmer = await renderToString(
    createSSRApp({ render: () => h(panel, { ...sampleDayProps, khmer: true }) }),
  );
  assert.match(khmer, /បន្ថែមចំណាយ/);
  assert.match(khmer, /ប្រតិបត្តិការ/);

  const locked = await renderToString(
    createSSRApp({ render: () => h(panel, { ...sampleDayProps, status: "encrypted" }) }),
  );
  assert.match(locked, /shown in your protected calendar/);
  assert.match(locked, /href="https:\/\/expense\.chlatwork\.com\/tools\/expense-calendar\?date=2026-11-04"/, "a vault owner is sent to the Expense Tracker's own calendar");
  assert.doesNotMatch(locked, /\$12\.50|Lunch|Add expense/);
});
