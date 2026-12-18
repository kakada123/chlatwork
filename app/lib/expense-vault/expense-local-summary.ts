import type { ExpenseDashboardSummary } from "../../composables/useExpenseDashboard.ts";
import {
  expenseCategories,
  moneyCentsToNumber,
  moneyNumberToCents,
} from "../expense-tracker.ts";
import type { EntryPayload } from "./expense-vault.codec.ts";
import type { ExpenseRange } from "./expense-store.ts";

/**
 * The on-device replacement for the server's SQL summary. It must match ExpensesService.getSummary
 * exactly, so turning encryption on never changes a number on the dashboard.
 */
export function summarizeEntries(
  entries: Iterable<EntryPayload>,
  range: ExpenseRange,
): ExpenseDashboardSummary {
  let spent = 0n;
  let income = 0n;
  let itemsCount = 0;
  const categories = new Map<string, { total: bigint; key?: string }>();
  const days = new Map<string, { spent: bigint; income: bigint }>();
  for (const entry of entries) {
    if (entry.date < range.from || entry.date > range.to) continue;
    const amount = moneyNumberToCents(entry.amount);
    if (amount <= 0n) continue;
    itemsCount += 1;
    const day = days.get(entry.date) ?? { spent: 0n, income: 0n };
    days.set(entry.date, day);
    if (entry.type === "income") {
      income += amount;
      day.income += amount;
      continue;
    }
    spent += amount;
    day.spent += amount;
    const custom = entry.category === "__custom__";
    const name = custom ? entry.customCategory || "Other" : entry.category;
    const key =
      !custom && expenseCategories.some((preset) => preset === entry.category)
        ? entry.category
        : undefined;
    const bucket = categories.get(name);
    // Mixed custom/preset buckets keep their authored label even when the text matches a preset.
    categories.set(name, {
      total: (bucket?.total ?? 0n) + amount,
      key: !bucket || bucket.key === key ? key : undefined,
    });
  }
  return {
    itemsCount,
    totalSpent: moneyCentsToNumber(spent),
    totalIncome: moneyCentsToNumber(income),
    dailyTrend: [...days]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, day]) => ({
        date,
        spent: moneyCentsToNumber(day.spent),
        income: moneyCentsToNumber(day.income),
      })),
    categoryBreakdown: [...categories]
      .map(([category, { total, key }]) => ({
        category,
        ...(key ? { categoryKey: key } : {}),
        total: moneyCentsToNumber(total),
        // One decimal place, rounded half up in integers to avoid floating-point drift.
        percent: spent ? Number((total * 2_000n + spent) / (spent * 2n)) / 10 : 0,
      }))
      .sort((left, right) => right.total - left.total),
  };
}
