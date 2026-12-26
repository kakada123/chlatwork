<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import CelebrationBrowser from "~/components/khmer-calendar/CelebrationBrowser.vue";
import CalendarShareButton from "~/components/khmer-calendar/CalendarShareButton.vue";
import CalendarRobot from "~/components/khmer-calendar/CalendarRobot.vue";
import CalendarFinanceDay from "~/components/khmer-calendar/CalendarFinanceDay.vue";
import CalendarFinanceMenu, {
  type CalendarFinanceMenuItem,
} from "~/components/khmer-calendar/CalendarFinanceMenu.vue";
import CalendarFinanceSheet from "~/components/khmer-calendar/CalendarFinanceSheet.vue";
import ExpenseEntryEditDialog from "~/components/expense-tracker/ExpenseEntryEditDialog.vue";
import { useCalendarFinance } from "~/composables/useCalendarFinance";
import { formatCalendarAmount, type CalendarFinanceDay as DayMoney } from "~/lib/calendar-finance";
import { createExpenseRow, createIncomeRow, type ExpenseRow } from "~/lib/expense-tracker";
import { VAULT_CALENDAR } from "~/lib/expense-vault/vault-calendar";
import { CALENDAR_MONEY_QUERY, EXPENSE_CALENDAR_PATH } from "~/lib/secure-document";
import { calendarSeason } from "~/lib/calendar-season";
import {
  calendarDetailPath,
  getCalendarDetailMeta,
  parseCalendarDate,
} from "~/lib/calendar-sharing";
import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Expand,
  ExternalLink,
  Flower2,
  List,
  Lock,
  LogIn,
  LogOut,
  Minimize,
  Moon,
  Plus,
  Pencil,
  RotateCcw,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Wallet,
} from "lucide-vue-next";
import { useCalendarLanguage } from "~/composables/useCalendarLanguage";
import { useAuth } from "~/composables/useAuth";
import { useColorMode } from "~/composables/useColorMode";
import { useRoster } from "~/composables/useRoster";
import { calculateDayWorkingHours, getRosterDayColors } from "~/lib/roster";
import type { RosterDay, RosterEntryStatus, RosterGeneratePreview } from "~/types/roster";
import RosterBulkStatusModal from "~/components/roster/RosterBulkStatusModal.vue";
import RosterDayEditorModal from "~/components/roster/RosterDayEditorModal.vue";
import RosterSummaryBar from "~/components/roster/RosterSummaryBar.vue";
import RosterGeneratorModal from "~/components/roster/RosterGeneratorModal.vue";
import RosterSettingsModal from "~/components/roster/RosterSettingsModal.vue";
import RosterExportModal from "~/components/roster/RosterExportModal.vue";
import RosterEntryBadge from "~/components/roster/RosterEntryBadge.vue";
import {
  calendarDateKey,
  ENGLISH_MONTHS,
  getCalendarMonth,
  getDayDetails,
  getPhnomPenhToday,
  KHMER_MONTHS,
  KHMER_WEEKDAYS,
  lunarDateText,
  lunarYearText,
  MAX_CALENDAR_YEAR,
  MIN_CALENDAR_YEAR,
  moveCalendarMonth,
  toKhmerDigits,
  type CalendarDate,
  type CalendarDay,
} from "~/lib/khmer-calendar";
import {
  getHolidaySchedule,
  type CalendarEvent,
} from "~/data/cambodia-holidays";



definePageMeta({ layout: false, blankCanvas: true });

const route = useRoute();
const { product: calendarProduct, linkTo } = useProductDomain();
const productLanguage = calendarProduct ? useCalendarLanguage() : null;
const localKhmer = ref(route.query.lang !== "en");
// Product chrome and calendar/roster content use the same preference; main-host local switching stays independent.
const khmer = computed({
  get: () => productLanguage ? productLanguage.isKhmer.value : localKhmer.value,
  set: (value: boolean) => { if (productLanguage) productLanguage.isKhmer.value = value; else localKhmer.value = value; },
});
const { t } = useAppI18n(khmer);
useSeoMeta({ title: () => t("tools.khmerCalendar.metaTitle"), description: () => t("tools.khmerCalendar.metaDescription"), ogTitle: () => t("tools.khmerCalendar.metaOgTitle"), ogDescription: () => t("tools.khmerCalendar.metaOgDescription") });
// Nuxt serializes this initial civil date so hydration cannot cross a midnight boundary.
const today = useState<CalendarDate>("khmer-calendar-today", () =>
  getPhnomPenhToday(),
);
const selected = ref<CalendarDate>(
  parseCalendarDate(route.query.date) ?? { ...today.value },
);
watch(
  () => route.query.date,
  (value) => {
    const date = parseCalendarDate(value);
    if (date) selected.value = date;
  },
);
watch(
  () => route.query.lang,
  (value) => {
    if (!calendarProduct) localKhmer.value = value !== "en";
  },
);

const router = useRouter();
const calendarMode = ref<"calendar" | "roster">(
  route.query.mode === "roster" ? "roster" : "calendar",
);

watch(
  () => route.query.mode,
  (mode) => {
    calendarMode.value = mode === "roster" ? "roster" : "calendar";
  },
);

function setCalendarMode(mode: "calendar" | "roster") {
  calendarMode.value = mode;
  const query = { ...route.query };
  if (mode === "roster") {
    query.mode = "roster";
  } else {
    delete query.mode;
  }
  void router.replace({ query });
}

const { user, isReady: isAuthReady, fetchMe, logout } = useAuth();
const { isDark, nextColorModeLabel, toggleColorMode } = useColorMode();
const checkingSession = ref(true);
const loggingOut = ref(false);
const avatarFailed = ref(false);
watch(() => user.value?.avatarUrl, () => { avatarFailed.value = false; });
async function logoutCalendar() {
  if (loggingOut.value) return;
  loggingOut.value = true;
  try { await logout(); } finally { loggingOut.value = false; }
}
const signedIn = computed(
  () => isAuthReady.value && Boolean(user.value),
);

const rosterYear = computed(() => selected.value.year);
const rosterMonth = computed(() => selected.value.month);
const rosterOwner = computed(() => signedIn.value ? user.value?.id ?? null : null);
const roster = useRoster(rosterYear, rosterMonth, signedIn, rosterOwner);
const selectedRosterShift = computed(() => roster.shiftsByCode.value.get(roster.daysByDate.value.get(selectedKey.value)?.shiftCode ?? ""));

async function initializeCalendarSession() {
  try {
    // A previous page may have resolved a guest session before login in another tab.
    // Always check this hostname's cookies before labelling the roster's storage.
    await fetchMe();
    // SSR cannot read localStorage, and signedIn stays false for a guest, so its
    // watcher will not reload the browser data when the auth check completes.
    if (!signedIn.value) await roster.loadMonth();
  } finally {
    checkingSession.value = false;
  }
}
const leaveRestrictions = computed(() => Object.fromEntries((["PRD", "PHL", "AL", "H1", "H2"] as const).map((code) => [code, roster.leaveRestriction(selectedKey.value, code)])));

function rosterCellStyle(key: string | undefined) {
  if (!key || calendarMode.value !== "roster") return undefined;
  const colors = getRosterDayColors(roster.daysByDate.value.get(key));
  return colors ? { "--roster-day-light": colors.light, "--roster-day-dark": colors.dark, "--roster-code-light": colors.text, "--roster-code-dark": colors.darkText } : undefined;
}

const rosterEditorOpen = ref(false);
const rosterGeneratorOpen = ref(false);
const rosterSettingsOpen = ref(false);
const settingsSaved = ref(false);
let settingsSaveVersion = 0;
watch([rosterSettingsOpen, rosterOwner, rosterYear], () => {
  settingsSaveVersion += 1;
  settingsSaved.value = false;
  if (rosterSettingsOpen.value) roster.error.value = "";
}, { flush: "sync" });

async function saveRosterSettings(action: () => Promise<boolean>) {
  if (roster.saving.value || !rosterSettingsOpen.value) return;
  const version = ++settingsSaveVersion;
  settingsSaved.value = false;
  const saved = await action();
  // A request from an earlier dialog or account must not confirm the current form.
  if (version === settingsSaveVersion && rosterSettingsOpen.value) {
    settingsSaved.value = saved && !roster.error.value;
  }
}
const rosterExportOpen = ref(false);
const rosterResetConfirmOpen = ref(false);
const generatorPreview = ref<RosterGeneratePreview | null>(null);
const bulkSelectionOpen = ref(false);
const bulkStatusMessage = ref("");
watch([rosterYear, rosterMonth, calendarMode, rosterOwner], () => {
  bulkSelectionOpen.value = false;
  bulkStatusMessage.value = "";
  rosterEditorOpen.value = false; rosterGeneratorOpen.value = false; rosterSettingsOpen.value = false; rosterExportOpen.value = false;
});
async function updateSelectedStatuses(payload: { dates: string[]; status: RosterEntryStatus }) {
  const monthKey = `${selected.value.year}-${selected.value.month}`;
  const result = await roster.updateStatuses(payload.dates, payload.status);
  if (!result || monthKey !== `${selected.value.year}-${selected.value.month}`) return;
  bulkSelectionOpen.value = false;
  bulkStatusMessage.value = khmer.value ? `បានកែស្ថានភាព ${digits(result.updated)} ថ្ងៃ` : `Updated ${result.updated} entries.`;
}

function confirmResetMonth() {
  rosterResetConfirmOpen.value = true;
}

async function executeResetMonth() {
  if (await roster.resetMonth()) rosterResetConfirmOpen.value = false;
}

const preparingGenerator = ref(false);
async function openGenerator() {
  if (preparingGenerator.value) return;
  preparingGenerator.value = true;
  const key = `${selected.value.year}-${selected.value.month}-${rosterOwner.value ?? "guest"}`;
  try {
    const preview = await roster.previewSmartRoster();
    if (key !== `${selected.value.year}-${selected.value.month}-${rosterOwner.value ?? "guest"}` || calendarMode.value !== "roster") return;
    generatorPreview.value = preview;
    rosterGeneratorOpen.value = Boolean(preview);
  } finally {
    preparingGenerator.value = false;
  }
}

async function handleApplyGenerator() {
  if (!generatorPreview.value) return;
  if (await roster.applySmartRoster(generatorPreview.value)) rosterGeneratorOpen.value = false;
}

function toggleBulkSelection() { roster.error.value = ""; bulkSelectionOpen.value = true; }

async function saveRosterEntry(payload: Parameters<typeof roster.saveDay>[1]) {
  if (await roster.saveDay(selectedKey.value, payload)) rosterEditorOpen.value = false;
}

function handleDayClick(day: CalendarDay) {
  // The long press that just opened the quick menu must not also act as a tap.
  if (suppressDayClick) {
    suppressDayClick = false;
    return;
  }
  selectDate(day.date);
  if (calendarMode.value === "roster") {
    rosterEditorOpen.value = true;
  } else if (financeVisible.value && mobileCalendar()) {
    // The sidebar is hidden on small screens, so the day's money opens in a sheet instead.
    financeSheetOpen.value = true;
  } else {
    void activateDate(day.date);
  }
}
const calendarRoot = ref<HTMLElement | null>(null);
const fullscreen = ref(false);
const fullscreenSupported = ref(false);
const fullscreenError = ref("");
const showObservances = ref(true);
const years = Array.from(
  { length: MAX_CALENDAR_YEAR - MIN_CALENDAR_YEAR + 1 },
  (_, index) => MIN_CALENDAR_YEAR + index,
);
const months = computed(() => Array.from({ length: 12 }, (_, index) => t(`tools.khmerCalendar.months.${index + 1}`)));
const weekdayNames = computed(() => Array.from({ length: 7 }, (_, index) => t(`tools.khmerCalendar.weekdays.${index}`)));
// Monday-first grid puts Saturday (index 5) and Sunday (index 6) side by side
const gridWeekdays = computed(() => [
  weekdayNames.value[1],
  weekdayNames.value[2],
  weekdayNames.value[3],
  weekdayNames.value[4],
  weekdayNames.value[5],
  weekdayNames.value[6],
  weekdayNames.value[0],
]);
const weekdays = weekdayNames;
const cells = computed(() =>
  getCalendarMonth(selected.value.year, selected.value.month, 1),
);
const weeks = computed(() =>
  Array.from({ length: Math.ceil(cells.value.length / 7) }, (_, row) =>
    cells.value.slice(row * 7, row * 7 + 7),
    // A trailing week without dates only shrinks the real ones.
  ).filter((week) => week.some(Boolean)),
);
const monthKey = computed(() => selected.value.year * 12 + selected.value.month);
// The new month arrives from the side it lies on; the first page load stays still.
const monthDirection = ref<"" | "next" | "previous">("");
watch(monthKey, (now, before) => { monthDirection.value = now > before ? "next" : "previous"; }, { flush: "sync" });
const detail = computed(() => getDayDetails(selected.value));
const schedule = computed(() => getHolidaySchedule(selected.value.year));
const previousMonth = computed(() =>
  moveCalendarMonth(selected.value.year, selected.value.month, -1),
);
const nextMonth = computed(() =>
  moveCalendarMonth(selected.value.year, selected.value.month, 1),
);
const season = computed(() => calendarSeason(detail.value));
const todayKey = computed(() => calendarDateKey(today.value));
const selectedKey = computed(() => calendarDateKey(selected.value));
const monthTitle = computed(
  () =>
    `${months.value[selected.value.month - 1]} ${digits(selected.value.year)}`,
);
const lunarMonths = computed(() =>
  [
    ...new Set(
      cells.value
        .filter((day) => day !== null)
        .map((day) => day.lunar.monthName),
    ),
  ].join(" · "),
);
const monthEvents = computed(() =>
  cells.value
    .filter((day) => day !== null)
    .flatMap((day) =>
      day.events
        .filter(visibleEvent)
        .map((event) => ({ ...event, day: day.date.day })),
    ),
);
const selectedEvents = computed(() => detail.value.events.filter(visibleEvent));
const monthHolidayCount = computed(
  () => cells.value.filter((day) => day && publicHoliday(day)).length,
);
const lunarYear = computed(() => lunarYearText(detail.value));
const selectedDateLabel = computed(
  () =>
    `${weekdays.value[detail.value.weekday]} ${digits(selected.value.day)} ${months.value[selected.value.month - 1]} ${digits(selected.value.year)}`,
);

