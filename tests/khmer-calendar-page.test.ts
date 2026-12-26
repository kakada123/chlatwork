import { loadCalendarLanguage } from "./helpers/load-calendar-language.ts";
import { getRosterDayColors } from "../app/lib/roster.ts";
import type { AuthUser } from "../app/composables/useAuth.ts";
import { createI18nStub } from "./helpers/i18n-stubs.ts";
import { translateMessage } from "../app/lib/i18n.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as vue from "vue";
import { renderToString } from "vue/server-renderer";
import * as icons from "lucide-vue-next";
import { compileScript, parse } from "@vue/compiler-sfc";
import ts from "../api/node_modules/typescript/lib/typescript.js";
import * as calendar from "../app/lib/khmer-calendar.ts";
import * as season from "../app/lib/calendar-season.ts";
import * as holidays from "../app/data/cambodia-holidays.ts";
import * as celebrations from "../app/data/calendar-celebrations.ts";
import { ModernSelect } from "./helpers/load-modern-select.ts";
import * as sharing from "../app/lib/calendar-sharing.ts";
import { loadCalendarComponent } from "./helpers/load-calendar-component.ts";
import * as calendarFinance from "../app/lib/calendar-finance.ts";
import * as calendarFinanceState from "../app/composables/useCalendarFinance.ts";
import * as expenseTracker from "../app/lib/expense-tracker.ts";

