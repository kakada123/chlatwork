import type { ExpenseTrendPoint } from "./expense-dashboard-view.ts";
import type { ExpenseCurrency, ExpenseRow } from "./expense-tracker.ts";
import {
  formatMoneyAmountDisplay,
  moneyCentsToNumber,
  moneyNumberToCents,
} from "./money.ts";

export type CalendarFinanceDay = { income: number; spent: number; net: number };
export type CalendarFinanceTotals = CalendarFinanceDay;

const PREFERENCE_PREFIX = "chlatwork-calendar-finance";

/** One key per account, so a shared browser never reveals another person's choice or amounts. */
export const calendarFinancePreferenceKey = (userId: string) =>
  `${PREFERENCE_PREFIX}:${userId}`;

type PreferenceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Financial amounts stay hidden unless this account explicitly asked to see them. */
export function readCalendarFinancePreference(
  storage: PreferenceStorage | null | undefined,
  userId: string,
) {
  try {
    return storage?.getItem(calendarFinancePreferenceKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function writeCalendarFinancePreference(
  storage: PreferenceStorage | null | undefined,
  userId: string,
  enabled: boolean,
) {
  try {
    if (enabled) storage?.setItem(calendarFinancePreferenceKey(userId), "1");
    else storage?.removeItem(calendarFinancePreferenceKey(userId));
  } catch {
    // Private browsing may refuse storage; the toggle still works for this visit.
  }
}

export function calendarMonthRange(year: number, month: number) {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${prefix}-01`, to: `${prefix}-${String(lastDay).padStart(2, "0")}` };
}

function totalsFromCents(income: bigint, spent: bigint): CalendarFinanceDay {
  return {
    income: moneyCentsToNumber(income),
    spent: moneyCentsToNumber(spent),
    net: moneyCentsToNumber(income - spent),
  };
}

/** Indexes the summary's per-day totals by date. Days without money are simply absent. */
export function buildCalendarFinanceDays(trend: ExpenseTrendPoint[] | undefined) {
  const cents = new Map<string, { income: bigint; spent: bigint }>();
  for (const point of trend ?? []) {
    const day = cents.get(point.date) ?? { income: 0n, spent: 0n };
    day.income += moneyNumberToCents(point.income);
    day.spent += moneyNumberToCents(point.spent);
    cents.set(point.date, day);
  }
  const days = new Map<string, CalendarFinanceDay>();
  for (const [date, day] of cents) {
    if (day.income > 0n || day.spent > 0n)
      days.set(date, totalsFromCents(day.income, day.spent));
  }
  return days;
}

/** Totals for a loaded list of entries, added in integer cents like the tracker's own totals. */
export function summarizeCalendarEntries(rows: ExpenseRow[]): CalendarFinanceTotals {
  let income = 0n;
  let spent = 0n;
  for (const row of rows) {
    const amount = moneyNumberToCents(row.amount);
    if (amount <= 0n) continue;
    if (row.type === "income") income += amount;
    else spent += amount;
  }
  return totalsFromCents(income, spent);
}

/** A leading sign tells income from expense even where colour is not visible. */
export function formatCalendarAmount(
  value: number,
  currency: ExpenseCurrency,
  sign: "income" | "expense" | "net",
  compact = true,
) {
  const display = formatMoneyAmountDisplay(Math.abs(value), currency);
  const text = compact ? display.value : display.full;
  // A signed zero would read as money moving when nothing did.
  if (value === 0) return text;
  if (sign === "income") return `+${text}`;
  if (sign === "expense") return `-${text}`;
  return value < 0 ? `-${text}` : text;
}

/** Keeps a floating menu fully inside the viewport, flipping it to the other side of the pointer. */
export function placeFloatingMenu(
  point: { x: number; y: number },
  menu: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
) {
  const fit = (start: number, size: number, limit: number) => {
    const flipped = start + size + margin > limit ? start - size : start;
    return Math.max(margin, Math.min(flipped, limit - size - margin));
  };
  return {
    left: fit(point.x, menu.width, viewport.width),
    top: fit(point.y, menu.height, viewport.height),
  };
}