// Income and expenses from the Expense Tracker. Nothing is requested until the toggle is on.
// Present only on the Expense Tracker's protected calendar page, where an unlocked vault may be read.
const vaultCalendar = inject(VAULT_CALENDAR, null);
const finance = useCalendarFinance({
  userId: rosterOwner,
  year: rosterYear,
  month: rosterMonth,
  selectedDate: selectedKey,
  ...(vaultCalendar
    ? { store: vaultCalendar.store, hasVault: async () => false, pinned: true }
    : {}),
});
const trackerHref = linkTo("/tools/expense-tracker");
/** The same date, language and view on the other calendar. */
function calendarHref(path: string, extra: Record<string, string> = {}) {
  const query = new URLSearchParams(extra);
  for (const name of ["date", "lang", "mode"]) {
    const value = route.query[name];
    if (typeof value === "string") query.set(name, value);
  }
  const search = query.toString();
  return `${linkTo(path)}${search ? `?${search}` : ""}`;
}
const privateCalendarHref = computed(() => calendarHref(EXPENSE_CALENDAR_PATH));
// A vault owner who asked for amounts gets them where they can be decrypted, without another tap.
// `replace`, so Back does not return to a page that forwards again.
watch(
  () => finance.status.value,
  (status) => {
    if (status === "encrypted" && !vaultCalendar && calendarMode.value === "calendar")
      window.location.replace(privateCalendarHref.value);
  },
);
// Coming back from the protected calendar with amounts turned off: remember that here, or this
// page would forward straight back.
watch(
  rosterOwner,
  (owner) => {
    if (!owner || vaultCalendar || route.query[CALENDAR_MONEY_QUERY] !== "off") return;
    finance.setEnabled(false);
    const { [CALENDAR_MONEY_QUERY]: _handled, ...query } = route.query;
    void router.replace({ query });
  },
  { immediate: true },
);
// Money belongs to the personal calendar view; roster cells keep their own content.
const financeOn = computed(
  () => calendarMode.value === "calendar" && finance.enabled.value,
);
const financeVisible = computed(
  () => calendarMode.value === "calendar" && finance.visible.value,
);
const NO_MONEY = new Map<string, DayMoney>();
const financeDays = computed(() =>
  financeVisible.value ? finance.days.value : NO_MONEY,
);
const financeSignIn = ref(false);
const financeSheetOpen = ref(false);
const financeDayPanel = ref<InstanceType<typeof CalendarFinanceDay> | null>(null);
const financeDraft = ref<{
  mode: "create" | "edit";
  row: ExpenseRow;
  /** Where the entry was before this edit, so both days can be refreshed if it moves. */
  previousDate: string;
} | null>(null);
const dateMenu = ref<{ x: number; y: number } | null>(null);
const financeEntriesError = computed(() =>
  finance.entriesError.value ? t(finance.entriesError.value) : "",
);
const financeActionError = computed(() =>
  finance.actionError.value ? t(finance.actionError.value) : "",
);
const dateMenuItems = computed<CalendarFinanceMenuItem[]>(() => [
  { id: "expense", label: t("tools.khmerCalendar.finance.addExpense"), icon: Plus, tone: "expense" },
  { id: "income", label: t("tools.khmerCalendar.finance.addIncome"), icon: Plus, tone: "income" },
  { id: "transactions", label: t("tools.khmerCalendar.finance.viewTransactions"), icon: List, divided: true },
  { id: "summary", label: t("tools.khmerCalendar.finance.viewDailySummary"), icon: Wallet },
  { id: "tracker", label: t("tools.khmerCalendar.finance.openTracker"), icon: ExternalLink, href: trackerHref, divided: true },
]);

function money(value: number, sign: "income" | "expense" | "net", compact = true) {
  return formatCalendarAmount(value, finance.currency.value, sign, compact);
}
function toggleFinance() {
  if (!signedIn.value) {
    // Amounts are private to an account, so a guest is pointed to sign-in instead.
    financeSignIn.value = !financeSignIn.value;
    return;
  }
  // The protected calendar only exists to show amounts, so hiding them means leaving it.
  if (vaultCalendar)
    return window.location.replace(
      calendarHref("/tools/khmer-calendar", { [CALENDAR_MONEY_QUERY]: "off" }),
    );
  finance.setEnabled(!finance.enabled.value);
}

function openFinanceEntry(type: "expense" | "income", date = selectedKey.value) {
  if (!financeVisible.value || finance.busy.value) return;
  dateMenu.value = null;
  finance.actionError.value = "";
  const row = type === "income" ? createIncomeRow(undefined, date) : createExpenseRow(undefined, date);
  // One client ID per draft, so retrying after a lost response cannot add the entry twice.
  financeDraft.value = { mode: "create", previousDate: date, row: { ...row, id: crypto.randomUUID() } };
}
function editFinanceEntry(row: ExpenseRow) {
  if (finance.busy.value) return;
  finance.actionError.value = "";
  // A detached copy keeps typing and Cancel separate from the saved list.
  financeDraft.value = { mode: "edit", previousDate: row.date, row: { ...row } };
}
function duplicateFinanceEntry(row: ExpenseRow) {
  if (finance.busy.value) return;
  finance.actionError.value = "";
  // The copy opens in the form first, so it can be adjusted or moved to another day before saving.
  financeDraft.value = {
    mode: "create",
    previousDate: row.date,
    row: { ...row, id: crypto.randomUUID(), updatedAt: undefined },
  };
}
function closeFinanceEntry() {
  if (finance.busy.value) return;
  financeDraft.value = null;
  finance.actionError.value = "";
}
async function saveFinanceEntry(row: ExpenseRow) {
  const draft = financeDraft.value;
  if (!draft) return;
  if (await finance.saveEntry(row, draft.previousDate)) financeDraft.value = null;
}
function addFromCell(day: CalendarDay) {
  if (selectDate(day.date)) openFinanceEntry("expense");
}
function handleDayDoubleClick(day: CalendarDay) {
  if (!financeVisible.value || mobileCalendar()) return;
  addFromCell(day);
}

function openDateMenu(day: CalendarDay, point: { x: number; y: number }) {
  // Every menu action then applies to the date that was clicked.
  if (selectDate(day.date)) dateMenu.value = point;
}
function handleDayContextMenu(event: MouseEvent, day: CalendarDay) {
  // With amounts hidden the calendar keeps the browser's own menu.
  if (!financeVisible.value) return;
  event.preventDefault();
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const inside =
    event.clientX >= box.left && event.clientX <= box.right &&
    event.clientY >= box.top && event.clientY <= box.bottom;
  // The keyboard's menu key reports no pointer position, so the menu opens on the date itself.
  openDateMenu(
    day,
    inside
      ? { x: event.clientX, y: event.clientY }
      : { x: box.left + box.width / 2, y: box.top + box.height / 2 },
  );
}
async function runDateMenu(action: string) {
  dateMenu.value = null;
  if (action === "expense" || action === "income") return openFinanceEntry(action);
  if (action !== "transactions" && action !== "summary") return;
  if (mobileCalendar()) {
    financeSheetOpen.value = true;
    return;
  }
  await nextTick();
  if (action === "summary") financeDayPanel.value?.focusSummary();
  else financeDayPanel.value?.focusTransactions();
}

// Touch has no right click: holding a date opens the same quick menu.
const LONG_PRESS_MS = 500;
const LONG_PRESS_SLOP = 10;
let longPress: { timer: ReturnType<typeof setTimeout>; x: number; y: number } | null = null;
let suppressDayClick = false;
function cancelLongPress() {
  if (longPress) clearTimeout(longPress.timer);
  longPress = null;
}
function handleDayPointerDown(event: PointerEvent, day: CalendarDay) {
  suppressDayClick = false;
  cancelLongPress();
  if (!financeVisible.value || event.pointerType === "mouse") return;
  const point = { x: event.clientX, y: event.clientY };
  longPress = {
    ...point,
    timer: setTimeout(() => {
      longPress = null;
      suppressDayClick = true;
      openDateMenu(day, point);
    }, LONG_PRESS_MS),
  };
}
function handleDayPointerMove(event: PointerEvent) {
  // A finger that travels is scrolling the month, not holding a date.
  if (longPress && Math.hypot(event.clientX - longPress.x, event.clientY - longPress.y) > LONG_PRESS_SLOP)
    cancelLongPress();
}

watch(financeVisible, (visible) => {
  if (visible) return;
  // Hiding amounts also closes everything that could still show or change them.
  dateMenu.value = null;
  financeSheetOpen.value = false;
  financeDraft.value = null;
  cancelLongPress();
});
watch(signedIn, (value) => {
  if (value) financeSignIn.value = false;
});
// The tracker may have changed these entries in another tab while this one was in the background.
function refreshFinance() {
  void finance.refresh(15_000);
}

function digits(value: number | string) {
  return khmer.value ? toKhmerDigits(value) : String(value);
}
const d = digits;
function eventName(event: CalendarEvent) {
  return khmer.value ? event.nameKm : event.nameEn;
}
function publicHoliday(day: CalendarDay) {
  return day.events.some((event) => event.kind === "public-holiday");
}
function visibleEvent(event: CalendarEvent) {
  return showObservances.value || event.kind === "public-holiday";
}
function lunarLabel(day: CalendarDay) {
  return `${toKhmerDigits(day.lunar.day)}${day.lunar.moonPhaseName}`;
}
function dayLabel(day: CalendarDay) {
  return [
    `${weekdays.value[day.weekday]} ${digits(day.date.day)} ${months.value[day.date.month - 1]} ${digits(day.date.year)}`,
    lunarDateText(day),
    day.holyDay ? t("tools.khmerCalendar.buddhistHolyDay") : "",
    ...day.events.filter(visibleEvent).map(eventName),
    ...dayMoneyLabels(day.key),
  ]
    .filter(Boolean)
    .join(" · ");
}

function dayMoneyLabels(key: string) {
  const day = financeDays.value.get(key);
  if (!day) return [];
  return [
    day.income ? `${t("tools.khmerCalendar.finance.income")} ${money(day.income, "income", false)}` : "",
    day.spent ? `${t("tools.khmerCalendar.finance.expense")} ${money(day.spent, "expense", false)}` : "",
  ];
}

function selectDate(date: CalendarDate) {
  // All navigation enters through validation, including keyboard moves at the supported limits.
  try {
    getDayDetails(date);
    selected.value = { ...date };
    return true;
  } catch {
    return false;
  }
}
function mobileCalendar() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 850px)").matches
  );
}
async function activateDate(date: CalendarDate) {
  if (!selectDate(date)) return;
  // A separate page keeps mobile date details reachable without scrolling past the month grid.
  if (mobileCalendar())
    await navigateTo(calendarDetailPath(date, undefined, khmer.value));
}
function selectCelebrationDate(date: CalendarDate) {
  if (mobileCalendar()) return activateDate(date);
  selectDate(date);
  calendarRoot.value
    ?.querySelector(".month-panel")
    ?.scrollIntoView({ block: "start" });
}
function setMonthYear(year: number, month: number) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  selectDate({ year, month, day: Math.min(selected.value.day, lastDay) });
}
function changeMonth(offset: number) {
  const target = moveCalendarMonth(
    selected.value.year,
    selected.value.month,
    offset,
  );
  if (target) setMonthYear(target.year, target.month);
}
function goToday() {
  today.value = getPhnomPenhToday();
  selectDate(today.value);
}

async function handleDayKey(event: KeyboardEvent, day: CalendarDay) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const colIndex = (day.weekday + 6) % 7;
  const offsets: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
    Home: -colIndex,
    End: 6 - colIndex,
  };
  if (event.key === "PageUp" || event.key === "PageDown") {
    event.preventDefault();
    changeMonth(event.key === "PageUp" ? -1 : 1);
  } else if (event.key in offsets) {
    event.preventDefault();
    const target = new Date(
      Date.UTC(
        day.date.year,
        day.date.month - 1,
        day.date.day + offsets[event.key]!,
      ),
    );
    selectDate({
      year: target.getUTCFullYear(),
      month: target.getUTCMonth() + 1,
      day: target.getUTCDate(),
    });
  } else return;
  await nextTick();
  calendarRoot.value
    ?.querySelector<HTMLButtonElement>(`[data-date="${selectedKey.value}"]`)
    ?.focus();
}