function loadPage(
  inlineTemplate = false,
  date = { year: 2026, month: 11, day: 4 },
  sourcePath = "../app/pages/tools/khmer-calendar/index.vue",
  query: Record<string, string> = {},
  authState?: {
    user: vue.Ref<AuthUser | null>;
    isReady: vue.Ref<boolean>;
    fetchMe: () => Promise<AuthUser | null>;
    logout: () => Promise<void>;
  },
  productLocale?: vue.Ref<"en" | "km">,
) {
  const filename = new URL(sourcePath, import.meta.url).pathname;
  const { descriptor, errors } = parse(readFileSync(filename, "utf8"), {
    filename,
  });
  assert.deepEqual(errors, []);
  const script = compileScript(descriptor, {
    id: "khmer-calendar-test",
    inlineTemplate,
  });
  const code = ts.transpileModule(script.content, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const dependencies: Record<string, unknown> = {
    vue,
    "~/composables/useCalendarLanguage": { useCalendarLanguage: () => loadCalendarLanguage(productLocale ?? vue.ref("km"), query) },
    "~/composables/useAppI18n": { useAppI18n: createI18nStub },
    "~/lib/i18n": { translateMessage },
    "lucide-vue-next": icons,
    "~/lib/khmer-calendar": calendar,
    "~/lib/calendar-season": season,
    // The robot draws itself in the browser only.
    "~/components/khmer-calendar/CalendarRobot.vue": { __esModule: true, default: { props: ["scene"], template: "<i :data-scene=\"scene\" />" } },
    "~/lib/calendar-sharing": sharing,
    "~/lib/calendar-finance": calendarFinance,
    "~/composables/useCalendarFinance": calendarFinanceState,
    "~/lib/expense-tracker": expenseTracker,
    // Only the Expense Tracker's protected calendar provides this, so here it is never found.
    "~/lib/expense-vault/vault-calendar": { VAULT_CALENDAR: Symbol("vault-calendar") },
    "~/lib/secure-document": { CALENDAR_MONEY_QUERY: "money", EXPENSE_CALENDAR_PATH: "/tools/expense-calendar" },
    "~/data/cambodia-holidays": holidays,
    "~/data/calendar-celebrations": celebrations,
    "~/composables/useColorMode": { useColorMode: () => ({ isDark: vue.ref(false), nextColorModeLabel: vue.ref("Use dark mode"), toggleColorMode() {} }) },
    "~/composables/useAuth": {
      useAuth: () => authState ?? ({
        user: vue.ref(null),
        isReady: vue.ref(true),
        fetchMe: () => Promise.resolve(null),
        logout: () => Promise.resolve(),
      }),
    },
    "~/composables/useRoster": {
      useRoster: () => {
        const days = vue.ref([]);
        const shifts = vue.ref([]);
        const preferences = vue.ref({
          saturdayOff: true,
          sundayOff: true,
          holidaysOff: true,
          defaultShiftCode: "K123",
          allocationPriority: ["PRD", "PHL", "AL"],
        });
        const balances = vue.ref([]);
        const transactions = vue.ref([]);
        const loading = vue.ref(false);
        const saving = vue.ref(false);
        const daysByDate = vue.ref(new Map());
        const shiftsByCode = vue.ref(new Map());
        const summary = vue.ref({
          month: 11,
          year: 2026,
          workingDays: 0,
          workingHours: 0,
          prdUsed: 0,
          prdAllowance: 7,
          prdRemaining: 7,
          phlConfirmed: 0,
          phlPending: 0,
          phlRemaining: 0,
          alConfirmed: 0,
          alPending: 0,
          alRemaining: 0,
          h1Count: 0,
          h2Count: 0,
          pendingRequests: 0,
          unassignedDays: 0,
          totalDays: 30,
        });
        return {
          days,
          shifts,
          preferences,
          balances,
          transactions,
          loading,
          saving,
          error: vue.ref(null),
          isInitialized: vue.ref(true),
          shiftsByCode,
          daysByDate,
          summary,
          loadMonth: () => Promise.resolve(),
          saveDay: () => Promise.resolve(true),
          deleteDay: () => Promise.resolve(true),
          resetMonth: () => Promise.resolve(true),
          savePreferences: () => Promise.resolve(true),
          createShift: () => Promise.resolve(null),
          updateShift: () => Promise.resolve(null),
          recordLeaveAdjustment: () => Promise.resolve(true),
          previewSmartRoster: () => null,
          leaveRestriction: () => null,
          applySmartRoster: () => Promise.resolve(true),
        };
      },
    },
    "~/lib/roster": {
      calculateDayWorkingHours: () => 0,
      getRosterDayColors,
    },
  };
  const globals = {
    ...vue,
    definePageMeta() {},
    useSeoMeta() {},
    useHead() {},
    useState: () => vue.ref({ ...date }),
    useRoute: () => ({ query }),
    useRouter: () => ({ push() {}, replace() {} }),
    useProductDomain: () => ({
      product: productLocale ? "calendar" : undefined,
      config: { mainOrigin: "https://chlatwork.com" },
      destination: (path: string) => new URL(path, "https://chlatwork.com").href,
      linkTo: (path: string) => path,
    }),
    navigateTo() {},
    onMounted() {},
    onBeforeUnmount() {},
  };
  const module = { exports: {} as any };
  new Function("require", "module", "exports", ...Object.keys(globals), code)(
    (name: string) => {
      if (name === "~/components/roster/RosterEntryBadge.vue")
        return { __esModule: true, default: loadCalendarComponent("app/components/roster/RosterEntryBadge.vue") };
      if (name === "~/components/khmer-calendar/CelebrationBrowser.vue")
        return {
          __esModule: true,
          default: loadPage(
            inlineTemplate,
            date,
            "../app/components/khmer-calendar/CelebrationBrowser.vue",
          ),
        };
      if (name === "~/components/khmer-calendar/CalendarShareButton.vue")
        return {
          __esModule: true,
          default: loadCalendarComponent(
            "app/components/khmer-calendar/CalendarShareButton.vue",
          ),
        };
      if (
        name.startsWith("~/components/roster/") ||
        // Money panels only mount for a signed-in account that turned them on.
        name.startsWith("~/components/khmer-calendar/CalendarFinance") ||
        name.startsWith("~/components/expense-tracker/")
      )
        return {
          __esModule: true,
          default: {
            name: name.split("/").pop()!.replace(".vue", ""),
            setup: () => () => null,
          },
        };
      if (!(name in dependencies))
        throw new Error(`Unexpected dependency: ${name}`);
      return dependencies[name];
    },
    module,
    module.exports,
    ...Object.values(globals),
  );
  return module.exports.default;
}

test("changing month clamps the selected day without skipping February", () => {
  const page = loadPage().setup({}, { expose() {} });
  page.selectDate({ year: 2026, month: 1, day: 31 });
  page.changeMonth(1);
  assert.deepEqual(page.selected.value, { year: 2026, month: 2, day: 28 });
  page.changeMonth(-1);
  assert.deepEqual(page.selected.value, { year: 2026, month: 1, day: 28 });
  page.selectDate({ year: 1900, month: 1, day: 1 });
  page.changeMonth(-1);
  assert.deepEqual(page.selected.value, { year: 1900, month: 1, day: 1 });
});

test("calendar rechecks a previously resolved guest session before choosing roster storage", async () => {
  const user = vue.ref<AuthUser | null>(null);
  const auth = {
    user,
    isReady: vue.ref(true),
    async fetchMe() {
      user.value = { id: "account-1", name: "Staff", avatarUrl: null, email: null, phone: null, role: "USER", providers: ["GOOGLE"] };
      return user.value;
    },
    async logout() {},
  };
  const page = loadPage(false, undefined, undefined, {}, auth).setup({}, { expose() {} });
  await page.initializeCalendarSession();
  assert.equal(page.signedIn.value, true);
  assert.equal(page.rosterOwner.value, "account-1");
});

test("calendar loads browser-only data after resolving a guest session on the client", async () => {
  const page = loadPage().setup({}, { expose() {} });
  let loads = 0;
  page.roster.loadMonth = async () => { loads += 1; };
  await page.initializeCalendarSession();
  assert.equal(loads, 1);
  assert.equal(page.signedIn.value, false);
});

test("calendar does not offer login before the current session is checked", async () => {
  const html = await renderToString(vue.createSSRApp(loadPage(true)));
  assert.doesNotMatch(html, /class="calendar-login"/);
  assert.match(html, /role="status"[^>]*>[^<]*កំពុងពិនិត្យគណនី/);
});

test("settings feedback waits for successful persistence and clears on the next attempt", async () => {
  const page = loadPage().setup({}, { expose() {} });
  page.rosterSettingsOpen.value = true;
  await vue.nextTick();
  let complete!: (result: boolean) => void;
  const pending = page.saveRosterSettings?.(() => new Promise<boolean>((resolve) => { complete = resolve; }));
  assert.equal(Boolean(page.settingsSaved?.value), false);
  complete?.(true);
  await pending;
  assert.equal(page.settingsSaved?.value, true);
  await page.saveRosterSettings(() => Promise.resolve(false));
  assert.equal(page.settingsSaved.value, false);
});

test("a completed settings save cannot show success after the dialog is reopened", async () => {
  const page = loadPage().setup({}, { expose() {} });
  page.rosterSettingsOpen.value = true;
  await vue.nextTick();
  let complete!: (result: boolean) => void;
  const pending = page.saveRosterSettings?.(() => new Promise<boolean>((resolve) => { complete = resolve; }));
  page.rosterSettingsOpen.value = false;
  await vue.nextTick();
  page.rosterSettingsOpen.value = true;
  await vue.nextTick();
  complete?.(true);
  await pending;
  assert.equal(page.settingsSaved?.value, false);
});

test("confirm opens a popup without changing normal date editing", () => {
  const page = loadPage().setup({}, { expose() {} });
  page.calendarMode.value = "roster";
  page.toggleBulkSelection();
  assert.equal(page.bulkSelectionOpen.value, true);
  page.handleDayClick(calendar.getDayDetails({ year: 2026, month: 11, day: 2 }));
  assert.equal(page.rosterEditorOpen.value, true);
});

test("fullscreen rejection is handled with usable feedback", async () => {
  const page = loadPage().setup({}, { expose() {} });
  page.calendarRoot.value = {
    requestFullscreen: async () => {
      throw new Error("Denied");
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { fullscreenElement: null },
  });
  try {
    await page.toggleFullscreen();
    assert.ok(page.fullscreenError.value.length > 0);
    assert.equal(page.fullscreen.value, false);
  } finally {
    if (original) Object.defineProperty(globalThis, "document", original);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

test("calendar renders real Khmer controls, lunar details and source links", async () => {
  const app = vue.createSSRApp(loadPage(true));
  app.component("NuxtLink", { template: "<a><slot /></a>" });
  app.component("ModernSelect", ModernSelect);
  const html = await renderToString(app);
  assert.match(html, /ប្រតិទិនខ្មែរ/);
  assert.match(html, /ថ្ងៃនេះ/);
  assert.match(html, /ព\.ស\./);
  assert.match(html, /<main[^>]*class="[^"]*\bfont-khmer\b[^"]*"[^>]*lang="km"/);
  assert.match(html, /Asia\/Phnom_Penh/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /<caption/);
  assert.match(
    html,
    /https:\/\/lrc.gov.kh\/en\/annual-holiday-calendar-2026\//,
  );
});

test("keyboard navigation crosses month boundaries and focuses the selected date", async () => {
  const page = loadPage().setup({}, { expose() {} });
  let focused = "";
  page.calendarRoot.value = {
    querySelector: (selector: string) => ({
      focus: () => {
        focused = selector;
      },
    }),
  };
  page.selectDate({ year: 2026, month: 5, day: 1 });
  let prevented = false;
  await page.handleDayKey(
    {
      key: "ArrowLeft",
      preventDefault() {
        prevented = true;
      },
    },
    calendar.getDayDetails(page.selected.value),
  );
  assert.equal(prevented, true);
  assert.deepEqual(page.selected.value, { year: 2026, month: 4, day: 30 });
  assert.equal(focused, '[data-date="2026-04-30"]');
});

test("hiding observances preserves the official holiday on an overlapping date", () => {
  const page = loadPage().setup({}, { expose() {} });
  page.selectDate({ year: 2027, month: 5, day: 20 });
  assert.equal(page.selectedEvents.value.length, 2);
  page.showObservances.value = false;
  assert.deepEqual(
    page.selectedEvents.value.map((event: holidays.CalendarEvent) => event.id),
    ["visak-bochea"],
  );
});

test("unverified years visibly explain missing official holiday coverage", async () => {
  const app = vue.createSSRApp(
    loadPage(true, { year: 2028, month: 1, day: 1 }),
  );
  app.component("NuxtLink", { template: "<a><slot /></a>" });
  app.component("ModernSelect", ModernSelect);
  const html = await renderToString(app);
  assert.match(html, /coverage-notice/);
  assert.match(html, /២០២៦ និង ២០២៧/);
});

test("annual celebration browser filters bilingual searches and emits the chosen date", () => {
  const component = loadPage(
    false,
    undefined,
    "../app/components/khmer-calendar/CelebrationBrowser.vue",
  );
  const emitted: unknown[] = [];
  const browser = component.setup(
    { year: 2026, khmer: true },
    { expose() {}, emit: (...args: unknown[]) => emitted.push(args) },
  );
  browser.search.value = "Christmas";
  assert.deepEqual(
    browser.filteredEvents.value.map(
      (event: holidays.CalendarEvent) => event.id,
    ),
    ["christmas-eve", "christmas"],
  );
  browser.search.value = "ណូអែល";
  assert.deepEqual(
    browser.filteredEvents.value.map(
      (event: holidays.CalendarEvent) => event.id,
    ),
    ["christmas-eve", "christmas", "boxing-day"],
  );
  browser.search.value = "";
  browser.category.value = "muslim";
  assert.ok(browser.filteredEvents.value.length >= 5);
  assert.ok(
    browser.filteredEvents.value.every(
      (event: holidays.CalendarEvent) => event.estimated,
    ),
  );
  browser.openDate("2026-12-25");
  assert.deepEqual(emitted, [["select", { year: 2026, month: 12, day: 25 }]]);
});

test("returning from a detail page restores its month, selected date, and language", () => {
  const component = loadCalendarComponent(
    "app/pages/tools/khmer-calendar/index.vue",
    {
      inlineTemplate: false,
      route: { query: { date: "2027-04-16", lang: "en" } },
    },
  );
  const page = component.setup({}, { expose() {} });
  assert.deepEqual(page.selected.value, { year: 2027, month: 4, day: 16 });
  assert.equal(page.khmer.value, false);
});

test("mobile date activation opens a public detail page while desktop stays inline", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  let mobile = true;
  const navigations: string[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { matchMedia: () => ({ matches: mobile }) },
  });
  try {
    const component = loadCalendarComponent(
      "app/pages/tools/khmer-calendar/index.vue",
      {
        inlineTemplate: false,
        route: { query: { lang: "en" } },
        navigateTo: (path) => {
          navigations.push(path);
        },
      },
    );
    const page = component.setup({}, { expose() {} });
    await page.activateDate({ year: 2026, month: 11, day: 9 });
    assert.deepEqual(navigations, [
      "/tools/khmer-calendar/date/2026-11-09?lang=en",
    ]);
    mobile = false;
    await page.activateDate({ year: 2026, month: 12, day: 25 });
    assert.equal(navigations.length, 1);
    assert.deepEqual(page.selected.value, { year: 2026, month: 12, day: 25 });
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("roster mode SSR renders successfully with ?mode=roster and hides khae khmer", async () => {
  const app = vue.createSSRApp(
    loadPage(true, undefined, undefined, { mode: "roster" }),
  );
  app.component("NuxtLink", { template: "<a><slot /></a>" });
  app.component("ModernSelect", ModernSelect);
  const html = await renderToString(app);
  assert.ok(html.includes("PRD"), "Should render PRD in legend or summary");
  assert.ok(html.includes("PHL"), "Should render PHL in legend or summary");
  assert.ok(html.includes("AL"), "Should render AL in legend or summary");
  assert.doesNotMatch(html, /class="[^"]*\blunar-date\b/, "Roster mode hides lunar dates");

  // Default mode should render lunar-date
  const defaultApp = vue.createSSRApp(loadPage(true));
  defaultApp.component("NuxtLink", { template: "<a><slot /></a>" });
  defaultApp.component("ModernSelect", ModernSelect);
  const defaultHtml = await renderToString(defaultApp);
  assert.match(defaultHtml, /class="lunar-date font-khmer" lang="km"/);
});

 test("calendar product content follows the shared header language and honors explicit language links", async () => {
  const locale = vue.ref<"en" | "km">("en");
  const page = loadPage(false, undefined, undefined, {}, undefined, locale).setup({}, { expose() {} });
  assert.equal(page.khmer.value, false);
  locale.value = "km"; await vue.nextTick(); assert.equal(page.khmer.value, true);
  page.khmer.value = false; assert.equal(locale.value, "en");
  const linked = loadPage(false, undefined, undefined, { lang: "km" }, undefined, locale).setup({}, { expose() {} });
  assert.equal(linked.khmer.value, true);
 });

test("the month grid ends with its last date instead of an empty week", () => {
  for (const [month, rows] of [[2, 5], [11, 6], [12, 5]] as const) {
    const page = loadPage(false, { year: 2026, month, day: 1 }).setup({}, { expose() {} });
    assert.equal(page.weeks.value.length, rows, `month ${month}`);
    assert.ok(page.weeks.value.at(-1).some(Boolean));
  }
  assert.equal(loadPage(false, { year: 2027, month: 2, day: 1 }).setup({}, { expose() {} }).weeks.value.length, 4);
});

test("the calendar robot dresses for the chosen day and stays plain in mourning", () => {
  const scene = (year: number, month: number, day: number) => season.calendarSeason(calendar.getDayDetails({ year, month, day }));
  assert.equal(scene(2026, 12, 25), "season-christmas");
  assert.equal(scene(2026, 4, 14), "season-khmer-new-year");
  assert.equal(scene(2026, 11, 24), "season-water-festival");
  assert.equal(scene(2026, 10, 15), "season-remembrance");
  assert.equal(scene(2026, 8, 6), "season-holy");
  assert.equal(scene(2026, 8, 7), "season-day");
});

function signedInFinancePage(preference: Record<string, string> = {}) {
  const requests: string[] = [];
  (globalThis as any).localStorage = {
    getItem: (key: string) => preference[key] ?? null,
    setItem: (key: string, value: string) => void (preference[key] = value),
    removeItem: (key: string) => void delete preference[key],
  };
  (globalThis as any).$fetch = async (path: string) => {
    requests.push(path);
    if (path === "/api/expenses/vault") return { status: "NONE", setupEnabled: false };
    if (path === "/api/expenses/profile")
      return { currency: "USD", budgetPeriod: "monthly", budgetAmount: "" };
    if (path === "/api/expenses/summary")
      return {
        itemsCount: 1,
        totalIncome: 0,
        totalSpent: 12.5,
        categoryBreakdown: [],
        dailyTrend: [{ date: "2026-11-04", spent: 12.5, income: 0 }],
      };
    if (path === "/api/expenses/entries") return [];
    throw new Error(`Unexpected request: ${path}`);
  };
  const user = vue.ref<AuthUser | null>({ id: "user-a", name: "Dara" } as AuthUser);
  const component = loadPage(false, undefined, undefined, {}, {
    user,
    isReady: vue.ref(true),
    fetchMe: () => Promise.resolve(user.value),
    logout: () => Promise.resolve(),
  });
  const page = component.setup({}, { expose() {} });
  page.finance.start();
  return { component, page, requests };
}
const financeSettled = async () => {
  for (let turn = 0; turn < 12; turn += 1) {
    await vue.nextTick();
    await new Promise((resolve) => setImmediate(resolve));
  }
};
function contextMenuEvent() {
  return {
    prevented: false,
    clientX: 40,
    clientY: 30,
    currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 80, width: 100, height: 80 }) },
    preventDefault() { this.prevented = true; },
  };
}

test("income and expenses stay hidden and unrequested until the wallet toggle is turned on", async () => {
  const { component, page, requests } = signedInFinancePage();
  await financeSettled();
  assert.deepEqual(requests, []);
  const html = await renderToString(vue.createSSRApp(loadPage(true)));
  assert.match(html, /finance-toggle/);
  assert.match(html, /បង្ហាញចំណូលចំណាយ/);
  assert.doesNotMatch(html, /day-finance|finance-summary|day-add|\$12\.50/);
  assert.ok(component);

  // With amounts hidden a date keeps the browser's own context menu and plain double-click.
  const day = page.cells.value.find((cell: any) => cell?.key === "2026-11-04");
  const event = contextMenuEvent();
  page.handleDayContextMenu(event, day);
  page.handleDayDoubleClick(day);
  assert.equal(event.prevented, false);
  assert.equal(page.dateMenu.value, null);
  assert.equal(page.financeDraft.value, null);
});

test("with the toggle on, right-click opens the date menu and double-click starts an expense on that date", async () => {
  const { page, requests } = signedInFinancePage();
  page.toggleFinance();
  await financeSettled();
  assert.equal(page.financeVisible.value, true);
  assert.equal(requests.filter((path) => path === "/api/expenses/summary").length, 1);
  assert.deepEqual(page.financeDays.value.get("2026-11-04"), { income: 0, spent: 12.5, net: -12.5 });
  assert.match(page.dayLabel(page.cells.value.find((cell: any) => cell?.key === "2026-11-04")), /-\$12\.50/);

  const day = page.cells.value.find((cell: any) => cell?.key === "2026-11-18");
  const event = contextMenuEvent();
  page.handleDayContextMenu(event, day);
  assert.equal(event.prevented, true);
  assert.deepEqual(page.dateMenu.value, { x: 40, y: 30 });
  assert.equal(page.selectedKey.value, "2026-11-18");
  assert.deepEqual(
    page.dateMenuItems.value.map((item: any) => item.id),
    ["expense", "income", "transactions", "summary", "tracker"],
  );

  await page.runDateMenu("income");
  assert.equal(page.dateMenu.value, null);
  assert.equal(page.financeDraft.value.row.type, "income");
  assert.equal(page.financeDraft.value.row.date, "2026-11-18");
  page.closeFinanceEntry();

  const yesterday = page.cells.value.find((cell: any) => cell?.key === "2026-11-03");
  page.handleDayDoubleClick(yesterday);
  assert.equal(page.financeDraft.value.mode, "create");
  assert.equal(page.financeDraft.value.row.type, "expense");
  assert.equal(page.financeDraft.value.row.date, "2026-11-03");
  assert.ok(page.financeDraft.value.row.id, "one client ID per draft prevents duplicate entries");

  // Turning the toggle off restores the plain calendar and drops anything that showed money.
  page.toggleFinance();
  await financeSettled();
  assert.equal(page.financeDraft.value, null);
  assert.equal(page.financeDays.value.size, 0);
  const plain = contextMenuEvent();
  page.handleDayContextMenu(plain, day);
  assert.equal(plain.prevented, false);
});

test("the roster view never shows money even when the toggle is on", async () => {
  const { page } = signedInFinancePage({ "chlatwork-calendar-finance:user-a": "1" });
  await financeSettled();
  assert.equal(page.financeVisible.value, true);
  page.setCalendarMode("roster");
  await financeSettled();
  assert.equal(page.financeVisible.value, false);
  assert.equal(page.financeDays.value.size, 0);
});