function syncFullscreen() {
  fullscreen.value = Boolean(
    calendarRoot.value && document.fullscreenElement === calendarRoot.value,
  );
}
async function toggleFullscreen() {
  fullscreenError.value = "";
  try {
    if (document.fullscreenElement === calendarRoot.value)
      await document.exitFullscreen();
    else await calendarRoot.value?.requestFullscreen();
    syncFullscreen();
  } catch {
    // Mobile browsers and embedded tabs may deny fullscreen; the full-window calendar remains usable.
    fullscreenError.value = t("tools.khmerCalendar.fullscreenIsUnavailableInThisBrowserYouCanKeep");
  }
}
let todayTimer: ReturnType<typeof setInterval> | undefined;
function refreshToday() {
  today.value = getPhnomPenhToday();
}
onMounted(() => {
  void initializeCalendarSession();
  fullscreenSupported.value = Boolean(
    document.fullscreenEnabled && calendarRoot.value?.requestFullscreen,
  );
  refreshToday();
  todayTimer = setInterval(refreshToday, 60_000);
  document.addEventListener("fullscreenchange", syncFullscreen);
  window.addEventListener("focus", refreshToday);
  window.addEventListener("focus", refreshFinance);
  finance.start();
});
onBeforeUnmount(() => {
  if (todayTimer) clearInterval(todayTimer);
  document.removeEventListener("fullscreenchange", syncFullscreen);
  window.removeEventListener("focus", refreshToday);
  window.removeEventListener("focus", refreshFinance);
  cancelLongPress();
  if (calendarRoot.value && document.fullscreenElement === calendarRoot.value)
    void document.exitFullscreen().catch(() => undefined);
});
</script>

<template>
  <main
    ref="calendarRoot"
    class="khmer-calendar"
    :class="{
      'font-khmer': khmer,
      'is-roster': calendarMode === 'roster',
      'has-product-header': Boolean(calendarProduct),
    }"
    :lang="khmer ? 'km' : 'en'"
  >
    <header class="calendar-header">
      <div class="brand-row">
        <NuxtLink v-if="!calendarProduct" to="/tools" class="back-link"
          ><ArrowLeft :size="15" aria-hidden="true" /> ChlatWork
          <span>/ {{ t("tools.khmerCalendar.tools") }}</span></NuxtLink
        >
        <div class="calendar-mode-switch" role="tablist" :aria-label="khmer ? 'របៀបប្រតិទិន' : 'Calendar Mode'">
          <button
            type="button"
            role="tab"
            :aria-selected="calendarMode === 'calendar'"
            class="mode-switch-btn"
            :class="{ 'is-active': calendarMode === 'calendar' }"
            @click="setCalendarMode('calendar')"
          >
            <CalendarDays :size="14" aria-hidden="true" />
            <span>{{ khmer ? "ប្រតិទិនខ្មែរ" : "Khmer Calendar" }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="calendarMode === 'roster'"
            class="mode-switch-btn"
            :class="{ 'is-active': calendarMode === 'roster' }"
            @click="setCalendarMode('roster')"
          >
            <Briefcase :size="14" aria-hidden="true" />
            <span>{{ khmer ? "តារាងវេនខ្ញុំ" : "My Roster" }}</span>
          </button>
        </div>
        <div class="header-actions">
          <template v-if="!calendarProduct">
          <span v-if="checkingSession" class="calendar-session-status" role="status">{{ khmer ? 'កំពុងពិនិត្យគណនី…' : 'Checking sign-in…' }}</span>
          <template v-else-if="signedIn">
            <NuxtLink to="/account" class="calendar-account" :title="user?.name || (khmer ? 'គណនីរបស់ខ្ញុំ' : 'My account')">
              <img v-if="user?.avatarUrl && !avatarFailed" :src="user.avatarUrl" alt="" referrerpolicy="no-referrer" @error="avatarFailed = true" />
              <span v-else class="account-initial">{{ (user?.name || user?.email || 'U').slice(0, 1).toUpperCase() }}</span>
              <span class="account-name">{{ user?.name || (khmer ? 'គណនី' : 'Account') }}</span>
            </NuxtLink>
            <button type="button" class="icon-button" :disabled="loggingOut" :aria-label="khmer ? 'ចាកចេញពីគណនី' : 'Log out'" @click="logoutCalendar"><LogOut :size="17" aria-hidden="true" /></button>
          </template>
          <NuxtLink v-else :to="{ path: '/login', query: { redirect: route.fullPath || '/tools/khmer-calendar' } }" class="calendar-login"><LogIn :size="16" aria-hidden="true" /><span>{{ khmer ? 'ចូល' : 'Log in' }}</span></NuxtLink>
          <button type="button" class="icon-button" :aria-label="nextColorModeLabel" @click="toggleColorMode"><component :is="isDark ? Sun : Moon" :size="17" aria-hidden="true" /></button>
          <button
            type="button"
            class="language-button"
            :aria-label="t(&quot;tools.khmerCalendar.message&quot;)"
            @click="khmer = !khmer"
          >
            {{ t("tools.khmerCalendar.message_2") }}
          </button>
          </template>
          <button
            v-if="fullscreenSupported"
            type="button"
            class="icon-button"
            :aria-label="
              fullscreen
                ? t(&quot;tools.khmerCalendar.exitFullscreen&quot;)
                : t(&quot;tools.khmerCalendar.enterFullscreen&quot;)
            "
            :title="t(&quot;tools.khmerCalendar.fullscreen&quot;)"
            @click="toggleFullscreen"
          >
            <component
              :is="fullscreen ? Minimize : Expand"
              :size="18"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
      <div class="title-row">
        <div class="calendar-emblem">
          <component
            :is="calendarMode === 'roster' ? Briefcase : CalendarDays"
            :size="27"
            :stroke-width="1.5"
            aria-hidden="true"
          />
        </div>
        <div>
          <p class="eyebrow">
            {{
              calendarMode === "roster"
                ? (khmer ? "កាលវិភាគវេនការងារ និងការឈប់សម្រាកផ្ទាល់ខ្លួន" : "Personal Shifts & Leave Schedule")
                : t("tools.khmerCalendar.datesTraditionCambodia")
            }}
          </p>
          <h1>
            {{
              calendarMode === "roster"
                ? (khmer ? "តារាងវេនការងារខ្ញុំ" : "My Roster")
                : t("tools.khmerCalendar.khmerCalendar")
            }}
          </h1>
          <p class="header-description">
            {{
              calendarMode === "roster"
                ? (khmer ? "រៀបចំវេនការងារ កត់ត្រា PRD, PHL, AL និងនាំចេញតារាងវេន" : "Plan shifts, track PRD, PHL, AL balances, and export monthly roster")
                : t("tools.khmerCalendar.khmerLunarDatesCelebrationsAroundTheWorld")
            }}
          </p>
        </div>
        <div class="today-summary">
          <span>{{ t("tools.khmerCalendar.todayInCambodia") }}</span
          ><strong
            >{{ digits(today.day) }} {{ months[today.month - 1] }}
            {{ digits(today.year) }}</strong
          ><small>Asia/Phnom_Penh · UTC+7</small>
        </div>
      </div>
    </header>

    <div class="calendar-content">
      <p v-if="fullscreenError" role="status" class="notice">
        {{ fullscreenError }}
      </p>
      <p v-if="calendarMode === 'roster' && roster.error.value && !bulkSelectionOpen && !rosterSettingsOpen" role="alert" class="notice">{{ roster.error.value }}</p>
      <p v-if="bulkStatusMessage" role="status" class="roster-status-toast">{{ bulkStatusMessage }}</p>
      <div class="calendar-workspace">
        <section
          class="month-panel"
          :aria-label="t(&quot;tools.khmerCalendar.monthlyCalendar&quot;)"
        >
          <div class="month-toolbar">
            <div class="month-heading">
              <h2 aria-live="polite">{{ monthTitle }}</h2>
              <p v-if="calendarMode !== 'roster'" class="font-khmer" lang="km">{{ lunarMonths }}</p>
              <p v-else class="assignment-coverage" :class="{ 'is-incomplete': roster.summary.value.unassignedDays > 0 }" role="status" aria-live="polite">
                {{ khmer ? "បានកំណត់" : "Assigned" }}
                <strong>{{ digits(roster.summary.value.totalDays - roster.summary.value.unassignedDays) }} / {{ digits(roster.summary.value.totalDays) }}</strong>
                {{ khmer ? "ថ្ងៃ" : "days" }}
                <span v-if="!checkingSession" class="roster-storage-status">
                  ·
                  <span v-if="signedIn">{{ khmer ? 'តារាងវេនគណនី' : 'Account roster' }}</span>
                  <NuxtLink v-else :to="{ path: '/login', query: { redirect: route.fullPath || '/tools/khmer-calendar' } }" :title="khmer ? 'ចូលគណនីនៅលើគេហទំព័រនេះ ដើម្បីបើកតារាងវេនគណនី។ ទិន្នន័យក្នុងកម្មវិធីរុករកនៅដាច់ដោយឡែក។' : 'Sign in on this site to open your account roster. Browser-only data stays separate.'">{{ khmer ? 'ភ្ញៀវ · រក្សាទុកតែក្នុងកម្មវិធីរុករកនេះ' : 'Guest · this browser only' }}</NuxtLink>
                </span>
              </p>
            </div>
            <div class="date-selectors">
              <label class="sr-only" for="calendar-month">{{
                t("tools.khmerCalendar.month")
              }}</label>
              <ModernSelect
                id="calendar-month"
                class="w-40"
                :value="selected.month"
                :search-placeholder="t(&quot;tools.khmerCalendar.searchMonths&quot;)"
                @change="
                  setMonthYear(
                    selected.year,
                    Number(($event.target as HTMLSelectElement).value),
                  )
                "
              >
                <option
                  v-for="(month, index) in months"
                  :key="index"
                  :value="index + 1"
                >
                  {{ month }}
                </option>
              </ModernSelect>
              <label class="sr-only" for="calendar-year">{{
                t("tools.khmerCalendar.year")
              }}</label>
              <ModernSelect
                id="calendar-year"
                class="w-28"
                :value="selected.year"
                :search-placeholder="t(&quot;tools.khmerCalendar.searchYears&quot;)"
                @change="
                  setMonthYear(
                    Number(($event.target as HTMLSelectElement).value),
                    selected.month,
                  )
                "
              >
                <option v-for="year in years" :key="year" :value="year">
                  {{ digits(year) }}
                </option>
              </ModernSelect>
            </div>
            <button
              v-if="calendarMode !== 'roster'"
              type="button"
              class="finance-toggle"
              :class="{ 'is-on': financeOn }"
              :aria-pressed="financeOn"
              :disabled="checkingSession"
              :title="t(financeOn ? 'tools.khmerCalendar.finance.hide' : 'tools.khmerCalendar.finance.toggle')"
              @click="toggleFinance"
            >
              <Wallet :size="15" aria-hidden="true" />
              <span>{{ t("tools.khmerCalendar.finance.toggle") }}</span>
            </button>
            <div class="month-controls">
              <button
                type="button"
                class="icon-button"
                :disabled="!previousMonth"
                :aria-label="t(&quot;tools.khmerCalendar.previousMonth&quot;)"
                @click="changeMonth(-1)"
              >
                <ChevronLeft :size="19" aria-hidden="true" />
              </button>
              <button type="button" class="today-button" @click="goToday">
                {{ t("tools.khmerCalendar.today") }}
              </button>
              <button
                type="button"
                class="icon-button"
                :disabled="!nextMonth"
                :aria-label="t(&quot;tools.khmerCalendar.nextMonth&quot;)"
                @click="changeMonth(1)"
              >
                <ChevronRight :size="19" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div v-if="calendarMode === 'roster'" class="roster-summary-container">
            <RosterSummaryBar
              :summary="roster.summary.value"
              :year="selected.year"
              :khmer="khmer"
            />
          </div>

          <div
            v-if="financeOn || (financeSignIn && !signedIn && calendarMode !== 'roster')"
            class="finance-summary"
            role="group"
            :aria-label="t('tools.khmerCalendar.finance.monthlySummary')"
          >
            <template v-if="financeVisible">
              <span class="is-income"><small>{{ t("tools.khmerCalendar.finance.totalIncome") }}</small><strong :title="money(finance.monthTotals.value.income, 'income', false)">{{ money(finance.monthTotals.value.income, "income") }}</strong></span>
              <span class="is-expense"><small>{{ t("tools.khmerCalendar.finance.totalExpense") }}</small><strong :title="money(finance.monthTotals.value.spent, 'expense', false)">{{ money(finance.monthTotals.value.spent, "expense") }}</strong></span>
              <span><small>{{ t("tools.khmerCalendar.finance.netBalance") }}</small><strong :title="money(finance.monthTotals.value.net, 'net', false)">{{ money(finance.monthTotals.value.net, "net") }}</strong></span>
              <button type="button" class="finance-summary-add" :disabled="finance.busy.value" aria-haspopup="dialog" @click="openFinanceEntry('expense')">
                <Plus :size="14" aria-hidden="true" />{{ t("tools.khmerCalendar.finance.addTransaction") }}
              </button>
            </template>
            <p v-else-if="!signedIn" role="status">
              {{ t("tools.khmerCalendar.finance.signIn") }}
              <NuxtLink :to="{ path: '/login', query: { redirect: route.fullPath || '/tools/khmer-calendar' } }">{{ khmer ? "ចូល" : "Log in" }}</NuxtLink>
            </p>
            <p v-else-if="finance.status.value === 'encrypted'" role="status">
              {{ t("tools.khmerCalendar.finance.encrypted") }}
              <a :href="privateCalendarHref">{{ t("tools.khmerCalendar.finance.openPrivateCalendar") }}</a>
            </p>
            <p v-else-if="finance.status.value === 'error'" role="alert">
              {{ t("tools.khmerCalendar.finance.loadFailed") }}
              <button type="button" @click="finance.retry()">{{ t("tools.khmerCalendar.finance.retry") }}</button>
            </p>
            <p v-else role="status">{{ t("tools.khmerCalendar.finance.loading") }}</p>
          </div>

          <table class="month-grid" :class="{ 'has-finance': financeVisible }" role="table" :style="{ '--calendar-week-rows': weeks.length }">
            <caption class="sr-only">
              {{
                monthTitle
              }}
              ·
              {{
                t("tools.khmerCalendar.useArrowKeysToSelectADatePageUp")
              }}
            </caption>
            <thead>
              <tr>
                <th
                  v-for="(weekday, index) in gridWeekdays"
                  :key="index"
                  scope="col"
                  :class="{ 'sunday-heading': index === 6 }"
                >
                  <abbr :title="weekday"><span class="weekday-full">{{
                    khmer ? weekday : weekday.slice(0, 3)
                  }}</span
                    ><span class="weekday-compact" aria-hidden="true">{{
                      khmer
                        ? [
                            "ចន្ទ",
                            "អង្គារ",
                            "ពុធ",
                            "ព្រហ",
                            "សុក្រ",
                            "សៅរ៍",
                            "អាទិត្យ",
                          ][index]
                        : weekday.slice(0, 3)
                    }}</span></abbr>
                </th>
              </tr>
            </thead>
            <tbody :key="monthKey" :class="monthDirection && `month-enter-${monthDirection}`">
              <tr v-for="(week, row) in weeks" :key="row">
                <td
                  v-for="(day, column) in week"
                  :key="day?.key ?? `blank-${row}-${column}`"
                  :class="{ 'blank-day': !day, 'roster-colored-day': day && calendarMode === 'roster' && Boolean(getRosterDayColors(roster.daysByDate.value.get(day.key))) }"
                  :style="rosterCellStyle(day?.key)"
                >
                  <button
                    v-if="day"
                    type="button"
                    class="day-button"
                    :class="{
                      'is-selected': day.key === selectedKey,
                      'is-today': day.key === todayKey,
                      'is-holiday': publicHoliday(day),
                      'is-sunday': day.weekday === 0,
                      'is-roster-mode': calendarMode === 'roster',
                      'has-money': financeDays.has(day.key),
                    }"
                    :data-date="day.key"
                    :aria-label="dayLabel(day)"
                    :aria-pressed="day.key === selectedKey"
                    :aria-current="day.key === todayKey ? 'date' : undefined"
                    :tabindex="day.key === selectedKey ? 0 : -1"
                    @click="handleDayClick(day)"
                    @dblclick="handleDayDoubleClick(day)"
                    @contextmenu="handleDayContextMenu($event, day)"
                    @pointerdown="handleDayPointerDown($event, day)"
                    @pointermove="handleDayPointerMove"
                    @pointerup="cancelLongPress"
                    @pointercancel="cancelLongPress"
                    @pointerleave="cancelLongPress"
                    @keydown="handleDayKey($event, day)"
                  >
                    <span class="day-top"
                      ><span class="day-number">{{ digits(day.date.day) }}</span
                      ><Lock
                        v-if="calendarMode === 'roster' && roster.daysByDate.value.get(day.key)?.isLocked"
                        :size="12"
                        class="text-slate-400"
                        aria-hidden="true"
                      /><span v-if="calendarMode !== 'roster'" class="lunar-date font-khmer" lang="km"
                        >{{ lunarLabel(day)
                        }}<span class="lunar-month">
                          {{ day.lunar.monthName }}</span
                        ></span
                      ><Flower2
                        v-if="calendarMode !== 'roster' && day.holyDay"
                        :size="15"
                        class="holy-icon"
                        aria-hidden="true"
                    /></span>
                    <template v-if="calendarMode === 'roster'">
                      <div v-if="roster.daysByDate.value.get(day.key)" class="roster-cell-badge">
                        <RosterEntryBadge
                          v-if="roster.daysByDate.value.get(day.key)?.leaveCode"
                          :code="roster.daysByDate.value.get(day.key)!.leaveCode!"
                          :leave-code="roster.daysByDate.value.get(day.key)!.leaveCode"
                          :khmer="khmer"
                        />
                        <RosterEntryBadge
                          v-if="roster.daysByDate.value.get(day.key)?.shiftCode"
                          :code="roster.daysByDate.value.get(day.key)!.shiftCode!"
                          :shift="roster.shiftsByCode.value.get(roster.daysByDate.value.get(day.key)!.shiftCode!)"
                        />
                        <span
                          v-if="roster.daysByDate.value.get(day.key)?.note"
                          class="roster-note-indicator"
                          :title="roster.daysByDate.value.get(day.key)!.note!"
                        >
                          ✎ {{ roster.daysByDate.value.get(day.key)!.note }}
                        </span>
                      </div>
                      <div v-else class="roster-empty-cell" aria-hidden="true">
                        <span class="roster-add-hint">+</span>
                      </div>
                      <div
                        v-if="day.events.filter((e) => e.kind === 'public-holiday').length"
                        class="roster-cell-holiday"
                      >
                        <span
                          class="roster-cell-holiday-tag"
                          :title="eventName(day.events.filter((e) => e.kind === 'public-holiday')[0])"
                        >
                          {{ eventName(day.events.filter((e) => e.kind === 'public-holiday')[0]) }}
                        </span>
                      </div>
                    </template>
                    <template v-else>
                      <span class="day-events" aria-hidden="true"
                        ><span
                          v-for="event in day.events
                            .filter(visibleEvent)
                            .slice(0, 2)"
                          :key="event.id"
                          class="cell-event"
                          :class="event.kind"
                          >{{ eventName(event) }}</span
                        ></span
                      >
                      <span class="mobile-markers" aria-hidden="true"
                        ><i v-if="publicHoliday(day)" class="holiday-dot" /><i
                          v-if="
                            showObservances &&
                            day.events.some(
                              (event) => event.kind === 'observance',
                            )
                          "
                          class="observance-dot"
                      /></span>
                      <!-- Below the occasions on purpose: a holiday stays the first thing read in a cell. -->
                      <span v-if="financeDays.has(day.key)" class="day-finance" aria-hidden="true"
                        ><span v-if="financeDays.get(day.key)!.income" class="is-income">{{ money(financeDays.get(day.key)!.income, "income") }}</span
                        ><span v-if="financeDays.get(day.key)!.spent" class="is-expense">{{ money(financeDays.get(day.key)!.spent, "expense") }}</span
                        ><span v-if="financeDays.get(day.key)!.income && financeDays.get(day.key)!.spent" class="is-net">= {{ money(financeDays.get(day.key)!.net, "net") }}</span
                      ></span>
                    </template>
                  </button>
                  <!-- A sibling, because a button cannot contain another button. Pointer users only: the sidebar offers the same action to everyone. -->
                  <button
                    v-if="day && financeVisible"
                    type="button"
                    class="day-add"
                    tabindex="-1"
                    :aria-label="`${t('tools.khmerCalendar.finance.addExpense')} · ${digits(day.date.day)} ${months[day.date.month - 1]}`"
                    :title="t('tools.khmerCalendar.finance.addExpense')"
                    @click="addFromCell(day)"
                  >
                    <Plus :size="13" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
          <div v-if="calendarMode === 'roster'" class="calendar-legend">
            <span><RosterEntryBadge code="Kxxx" :show-description="false" />{{ khmer ? "វេនការងារ" : "Work shift" }}</span>
            <span><RosterEntryBadge code="PRD" leave-code="PRD" :show-description="false" />{{ khmer ? "ថ្ងៃសម្រាកធម្មតា" : "Day Off" }}</span>
            <span><RosterEntryBadge code="PHL" leave-code="PHL" :show-description="false" />{{ khmer ? "ច្បាប់បុណ្យជាតិ" : "Holiday Leave" }}</span>
            <span><RosterEntryBadge code="AL" leave-code="AL" :show-description="false" />{{ khmer ? "ច្បាប់ប្រចាំឆ្នាំ" : "Annual Leave" }}</span>
            <span><RosterEntryBadge code="H1/H2" leave-code="H1" :show-description="false" />{{ khmer ? "កន្លះថ្ងៃ" : "Half-Day" }}</span>
            <small>
              {{ digits(roster.summary.value.workingDays) }} {{ khmer ? "ថ្ងៃធ្វើការ" : "work days" }} ·
              {{ digits(roster.summary.value.prdUsed) }}/{{ digits(roster.summary.value.prdAllowance) }} PRD
            </small>
          </div>
          <div v-else class="calendar-legend">
            <span
              ><i class="holiday-dot" />{{
                t("tools.khmerCalendar.publicHoliday")
              }}</span
            ><span
              ><Flower2 :size="13" class="holy-icon" aria-hidden="true" />{{
                t("tools.khmerCalendar.buddhistHolyDay")
              }}</span
            ><label class="observance-toggle"
              ><input v-model="showObservances" type="checkbox" /><i class="observance-dot" />{{
                t("tools.khmerCalendar.showObservances")
              }}</label
            ><small
              >{{ digits(monthHolidayCount) }}
              {{
                t("tools.khmerCalendar.publicHolidayDatesThisMonth")
              }}</small
            >
          </div>
          <div v-if="calendarMode === 'roster'" class="roster-toolbar-actions">
            <button
              type="button"
              class="roster-action-btn"
              :title="
                khmer ? 'បង្កើតតារាងវេនស្វ័យប្រវត្តិ' : 'Auto-Generate Roster'
              "
              @click="openGenerator"
              :disabled="preparingGenerator"
            >
              <Sparkles :size="14" aria-hidden="true" />
              <span>{{ khmer ? "បង្កើតស្វ័យប្រវត្តិ" : "Auto-Generate" }}</span>
            </button>
            <button type="button" class="roster-action-btn" :aria-expanded="bulkSelectionOpen" aria-haspopup="dialog" @click="toggleBulkSelection">
              <CheckCheck :size="14" aria-hidden="true" />
              <span>{{ khmer ? "បញ្ជាក់តារាង" : "Confirm roster" }}</span>
            </button>
            <button
              type="button"
              class="roster-action-btn"
              :title="
                khmer
                  ? 'នាំចេញតារាងវេនជារូបភាព/PDF'
                  : 'Export Roster as Image/PDF'
              "
              @click="rosterExportOpen = true"
            >
              <Download :size="14" aria-hidden="true" />
              <span>{{ khmer ? "នាំចេញ" : "Export" }}</span>
            </button>
            <button
              type="button"
              class="roster-action-btn roster-secondary-action"
              :title="khmer ? 'ការកំណត់សមតុល្យ និងវេន' : 'Roster Settings'"
              @click="rosterSettingsOpen = true"
            >
              <SettingsIcon :size="14" aria-hidden="true" />
              <span>{{ khmer ? "ការកំណត់" : "Settings" }}</span>
            </button>
            <button
              type="button"
              class="roster-action-btn roster-secondary-action roster-reset-btn"
              :title="
                khmer ? 'កំណត់ឡើងវិញនូវទិន្នន័យខែនេះ' : 'Reset Month Roster'
              "
              @click="confirmResetMonth"
            >
              <RotateCcw :size="14" aria-hidden="true" />
              <span>{{ khmer ? "កំណត់ឡើងវិញ" : "Reset" }}</span>
            </button>
          </div>
        </section>

        <aside
          class="calendar-sidebar"
          :aria-label="
            t(&quot;tools.khmerCalendar.dateDetailsAndEvents&quot;)
          "
        >

          <section class="selected-card" data-chlat-trigger>
            <div class="selected-card-heading">
            <p class="selected-eyebrow">
              {{ t("tools.khmerCalendar.selectedDate") }}
            </p>
            <button v-if="calendarMode === 'roster'" type="button" class="edit-roster-btn" @click="rosterEditorOpen = true"><Pencil :size="12" aria-hidden="true" />{{ khmer ? "កែសម្រួល" : "Edit" }}</button>
            </div>
            <CalendarRobot :key="season" class="selected-robot" :scene="season" />
            <div :key="selectedKey" class="selected-day" aria-live="polite" aria-atomic="true">
            <div class="selected-date">
              <strong>{{ digits(selected.day) }}</strong>
              <div>
                <span>{{ weekdays[detail.weekday] }}</span>
                <p>
                  {{ months[selected.month - 1] }} {{ digits(selected.year) }}
                </p>
              </div>
            </div>
            <div class="selected-lunar font-khmer" lang="km">
              <p>
                ថ្ងៃ{{ KHMER_WEEKDAYS[detail.weekday] }} {{ lunarDateText(detail) }}
              </p>
              <p class="selected-lunar-year">{{ lunarYear }}</p>
            </div>
            <span v-if="calendarMode !== 'roster' && detail.holyDay" class="holy-badge"
              ><Flower2 :size="14" aria-hidden="true" />{{
                t("tools.khmerCalendar.buddhistHolyDay")
              }}</span
            >
            </div>
            <details class="year-information">
              <summary>
                {{ t("tools.khmerCalendar.khmerYearDetails") }}
              </summary>
              <dl class="year-details">
                <div>
                  <dt>{{ t("tools.khmerCalendar.buddhistEra") }}</dt>
                  <dd>{{ digits(detail.lunar.beYear) }}</dd>
                </div>
                <div>
                  <dt>{{ t("tools.khmerCalendar.animalYear") }}</dt>
                  <dd class="font-khmer" lang="km">{{ detail.lunar.animalYearName }}</dd>
                </div>
                <div>
                  <dt>{{ t("tools.khmerCalendar.sakCycle") }}</dt>
                  <dd class="font-khmer" lang="km">{{ detail.lunar.sakName }}</dd>
                </div>
              </dl>
            </details>

            <div v-if="calendarMode === 'roster'" class="roster-selected-section">
              <h4 class="sr-only">{{ khmer ? "ផែនការងារថ្ងៃនេះ:" : "Selected Day Roster:" }}</h4>

              <div v-if="roster.daysByDate.value.get(selectedKey)" class="roster-selected-details">
                <div v-if="roster.daysByDate.value.get(selectedKey)?.leaveCode" class="roster-detail-row">
                  <span class="label">{{ khmer ? "ការឈប់សម្រាក:" : "Leave:" }}</span>
                  <RosterEntryBadge :code="roster.daysByDate.value.get(selectedKey)!.leaveCode!" :leave-code="roster.daysByDate.value.get(selectedKey)!.leaveCode" :show-description="false" />
                </div>
                <div v-if="roster.daysByDate.value.get(selectedKey)?.shiftCode" class="roster-detail-row">
                  <span class="label"><CalendarDays :size="14" aria-hidden="true" />{{ khmer ? "វេនការងារ:" : "Shift:" }}</span>
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono font-semibold">{{ roster.daysByDate.value.get(selectedKey)!.shiftCode }}</span>
                  </div>
                </div>
                <div v-if="selectedRosterShift" class="roster-detail-row">
                  <span class="label"><Clock :size="14" aria-hidden="true" />{{ khmer ? "ម៉ោង:" : "Time:" }}</span>
                  <span class="shift-hours">{{ selectedRosterShift.startTime }} – {{ selectedRosterShift.endTime }} ({{ calculateDayWorkingHours(selectedRosterShift, roster.daysByDate.value.get(selectedKey)?.leaveCode) }}h)</span>
                </div>
                <div class="roster-detail-row">
                  <span class="label">{{ khmer ? "ស្ថានភាព:" : "Status:" }}</span>
                  <span
                    class="status-pill"
                    :class="`status-${roster.daysByDate.value.get(selectedKey)!.status.toLowerCase()}`"
                  >
                    {{ roster.daysByDate.value.get(selectedKey)!.status }}
                  </span>
                </div>
                <div v-if="roster.daysByDate.value.get(selectedKey)?.note" class="roster-detail-note">
                  "{{ roster.daysByDate.value.get(selectedKey)!.note }}"
                </div>
              </div>
              <div v-else class="roster-no-entry">
                <p>{{ khmer ? "មិនទាន់បានកំណត់វេន" : "No shift or leave set" }}</p>
                <button type="button" class="set-shift-quick-btn" @click="rosterEditorOpen = true">
                  + {{ khmer ? "កំណត់វេន" : "Set shift" }}
                </button>
              </div>
            </div>
            <div v-if="calendarMode !== 'roster'" class="selected-date-actions">
              <NuxtLink :to="calendarDetailPath(selected, undefined, khmer)">{{
                t("tools.khmerCalendar.viewDateDetails")
              }}</NuxtLink>
              <CalendarShareButton
                :path="calendarDetailPath(selected, undefined, khmer)"
                :title="getCalendarDetailMeta(detail, null, khmer).title"
                :khmer="khmer"
              />
            </div>
          </section>

          <template v-if="calendarMode === 'roster'">
            <section class="day-detail-panel">
              <h3>{{ khmer ? "សកម្មភាពតារាងវេន" : "Roster Actions" }}</h3>
              <div class="roster-sidebar-actions">
                <button
                  type="button"
                  class="roster-menu-btn"
                  @click="rosterSettingsOpen = true"
                >
                  <SettingsIcon :size="15" />
                  <span>{{ khmer ? "ការកំណត់សមតុល្យ & វេន" : "Roster Settings"
                  }}</span>
                </button>
                <button
                  type="button"
                  class="roster-menu-btn roster-reset-btn"
                  @click="confirmResetMonth"
                >
                  <RotateCcw :size="15" aria-hidden="true" />
                  <span>{{ khmer ? "កំណត់ឡើងវិញ" : "Reset Month" }}</span>
                </button>
              </div>
            </section>
          </template>
          <template v-else>
            <section :key="selectedKey" class="day-detail-panel selected-day">
              <h3>{{ t("tools.khmerCalendar.holidaysObservances") }}</h3>
              <ul v-if="selectedEvents.length" class="selected-events">
                <li v-for="event in selectedEvents" :key="event.id">
                  <span class="event-type" :class="event.kind">{{
                    event.kind === "public-holiday"
                      ? t("tools.khmerCalendar.publicHoliday")
                      : t("tools.khmerCalendar.celebrationObservanceNotAPublicHoliday")
                  }}</span>
                  <p>
                    <NuxtLink
                      :to="calendarDetailPath(selected, event.id, khmer)"
                      >{{ eventName(event) }}</NuxtLink
                    >
                  </p>
                  <small v-if="event.estimated" class="estimated-note"
                    >{{ t("tools.khmerCalendar.estimated") }} ·
                    {{ khmer ? event.noteKm : event.noteEn }}</small
                  >
                </li>
              </ul>
              <p v-else class="empty-copy">
                {{
                  schedule.verified
                    ? t("tools.khmerCalendar.noListedHolidayOrObservanceForThisDate")
                    : t("tools.khmerCalendar.theOfficialPublicHolidayScheduleForThisYearIs")
                }}
              </p>
            </section>

            <section v-if="financeOn" class="day-detail-panel finance-panel">
              <h3><Wallet :size="15" aria-hidden="true" />{{ t("tools.khmerCalendar.finance.dayHeading") }}</h3>
              <CalendarFinanceDay
                ref="financeDayPanel"
                :khmer="khmer"
                :date-label="selectedDateLabel"
                :status="finance.status.value"
                :currency="finance.currency.value"
                :entries="finance.entriesDate.value === selectedKey ? finance.entries.value : []"
                :totals="finance.dayTotals.value"
                :loading="finance.entriesLoading.value || finance.entriesDate.value !== selectedKey"
                :busy="finance.busy.value"
                :error="financeEntriesError"
                :action-error="financeDraft ? '' : financeActionError"
                :tracker-href="trackerHref"
                :private-href="privateCalendarHref"
                :menu-target="fullscreen ? calendarRoot : undefined"
                @add="openFinanceEntry"
                @edit="editFinanceEntry"
                @duplicate="duplicateFinanceEntry"
                @delete="finance.deleteEntry($event)"
                @retry="finance.retry()"
                @retry-day="finance.retryDay()"
              />
            </section>

            <section class="month-event-panel">
              <div class="section-heading">
                <h3>{{ t("tools.khmerCalendar.thisMonth") }}</h3>
                <span>{{ digits(monthEvents.length) }}</span>
              </div>
              <ul v-if="monthEvents.length" class="month-event-list">
                <li
                  v-for="event in monthEvents"
                  :key="`${event.date}-${event.id}`"
                >
                  <button
                    type="button"
                    @click="
                      selectDate({
                        year: selected.year,
                        month: selected.month,
                        day: event.day,
                      })
                    "
                  >
                    <span class="event-day" :class="event.kind">{{
                      digits(event.day)
                    }}</span
                    ><span
                      >{{ eventName(event)
                      }}<small
                        >{{
                          event.kind === "public-holiday"
                            ? t("tools.khmerCalendar.publicHoliday")
                            : t("tools.khmerCalendar.celebrationObservance")
                        }}<template v-if="event.estimated">
                          · {{ t("tools.khmerCalendar.estimated") }}</template
                        ></small
                      ></span
                    ><ChevronRight :size="14" aria-hidden="true" />
                  </button>
                </li>
              </ul>
              <p v-else class="empty-copy">
                {{
                  t("tools.khmerCalendar.noListedEventsThisMonth")
                }}
              </p>
            </section>
          </template>
        </aside>
      </div>



      <RosterBulkStatusModal :open="bulkSelectionOpen" :days="roster.days.value" :year="selected.year" :month="selected.month" :month-title="monthTitle" :summary="roster.summary.value" :busy="roster.saving.value" :khmer="khmer" :status-flow-enabled="Boolean(roster.preferences.value.statusFlowEnabled)" :error="roster.error.value" :teleport-target="fullscreen ? calendarRoot : undefined" @close="bulkSelectionOpen = false" @apply="updateSelectedStatuses" />
      <RosterDayEditorModal
        :teleport-target="fullscreen ? calendarRoot : undefined"
        :leave-restrictions="leaveRestrictions"
        :busy="roster.saving.value"
        :error="roster.error.value"
        :open="rosterEditorOpen"
        :date-key="selectedKey"
        :day="detail"
        :entry="roster.daysByDate.value.get(selectedKey) || null"
        :shifts="roster.shifts.value"
        :preferences="roster.preferences.value"
        :prd-remaining="roster.summary.value.prdRemaining"
        :al-remaining="roster.summary.value.alRemaining"
        :phl-remaining="roster.summary.value.phlRemaining"
        :khmer="khmer"
        @close="rosterEditorOpen = false"
        @save="saveRosterEntry"
        @delete="roster.deleteDay($event)"
      />

      <RosterGeneratorModal
        :teleport-target="fullscreen ? calendarRoot : undefined"
        :open="rosterGeneratorOpen"
        :year="selected.year"
        :month="selected.month"
        :preferences="roster.preferences.value"
        :preview="generatorPreview"
        :khmer="khmer"
        :busy="roster.saving.value"
        @close="rosterGeneratorOpen = false"
        @apply="handleApplyGenerator"
      />

      <RosterSettingsModal
        :teleport-target="fullscreen ? calendarRoot : undefined"
        :year="selected.year"
        :open="rosterSettingsOpen"
        :preferences="roster.preferences.value"
        :shifts="roster.shifts.value"
        :balances="roster.balances.value"
        :transactions="roster.transactions.value"
        :khmer="khmer"
        :busy="roster.saving.value"
        :saved="settingsSaved"
        :error="roster.error.value"
        @close="rosterSettingsOpen = false"
        @save-preferences="saveRosterSettings(() => roster.savePreferences($event))"
        @create-shift="saveRosterSettings(() => roster.createShift($event))"
        @update-shift="(id, shift) => saveRosterSettings(() => roster.updateShift(id, shift))"
        @record-leave-adjustment="saveRosterSettings(() => roster.recordLeaveAdjustment($event))"
      />

      <RosterExportModal
        :teleport-target="fullscreen ? calendarRoot : undefined"
        :open="rosterExportOpen"
        :year="selected.year"
        :month="selected.month"
        :month-title="monthTitle"
        :days="roster.days.value"
        :shifts-by-code="roster.shiftsByCode.value"
        :preferences="roster.preferences.value"
        :summary="roster.summary.value"
        :khmer="khmer"
        @close="rosterExportOpen = false"
      />

      <CalendarFinanceMenu
        v-if="dateMenu"
        :key="`${dateMenu.x}:${dateMenu.y}`"
        :items="dateMenuItems"
        :anchor="dateMenu"
        :label="`${t('tools.khmerCalendar.finance.dayHeading')} · ${selectedDateLabel}`"
        :teleport-to="fullscreen ? calendarRoot : undefined"
        @select="runDateMenu"
        @close="dateMenu = null"
      />
      <CalendarFinanceSheet
        v-if="financeSheetOpen && financeVisible"
        v-slot="{ container }"
        :title="selectedDateLabel"
        :close-label="t('tools.khmerCalendar.finance.close')"
        @close="financeSheetOpen = false"
      >
        <CalendarFinanceDay
          :khmer="khmer"
          :date-label="selectedDateLabel"
          :status="finance.status.value"
          :currency="finance.currency.value"
          :entries="finance.entriesDate.value === selectedKey ? finance.entries.value : []"
          :totals="finance.dayTotals.value"
          :loading="finance.entriesLoading.value || finance.entriesDate.value !== selectedKey"
          :busy="finance.busy.value"
          :error="financeEntriesError"
          :action-error="financeDraft ? '' : financeActionError"
          :tracker-href="trackerHref"
                :private-href="privateCalendarHref"
          :menu-target="container"
          @add="openFinanceEntry"
          @edit="editFinanceEntry"
          @duplicate="duplicateFinanceEntry"
          @delete="finance.deleteEntry($event)"
          @retry="finance.retry()"
          @retry-day="finance.retryDay()"
        />
        <NuxtLink class="finance-sheet-link" :to="calendarDetailPath(selected, undefined, khmer)">{{ t("tools.khmerCalendar.viewDateDetails") }}</NuxtLink>
      </CalendarFinanceSheet>
      <ExpenseEntryEditDialog
        v-if="financeDraft"
        :key="financeDraft.row.id"
        :row="financeDraft.row"
        :currency="finance.currency.value"
        :busy="finance.busy.value"
        :error="financeActionError"
        :heading="financeDraft.mode === 'create' ? t(financeDraft.row.type === 'income' ? 'tools.khmerCalendar.finance.addIncome' : 'tools.khmerCalendar.finance.addExpense') : undefined"
        :description="financeDraft.mode === 'create' ? t('tools.khmerCalendar.finance.addHint') : undefined"
        :submit-label="financeDraft.mode === 'create' ? t('tools.khmerCalendar.finance.save') : undefined"
        @close="closeFinanceEntry"
        @save="saveFinanceEntry"
      />

      <!-- Reset Month Confirmation Modal -->
      <Teleport :to="fullscreen && calendarRoot ? calendarRoot : 'body'">
        <Transition
          enter-active-class="transition duration-150 ease-out"
          enter-from-class="opacity-0"
          leave-active-class="transition duration-100 ease-in"
          leave-to-class="opacity-0"
        >
          <div
            v-if="rosterResetConfirmOpen"
            class="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            @click.self="rosterResetConfirmOpen = false"
          >
            <div
              role="dialog"
              aria-modal="true"
              class="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
              :class="{ 'font-khmer': khmer }"
              @keydown.esc.prevent="rosterResetConfirmOpen = false"
            >
              <div class="flex items-center gap-3">
                <div class="tool-icon-tone tool-icon-tone-rose flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <RotateCcw :size="20" />
                </div>
                <div>
                  <h3 class="text-base font-semibold text-slate-900 dark:text-zinc-100">
                    {{ khmer ? "កំណត់ឡើងវិញ?" : "Reset Month Roster?" }}
                  </h3>
                  <p class="text-xs text-slate-500 dark:text-zinc-400">
                    {{ khmer ? `ខែ ${digits(selected.month)}/${digits(selected.year)}` : `Month ${selected.month}/${selected.year}` }}
                  </p>
                </div>
              </div>

              <p class="mt-4 text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                {{ khmer ? "តើអ្នកពិតជាចង់កំណត់ឡើងវិញនូវទិន្នន័យវេនការងារ និងការឈប់សម្រាកទាំងអស់ក្នុងខែនេះមែនទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។" : "Are you sure you want to reset all shift assignments and leave entries for this month? This cannot be undone." }}
              </p>

              <div class="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  class="rounded-lg px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  @click="rosterResetConfirmOpen = false"
                >
                  {{ khmer ? "បោះបង់" : "Cancel" }}
                </button>
                <button
                  type="button"
                  class="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
                  :disabled="roster.saving.value"
                  @click="executeResetMonth"
                >
                  {{ roster.saving.value ? khmer ? "កំពុងលុប..." : "Resetting..."
                      : khmer ? "កំណត់ឡើងវិញ" : "Reset"
                  }}
                </button>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>

      <div class="calendar-resources">
        <details v-if="calendarMode === 'calendar'" class="calendar-resource" name="calendar-resources">
          <summary>{{ khmer ? "ព្រឹត្តិការណ៍ប្រចាំឆ្នាំ" : "Annual events" }}</summary>
          <div class="calendar-resource-panel">
      <CelebrationBrowser
        v-if="calendarMode === 'calendar'"
        :year="selected.year"
        :khmer="khmer"
        @select="selectCelebrationDate"
      />
          </div>
        </details>
        <details class="calendar-resource" name="calendar-resources">
          <summary>{{ khmer ? "ប្រភព និងព័ត៌មាន" : "Sources & information" }}</summary>
          <div class="calendar-resource-panel">
      <footer class="calendar-footer">
        <div>
          <p v-if="schedule.verified">
            <strong
              >{{ digits(schedule.holidayDayCount ?? 0) }}
              {{
                t("tools.khmerCalendar.officialPublicHolidayDatesIn")
              }}
              {{ digits(selected.year) }}</strong
            ><span>{{
              t("tools.khmerCalendar.observancesAndBuddhistHolyDaysDoNotAutomaticallyMean")
            }}</span>
          </p>
          <p v-else class="coverage-notice" role="status">
            <strong>{{
              t("tools.khmerCalendar.officialHolidayScheduleUnavailableForThisYear")
            }}</strong
            ><span>{{
              t("tools.khmerCalendar.verifiedPublicHolidaysCover2026And2027LunarDates")
            }}</span>
          </p>
        </div>
        <div class="source-links">
          <span>{{ t("tools.khmerCalendar.officialSources") }}</span
          ><a
            v-for="source in schedule.sources"
            :key="source.url"
            :href="source.url"
            target="_blank"
            rel="noopener noreferrer"
            >{{ source.name }} ↗</a
          ><span v-if="!schedule.sources.length">{{
            t("tools.khmerCalendar.lunarCalendar19002100")
          }}</span>
        </div>
      </footer>
          </div>
        </details>
      </div>
    </div>
  </main>
</template>

<style scoped>
.khmer-calendar {
  --paper: #fff;
  --canvas: #f6f7f8;
  --hover: #f1f2f4;
  --ink: #202124;
  --muted: #565960;
  --line: #e6e8eb;
  --red: #c9274a;
  --today: #d42a50;
  --on-today: #fff;
  --gold: #80590f;
  --teal: #0f7257;
  --grid-line: #dde1e6;
  --grid-head: #f5f6f8;
  --cell-hover: #f3f4f6;
  --selected-bg: #fff1f4;
  --selected-line: #d12d52;
  min-height: 100dvh;
  background: var(--canvas);
  color: var(--ink);
  font-size: 14px;
  line-height: 1.7;
}
.dark .khmer-calendar {
  --paper: #232428;
  --canvas: #191a1d;
  --hover: #303136;
  --ink: #f5f5f7;
  --muted: #b4b5bd;
  --line: #35363b;
  --red: #ff7d91;
  --today: #ff647c;
  --on-today: #1c1012;
  --gold: #f5c56b;
  --teal: #5ed6b3;
  /* Lighter than the panel so every boundary stays visible on a dark surface. */
  --grid-line: #45474e;
  --grid-head: #2a2b30;
  --cell-hover: #2e2f35;
  --selected-bg: #3a262c;
  --selected-line: #ff7d91;
}
.khmer-calendar:fullscreen {
  overflow: auto;
}
.calendar-header {
  border-bottom: 1px solid var(--line);
  background: var(--paper);
  padding: 12px 30px 16px;
}
.brand-row,
.title-row,
.header-actions,
.month-toolbar,
.month-controls,
.date-selectors,
.calendar-legend,
.section-heading {
  display: flex;
  align-items: center;
}
.brand-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 10px;
  justify-content: space-between;
  margin-bottom: 10px;
}
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: min(750, var(--weight-cap));
  text-decoration: none;
}
.back-link span {
  color: var(--muted);
  font-weight: 400;
}
.header-actions {
  justify-self: end;
  gap: 10px;
}
.language-button {
  font-size: 12px;
  padding: 4px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  font-weight: min(700, var(--weight-cap));
  min-height: 36px;
}
.title-row {
  gap: 12px;
}
.calendar-emblem {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 52px;
  flex-shrink: 0;
  border: 1px solid var(--line);
  border-radius: 18px 18px 8px 8px;
  color: var(--red);
  background: color-mix(in srgb, var(--gold) 7%, var(--paper));
}
.eyebrow {
  color: var(--gold);
  font-size: 12px;
  letter-spacing: 0.14em;
  font-weight: min(650, var(--weight-cap));
  margin-bottom: 2px;
}
h1 {
  font-size: 24px;
  line-height: 1.5;
  font-weight: min(800, var(--weight-cap));
  letter-spacing: -0.025em;
}
.header-description {
  font-size: 12px;
  color: var(--muted);
  margin-top: 3px;
}
.today-summary {
  margin-left: auto;
  text-align: right;
  display: grid;
  gap: 3px;
}
.today-summary > span {
  font-size: 10px;
  color: var(--muted);
  letter-spacing: 0.08em;
}
.today-summary strong {
  font-size: 16px;
  font-weight: min(700, var(--weight-cap));
}
.today-summary small {
  font-size: 10px;
  color: var(--muted);
}
.calendar-content {
  padding: 25px 30px 20px;
  max-width: 1920px;
  margin: auto;
}
.calendar-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 310px;
  align-items: start;
  gap: 22px;
}
.month-panel {
  display: flex;
  flex-direction: column;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 15px;
  overflow: hidden;
}
.month-panel > .month-toolbar { order: 0; }
.month-panel > .calendar-options { order: 2; }
.month-panel > .roster-summary-container { order: 3; }
.month-panel > .month-grid { order: 4; }
.month-panel > .calendar-legend { order: 5; }
.month-heading .assignment-coverage {
  color: var(--teal);
  font-size: 12px;
  line-height: 1.8;
}
.month-heading .assignment-coverage.is-incomplete { color: var(--gold); }
.month-toolbar {
  flex-wrap: wrap;
  padding: 18px 22px 14px;
  justify-content: space-between;
  gap: 8px 10px;
}
.month-heading {
  flex: 1;
  min-width: 0;
}
.weekday-compact {
  display: none;
}
.roster-summary-container {
  padding: 0 12px;
}
.month-heading h2 {
  font-size: 22px;
  font-weight: min(750, var(--weight-cap));
  line-height: 1.6;
}
.month-heading p {
  color: var(--muted);
  font-size: 12px;
}
.month-controls {
  gap: 6px;
}
.icon-button {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--line);
  flex-shrink: 0;
}
.icon-button:hover:not(:disabled),
.language-button:hover,
.today-button:hover {
  background: var(--hover);
}
.icon-button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.today-button {
  border: 1px solid var(--line);
  padding: 4px 14px;
  height: 36px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: min(650, var(--weight-cap));
  transition: background 0.15s;
}

.date-selectors {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 0.8fr);
  width: 260px;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}
.date-selectors :deep(.modern-select) {
  width: 100%;
  --select-bg: var(--paper);
  --select-text: var(--ink);
  --select-muted: var(--muted);
  --select-border: var(--line);
}
.observance-toggle {
  color: var(--muted);
  display: inline-flex;
  gap: 7px;
  align-items: center;
  cursor: pointer;
  min-height: 30px;
}
.observance-toggle input {
  accent-color: var(--teal);
  width: 15px;
  height: 15px;
}
.month-grid {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
.month-grid th {
  height: 40px;
  font-size: 13px;
  color: var(--muted);
  font-weight: 600;
  background: var(--grid-head);
}
/*
 * Every cell draws only its top and left edge, so two neighbours never stack their lines into a
 * double border. The panel's own border and the legend's top edge close the outside of the grid.
 */
.month-grid th,
.month-grid td {
  border: 0;
  border-top: 1px solid var(--grid-line);
  border-left: 1px solid var(--grid-line);
}
.month-grid th:first-child,
.month-grid td:first-child {
  border-left: 0;
}
.month-grid th abbr {
  text-decoration: none;
}
.month-grid th.sunday-heading {
  color: var(--red);
}
.month-grid td {
  position: relative;
  padding: 0;
  vertical-align: top;
  height: clamp(88px, calc((100dvh - 380px) / var(--calendar-week-rows)), 160px);
}
.month-grid .roster-colored-day {
  background: var(--roster-day-light);
  --roster-code-ink: var(--roster-code-light);
}
.dark .month-grid .roster-colored-day {
  background: var(--roster-day-dark);
  --roster-code-ink: var(--roster-code-dark);
}
.roster-colored-day .day-button.is-selected,
.roster-colored-day .day-button:hover {
  background: transparent;
}
.day-button {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 90px;
  padding: 8px 9px;
  text-align: left;
  position: relative;
  min-width: 0;
  overflow: hidden;
  /* Square and edge to edge: a day is a cell of the grid, not a card floating inside it. */
  border: 1.5px solid transparent;
  transition: background 0.16s ease, border-color 0.16s ease;
}
.day-button:hover {
  background: var(--cell-hover);
}
.day-button.is-selected {
  border-color: var(--selected-line);
  background: var(--selected-bg);
}


.day-button.is-bulk-selected {
  border-color: var(--teal);
  box-shadow: inset 0 0 0 1px var(--teal);
}
.day-button:disabled {
  cursor: default;
  opacity: 0.55;
}
.day-top {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-width: 0;
}
.day-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.6em;
  height: 1.6em;
  margin-left: -4px;
  border-radius: 999px;
  font-size: 20px;
  font-weight: min(650, var(--weight-cap));
  line-height: 1;
}
.is-holiday .day-number,
.is-sunday .day-number {
  color: var(--red);
}
.is-today .day-number {
  background: var(--today);
  color: var(--on-today);
}
.holy-icon {
  color: var(--gold);
  flex-shrink: 0;
}

.lunar-date {
  margin-left: auto;
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
  line-height: 1.7;
}
.lunar-month {
  display: none;
}
.day-events {
  display: grid;
  gap: 3px;
  width: 100%;
  margin-top: 4px;
}
.cell-event {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  width: 100%;
  font-size: 12px;
  border-radius: 6px;
  padding: 1px 7px;
  line-height: 1.75;
}
.public-holiday {
  color: var(--red);
  background: color-mix(in srgb, var(--red) 11%, transparent);
}
.observance {
  color: var(--teal);
  background: color-mix(in srgb, var(--teal) 11%, transparent);
}
.mobile-markers {
  display: none;
}
.finance-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 9px;
  color: var(--muted);
  font-size: 12.5px;
  white-space: nowrap;
  transition: background 0.15s;
}
.finance-toggle:hover:not(:disabled) {
  background: var(--hover);
}
.finance-toggle.is-on {
  border-color: var(--teal);
  background: color-mix(in srgb, var(--teal) 9%, transparent);
  color: var(--teal);
}
.finance-toggle:disabled {
  opacity: 0.55;
}
.month-panel > .finance-summary { order: 3; }
.finance-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 18px;
  padding: 8px 18px;
  border-top: 1px solid var(--grid-line);
  font-size: 12.5px;
}
.finance-summary > span {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}
.finance-summary small,
.finance-summary p {
  color: var(--muted);
  font-size: 12px;
}
.finance-summary strong {
  font-weight: min(650, var(--weight-cap));
  font-variant-numeric: tabular-nums;
}
.finance-summary p a,
.finance-summary p button {
  margin-left: 6px;
  color: var(--teal);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.finance-summary .is-income strong,
.day-finance .is-income {
  color: var(--teal);
}
.finance-summary .is-expense strong,
.day-finance .is-expense {
  color: var(--red);
}
.finance-summary-add {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 32px;
  margin-left: auto;
  padding: 3px 10px;
  border: 1px solid var(--line);
  border-radius: 9px;
  font-weight: 600;
}
.finance-summary-add:hover:not(:disabled) {
  background: var(--hover);
}
.finance-summary-add:disabled {
  opacity: 0.5;
}
.day-finance {
  display: flex;
  flex-wrap: wrap;
  gap: 0 7px;
  width: 100%;
  /* Pinned to the bottom edge, so amounts line up across a week whatever sits above them. */
  margin-top: auto;
  overflow: hidden;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  line-height: 1.55;
  white-space: nowrap;
}
.day-finance .is-net {
  color: var(--muted);
}
/* A day with money keeps its first occasion; the sidebar still lists every one. */
.day-button.has-money .cell-event + .cell-event {
  display: none;
}
.has-finance .day-button {
  /* Holding a date opens the quick menu; the system callout would cover it. */
  -webkit-touch-callout: none;
  user-select: none;
}
.day-add {
  display: none;
}
@media (hover: hover) and (pointer: fine) {
  .day-add {
    position: absolute;
    right: 5px;
    bottom: 5px;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border: 1px solid var(--grid-line);
    border-radius: 50%;
    background: var(--paper);
    color: var(--muted);
    opacity: 0;
    transition: opacity 0.12s ease, color 0.12s ease, border-color 0.12s ease;
  }
  .month-grid td:hover .day-add,
  .day-add:focus-visible {
    opacity: 1;
  }
  .day-add:hover {
    border-color: var(--selected-line);
    color: var(--selected-line);
  }
}
@media (hover: hover) and (pointer: fine) and (min-width: 541px) {
  /* Keeps the amounts clear of the add button in the corner; phone-width cells have no room to give. */
  .has-finance .day-finance {
    padding-right: 26px;
  }
}
.finance-panel h3 {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 10px;
}
.finance-sheet-link {
  justify-self: start;
  font-size: 13px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.holiday-dot,
.observance-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--red);
}
.observance-dot {
  background: var(--teal);
}
.calendar-legend {
  flex-wrap: wrap;
  padding: 13px 18px;
  gap: 6px 18px;
  font-size: 12px;
  color: var(--muted);
  border-top: 1px solid var(--grid-line);
}
.calendar-legend > span {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}
.calendar-legend small {
  margin-left: auto;
  font-size: 12px;
}
.calendar-sidebar {
  display: grid;
  gap: 17px;
  min-width: 0;
}
.selected-card {
  position: relative;
  background: var(--paper);
  border: 1px solid var(--line);
  padding: 20px;
  border-radius: 15px;
}
.selected-card-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.selected-eyebrow {
  color: var(--muted);
  font-size: 12px;
}
.selected-date {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 11px 0 15px;
  min-height: 84px;
  padding-right: 96px;
}
.selected-date > strong {
  font-size: 52px;
  font-weight: min(650, var(--weight-cap));
  line-height: 1.2;
}
.selected-date > div {
  font-size: 13px;
  min-width: 0;
}
.selected-date > div > span {
  font-weight: min(700, var(--weight-cap));
}
.selected-date p {
  color: var(--muted);
  margin-top: 2px;
}
.selected-robot {
  --calendar-robot: 104px;
  position: absolute;
  top: 14px;
  right: 6px;
}
.selected-lunar {
  border-top: 1px solid var(--line);
  padding-top: 14px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.9;
}
.selected-lunar-year {
  color: var(--muted);
  font-size: 13px;
  font-weight: 400;
}
.holy-badge {
  color: var(--gold);
  background: color-mix(in srgb, var(--gold) 12%, transparent);
  border-radius: 20px;
  font-size: 12px;
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin-top: 9px;
  padding: 3px 10px;
}
.year-details {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 7px;
  border-top: 1px solid var(--line);
  margin-top: 10px;
  padding-top: 10px;
}
.year-information {
  margin-top: 10px;
}
.year-information summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 12px;
}
.selected-date-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}
.selected-date-actions > a {
  font-size: 13px;
  font-weight: 600;
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, currentColor 35%, transparent);
  text-underline-offset: 4px;
}

.selected-events a:hover {
  color: var(--red);
}
.year-details dt {
  font-size: 11px;
  color: var(--muted);
}
.year-details dd {
  font-size: 13px;
  margin-top: 3px;
}
.day-detail-panel,
.month-event-panel {
  padding: 18px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 13px;
}
.calendar-sidebar h3 {
  font-weight: min(700, var(--weight-cap));
  font-size: 14px;
}
.selected-events {
  display: grid;
  gap: 14px;
  margin-top: 12px;
}
.estimated-note {
  display: block;
  color: var(--muted);
  margin-top: 5px;
  font-size: 12px;
  line-height: 1.8;
}
.event-type {
  display: inline-block;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
}
.selected-events p {
  font-size: 14px;
  line-height: 1.8;
  margin-top: 5px;
}
.empty-copy {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.8;
  margin-top: 8px;
}
.section-heading {
  justify-content: space-between;
  margin-bottom: 12px;
}
.section-heading > span {
  color: var(--muted);
  font-size: 13px;
}
.month-event-list {
  max-height: 290px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.month-event-list li + li {
  border-top: 1px solid var(--line);
}
.month-event-list button {
  display: flex;
  align-items: center;
  text-align: left;
  width: 100%;
  gap: 11px;
  padding: 9px 6px;
  border-radius: 9px;
  transition: background 0.15s;
}
.month-event-list button:hover {
  background: var(--hover);
}
.event-day {
  width: 31px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  border-radius: 7px;
  flex-shrink: 0;
}
.month-event-list button > span:nth-child(2) {
  font-size: 13px;
  line-height: 1.65;
  flex: 1;
}
.month-event-list small {
  display: block;
  font-size: 11px;
  color: var(--muted);
  margin-top: 1px;
}
.month-event-list svg {
  color: var(--muted);
  flex-shrink: 0;
}
.calendar-footer {
  display: flex;
  justify-content: space-between;
  gap: 22px;
  padding: 20px 3px 0;
  font-size: 12px;
  color: var(--muted);
}
.calendar-footer p {
  display: grid;
  gap: 4px;
}
.calendar-footer strong {
  color: var(--ink);
  font-weight: 600;
}
.source-links {
  display: grid;
  gap: 3px;
  text-align: right;
}
.source-links a {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.coverage-notice strong {
  color: var(--gold);
}
.notice {
  background: var(--paper);
  border: 1px solid var(--line);
  padding: 10px 15px;
  border-radius: 10px;
  margin-bottom: 15px;
  font-size: 12px;
}
button:focus-visible,
select:focus-visible,
a:focus-visible,
input:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 3px;
}
summary:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 3px;
}
@media (min-width: 851px) {
  .calendar-content {
    padding-top: 16px;
  }
  .month-toolbar {
    padding: 12px 18px 8px;
  }
  .month-heading h2 {
    font-size: 20px;
  }
  .month-grid th {
    height: 32px;
  }
  .month-grid td {
    height: clamp(64px, calc((100dvh - 360px) / var(--calendar-week-rows)), 120px);
  }
  .day-button {
    height: clamp(64px, calc((100dvh - 360px) / var(--calendar-week-rows)), 120px);
    min-height: 0;
    padding: 4px 7px;
    overflow: hidden;
  }
  .calendar-legend {
    padding: 8px 14px;
  }
  /* Bound long event content to the calendar workspace instead of extending the whole page. */
  .calendar-sidebar {
    max-height: max(480px, calc(100dvh - 190px));
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    gap: 12px;
    padding: 2px;
  }
  .selected-card {
    padding: 14px;
  }
  .selected-date {
    margin: 4px 0 8px;
  }
  .selected-date > strong {
    font-size: 38px;
  }
  .selected-lunar {
    padding-top: 8px;
    line-height: 1.8;
  }
  .day-detail-panel,
  .month-event-panel {
    padding: 13px;
  }
  .month-event-list {
    max-height: 190px;
  }
}
@media (min-width: 1500px) {
  .lunar-month {
    display: inline;
    margin-left: 0.3em;
  }
  .lunar-date {
    font-size: 14px;
  }
  .cell-event {
    font-size: 13px;
  }
  .day-number {
    font-size: 22px;
  }
}
@media (max-width: 1100px) {
  .calendar-workspace {
    grid-template-columns: minmax(0, 1fr) 275px;
    gap: 16px;
  }
  .calendar-content {
    padding: 20px;
  }
  .day-button {
    padding: 7px 6px;
  }
  .calendar-legend small {
    margin-left: 0;
    width: 100%;
  }
}
@media (max-width: 850px) {
  .brand-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .calendar-mode-switch {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .mode-switch-btn {
    flex: 1;
    justify-content: center;
  }
  .today-summary {
    display: none;
  }
  .calendar-workspace {
    grid-template-columns: minmax(0, 1fr);
  }
  .calendar-sidebar {
    display: none;
  }
  .selected-card {
    grid-row: span 2;
  }
  .month-grid td {
    height: 105px;
  }
  /* Opt-in room for the amounts; the plain calendar keeps its usual cell height. */
  .month-grid.has-finance td {
    height: 122px;
  }
  .calendar-header {
    padding: 10px 22px 14px;
  }
  .month-event-list {
    max-height: 220px;
  }
}
@media (max-width: 540px) {
  .calendar-header {
    padding: 8px 15px 12px;
  }
  .brand-row {
    margin-bottom: 8px;
  }
  .back-link span {
    display: none;
  }
  .title-row {
    gap: 12px;
  }
  .calendar-emblem {
    width: 40px;
    height: 46px;
    border-radius: 14px 14px 6px 6px;
    flex-shrink: 0;
  }
  h1 {
    font-size: 21px;
  }
  .eyebrow {
    font-size: 11px;
    letter-spacing: 0.06em;
  }
  .header-description {
    font-size: 12px;
  }
  .today-summary {
    display: none;
  }
  .calendar-content {
    padding: 14px 10px 24px;
  }
  .month-toolbar {
    padding: 16px 12px 11px;
  }
  .month-heading h2 {
    font-size: 18px;
  }
  .month-heading p {
    font-size: 12px;
  }
  .month-controls {
    gap: 4px;
  }
  .month-controls .icon-button {
    width: 44px;
    height: 44px;
  }
  .today-button {
    padding: 3px 9px;
    font-size: 11px;
    margin-right: 0;
    height: 44px;
  }
  .date-selectors {
    order: 3;
    flex-basis: 100%;
    width: 100%;
  }
  .month-grid th {
    font-size: 12px;
    height: 35px;
  }
  .month-grid td {
    height: 76px;
  }
  .day-button {
    padding: 5px 3px;
    min-height: 76px;
  }
  .day-number {
    margin: 0;
    font-size: 18px;
  }
  .day-top {
    flex-wrap: wrap;
    justify-content: center;
    gap: 0;
  }
  .weekday-full {
    display: none;
  }
  .weekday-compact {
    display: inline;
  }
  .lunar-date {
    width: 100%;
    margin: 0;
    font-size: 11.5px;
    letter-spacing: -0.02em;
    text-align: center;
  }
  .day-button .holy-icon {
    position: absolute;
    top: 3px;
    right: 2px;
    width: 11px;
    height: 11px;
  }
  .day-events {
    display: none;
  }
  .mobile-markers {
    display: flex;
    gap: 4px;
    justify-content: center;
    margin-top: 2px;
  }
  .mobile-markers i {
    width: 4px;
    height: 4px;
  }
  .month-grid.has-finance td {
    height: 102px;
  }
  .has-finance .day-button {
    min-height: 102px;
  }
  .day-finance {
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: center;
    gap: 0;
    font-size: 10px;
    letter-spacing: -0.02em;
    line-height: 1.4;
  }
  /* Two lines fit a phone cell; the net balance stays one tap away in the day sheet. */
  .day-finance .is-net {
    display: none;
  }
  .finance-toggle {
    order: 4;
    flex: 1;
    justify-content: center;
    min-height: 44px;
  }
  .finance-summary {
    padding: 8px 12px;
    gap: 4px 14px;
  }
  .finance-summary-add {
    flex-basis: 100%;
    justify-content: center;
    min-height: 44px;
    margin-left: 0;
  }
  .calendar-legend {
    padding: 11px 12px;
    gap: 4px 14px;
  }
  .calendar-sidebar {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .selected-card {
    grid-row: auto;
  }
  .selected-date > strong {
    font-size: 48px;
  }
  .selected-lunar {
    font-size: 13px;
  }
  .month-event-list {
    max-height: 320px;
  }
  .calendar-footer {
    flex-direction: column;
    padding: 17px 5px 0;
    gap: 12px;
  }
  .source-links {
    text-align: left;
  }
}
@media (prefers-reduced-motion: reduce) {
  .day-button {
    transition: none;
  }
}
@media (min-width: 851px) and (max-height: 800px) {
  /* Short windows keep the first occasion; the sidebar lists them all. */
  .cell-event + .cell-event {
    display: none;
  }
}
@media (min-width: 851px) and (max-height: 680px) {
  .day-events {
    display: none;
  }
  .mobile-markers {
    display: flex;
    gap: 4px;
    margin-top: 2px;
  }
}

/* My Roster Feature Styles */
.calendar-mode-switch {
  display: inline-flex;
  align-items: center;
  background: color-mix(in srgb, var(--muted) 16%, var(--paper));
  border: 1px solid var(--line);
  border-radius: 11px;
  padding: 3px;
  gap: 3px;
}
.mode-switch-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 8px;
  border: none;
  font-size: 12px;
  font-weight: min(700, var(--weight-cap));
  color: var(--muted);
  background: transparent;
  cursor: pointer;
  min-height: 44px;
  line-height: 1.8;
  transition: all 0.15s ease;
}
.mode-switch-btn:hover {
  color: var(--ink);
}
.mode-switch-btn.is-active {
  background: var(--paper);
  color: var(--ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}
.roster-toolbar-actions {
  order: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 0 12px 12px;
}
.roster-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: min(700, var(--weight-cap));
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper);
  color: var(--ink);
  cursor: pointer;
  transition: all 0.15s;
  min-height: 44px;
  line-height: 1.8;
}
.roster-action-btn:hover {
  background: color-mix(in srgb, var(--teal) 8%, var(--paper));
  border-color: var(--teal);
  color: var(--teal);
}
.roster-cell-badge {
  container: roster-day / inline-size;
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 3px;
  width: 100%;
}
.roster-note-indicator {
  font-size: 9px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.roster-empty-cell {
  opacity: 0;
  margin-top: auto;
  text-align: right;
  transition: opacity 0.15s;
}
.day-button:hover .roster-empty-cell {
  opacity: 0.6;
}
.roster-add-hint {
  display: inline-block;
  font-size: 14px;
  font-weight: min(700, var(--weight-cap));
  color: var(--teal);
}
.roster-selected-section {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}
.edit-roster-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: min(700, var(--weight-cap));
  color: var(--ink);
  background: var(--hover);
  border: 1px solid var(--line);
  padding: 3px 9px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s;
}
.edit-roster-btn:hover {
  border-color: var(--muted);
}
.roster-selected-details {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12px;
}
.roster-detail-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.roster-detail-row .label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-weight: 600;
}
.roster-detail-row .shift-hours {
  font-size: 12px;
}
.status-pill {
  font-size: 10px;
  font-weight: min(800, var(--weight-cap));
  padding: 3px 10px;
  border-radius: 9999px;
  letter-spacing: 0.05em;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}
.status-pill.status-draft {
  background: #f0f0f0;
  color: #171717;
  border: 1px solid #d4d4d4;
}
.status-pill.status-confirmed {
  background: #dcfce7;
  color: #14532d;
  border: 1px solid #86efac;
}
.status-pill.status-requested {
  background: #fef3c7;
  color: #78350f;
  border: 1px solid #fcd34d;
}
.status-pill.status-cancelled {
  background: #ffe4e6;
  color: #881337;
  border: 1px solid #fda4af;
}
.roster-detail-note {
  font-size: 11px;
  background: var(--hover);
  border: 1px solid var(--line);
  padding: 6px 9px;
  border-radius: 6px;
  margin-top: 4px;
}
.roster-no-entry {
  text-align: center;
  padding: 10px 0;
  color: var(--muted);
  font-size: 11px;
}
.set-shift-quick-btn {
  margin-top: 6px;
  padding: 4px 12px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--hover);
  font-size: 11px;
  font-weight: min(700, var(--weight-cap));
  color: var(--ink);
  cursor: pointer;
}
.roster-reset-btn {
  color: #e11d48;
}
.roster-reset-btn:hover {
  background: #ffe4e6;
  border-color: #f43f5e;
  color: #be123c;
}
.dark .roster-reset-btn {
  color: #fb7185;
}
.dark .roster-reset-btn:hover {
  background: rgba(225, 29, 72, 0.2);
  border-color: #fb7185;
  color: #fca5a5;
}
.roster-cell-holiday {
  width: 100%;
  margin-top: 2px;
  margin-bottom: 2px;
}
.roster-cell-holiday-tag {
  display: block;
  font-size: 11px;
  font-weight: min(650, var(--weight-cap));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 1px 4px;
  border-radius: 4px;
  background: #fee2e2;
  color: #991b1b;
  border: 1px solid #fecaca;
  line-height: 1.3;
}
.dark .roster-cell-holiday-tag {
  background: rgba(185, 28, 28, 0.35);
  color: #fecaca;
  border-color: rgba(248, 113, 113, 0.4);
}
.roster-sidebar-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 10px;
}
.roster-menu-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--paper);
  color: var(--ink);
  font-size: 12px;
  font-weight: min(700, var(--weight-cap));
  cursor: pointer;
  transition: all 0.15s;
}
.roster-menu-btn:hover {
  background: color-mix(in srgb, var(--teal) 6%, var(--paper));
  border-color: var(--teal);
  color: var(--teal);
}
.roster-menu-btn.auto-gen-btn {
  background: color-mix(in srgb, var(--teal) 10%, var(--paper));
  border-color: var(--teal);
  color: var(--teal);
}
@media (min-width: 851px) {
  .roster-secondary-action {
    display: none;
  }
}
@media (max-width: 850px) {
  .roster-toolbar-actions {
    order: 7;
    padding: 12px;
    border-top: 1px solid var(--line);
  }
}
@media (max-width: 540px) {
  .roster-toolbar-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
  }
  .roster-action-btn {
    justify-content: center;
    padding: 6px;
  }
  .roster-action-btn svg,
  .mode-switch-btn svg {
    flex-shrink: 0;
  }
}
.calendar-resources { display: flex; flex-wrap: wrap; gap: 8px 20px; margin-top: 8px; }
.calendar-resource > summary { cursor: pointer; color: var(--muted); font-size: 12px; padding: 8px 0; }
.calendar-resource-panel { padding: 8px 0; }
/* The shared product header replaces the breadcrumb, so the remaining controls use two natural-width groups. */
.has-product-header .brand-row { display: flex; justify-content: space-between; }
.has-product-header .calendar-mode-switch { flex: 0 1 auto; min-width: 0; }
.has-product-header .header-actions { margin-left: auto; flex-shrink: 0; }
@media (min-width: 851px) {
  /* Fit the whole month to the desktop window; optional detail panels keep their own scroll. */
  .khmer-calendar { height: 100dvh; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
  /* Native fullscreen hides the outer header and still needs the entire viewport. */
  .khmer-calendar.has-product-header:not(:fullscreen) { height: calc(100dvh - var(--product-header-height, 4rem)); }
  .calendar-header { flex: none; padding: 5px 16px; }
  .brand-row { margin: 0; }
  .title-row { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .calendar-content { flex: 1; min-height: 0; width: 100%; padding: 10px 16px; display: flex; flex-direction: column; gap: 6px; }
  .calendar-workspace { flex: 1; min-height: 0; align-items: stretch; gap: 12px; grid-template-columns: minmax(0, 1fr) 300px; }
  .month-panel { min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto minmax(0, 1fr) auto; position: relative; }
  .month-panel > .month-toolbar { grid-row: 1; padding: 12px 16px 10px; }
  .month-panel > .roster-toolbar-actions { grid-row: 2; padding: 0 16px 8px; }
  .month-panel > .roster-summary-container { display: block; grid-row: 3; }
  .month-panel > .finance-summary { grid-row: 3; padding: 6px 16px; }
  .month-panel > .month-grid { grid-row: 4; }
  .month-panel > .calendar-legend { grid-row: 5; padding: 6px 16px; }
  .month-heading h2 { font-size: 22px; line-height: 1.45; }
  .month-heading .assignment-coverage { font-size: 12px; }
  .roster-action-btn { min-height: 36px; padding: 4px 8px; }
  .date-selectors { width: 260px; }
  .date-selectors :deep(.modern-select-trigger) { min-height: 36px; padding: 5px 10px; }
  .date-selectors :deep(.modern-select) { min-height: 36px; }
  .month-grid { display: grid; grid-template-rows: 34px minmax(0, 1fr); min-height: 0; height: 100%; }
  .month-grid thead tr { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); height: 34px; }
  .month-grid th { display: flex; align-items: center; justify-content: center; height: 34px; }
  .month-grid tbody { display: grid; grid-template-rows: repeat(var(--calendar-week-rows), minmax(0, 1fr)); min-height: 0; }
  .month-grid tbody tr { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); min-height: 0; }
  .month-grid td { min-width: 0; min-height: 0; height: auto; position: relative; }
  /* Fills the cell up to its grid lines; the padding keeps the content where it was. */
  .day-button { position: absolute; inset: 0; width: auto; min-height: 0; height: auto; padding: 7px 11px; }
  .roster-cell-badge { gap: 2px; margin-top: 2px; }
  .roster-cell-holiday { margin: 1px 0; }
  .calendar-sidebar { max-height: none; overflow-y: auto; min-height: 0; align-content: start; gap: 10px; padding-right: 2px; }
  .is-roster .selected-lunar, .is-roster .year-information, .is-roster .selected-robot { display: none; }
  .selected-card { padding: 14px 16px; }
  .selected-date > strong { font-size: 44px; }
  .is-roster .selected-date { min-height: 0; padding-right: 0; }
  .roster-selected-section { margin-top: 8px; padding-top: 8px; }
  .day-detail-panel, .month-event-panel { padding: 14px 16px; }
  .month-event-list { max-height: none; }
  .calendar-resources { flex: none; margin: 0; }
  .calendar-resource > summary { font-size: 12px; padding: 2px 0; }
  .calendar-resource-panel { position: fixed; z-index: 30; left: 16px; right: 16px; bottom: 34px; max-width: 1100px; max-height: calc(100dvh - 100px); overflow: auto; margin: auto; padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--paper); box-shadow: 0 12px 40px #0003; }
  .calendar-resource-panel .calendar-footer { padding: 0; }
}
@media (min-width: 851px) and (max-width: 1150px) {
  .calendar-workspace { grid-template-columns: minmax(0, 1fr) 264px; }
  .date-selectors { width: 230px; }
}

.calendar-account, .calendar-login { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; font-size: 12px; }
.calendar-session-status { font-size: 11px; color: var(--muted); }
.roster-storage-status { font-weight: 400; color: var(--muted); }
.roster-storage-status a { text-decoration: underline; text-underline-offset: 2px; }
.calendar-account img, .account-initial { width: 30px; height: 30px; border-radius: 50%; object-fit: cover; }
.account-initial { display: grid; place-items: center; background: color-mix(in srgb, var(--teal) 15%, var(--paper)); color: var(--teal); font-weight: min(700, var(--weight-cap)); }
.account-name { max-width: 85px; overflow: hidden; text-overflow: ellipsis; }
.calendar-login { min-height: 36px; padding: 4px 8px; border: 1px solid var(--line); border-radius: 8px; }
.header-actions { gap: 5px; }
.roster-status-toast { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); z-index: 50; max-width: calc(100vw - 24px); padding: 8px 14px; border: 1px solid var(--teal); border-radius: 10px; background: var(--paper); color: var(--teal); font-size: 12px; box-shadow: 0 4px 16px #0002; }
@media (max-width: 1100px) { .account-name { display: none; } }
@media (max-width: 540px) {
  .header-actions { gap: 4px; }
  .header-actions .icon-button { width: 34px; height: 40px; }
  .language-button { min-height: 40px; width: 34px; padding: 3px; }
  .calendar-login { font-size: 11px; padding: 4px 6px; gap: 4px; }
}

/* The month slides in from the side it lies on, and the chosen day settles into the sidebar. */
.month-enter-next { --from: 22px; }
.month-enter-previous { --from: -22px; }
.month-enter-next, .month-enter-previous { animation: month-enter 280ms var(--ease-out); }
.selected-day { animation: day-enter 240ms var(--ease-out); }
@keyframes month-enter { from { opacity: 0; transform: translateX(var(--from)); } }
@keyframes day-enter { from { opacity: 0; transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) {
  .month-enter-next, .month-enter-previous, .selected-day { animation: none; }
}
</style>
