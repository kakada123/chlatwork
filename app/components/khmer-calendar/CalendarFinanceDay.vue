<script setup lang="ts">
import { computed, ref, toRef, watch, type Component } from "vue";
import {
  Award,
  Banknote,
  Beer,
  Bus,
  Clapperboard,
  CircleEllipsis,
  Clock,
  Coffee,
  Copy,
  EllipsisVertical,
  ExternalLink,
  Eye,
  Fuel,
  Gift,
  HandCoins,
  Heart,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  LockKeyhole,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Repeat,
  ShoppingBag,
  Smartphone,
  Smile,
  Sparkles,
  Trash2,
  Utensils,
  Wallet,
  Wifi,
} from "lucide-vue-next";
import CalendarFinanceMenu, {
  type CalendarFinanceMenuItem,
} from "~/components/khmer-calendar/CalendarFinanceMenu.vue";
import { useAppI18n } from "~/composables/useAppI18n";
import type { CalendarFinanceStatus } from "~/composables/useCalendarFinance";
import { useProductCopy } from "~/composables/useProductCopy";
import {
  formatCalendarAmount,
  type CalendarFinanceTotals,
} from "~/lib/calendar-finance";
import {
  getPresetCategoriesForExpenseRow,
  resolveExpenseCategory,
  type ExpenseCurrency,
  type ExpenseRow,
} from "~/lib/expense-tracker";

const props = defineProps<{
  khmer: boolean;
  dateLabel: string;
  status: CalendarFinanceStatus;
  currency: ExpenseCurrency;
  entries: ExpenseRow[];
  totals: CalendarFinanceTotals;
  loading: boolean;
  busy: boolean;
  /** Already translated by the page. */
  error: string;
  actionError: string;
  trackerHref: string;
  /** Where a vault owner's amounts can be shown: the Expense Tracker's protected calendar. */
  privateHref: string;
  menuTarget?: HTMLElement | null;
}>();
const emit = defineEmits<{
  add: [type: "expense" | "income"];
  edit: [row: ExpenseRow];
  duplicate: [row: ExpenseRow];
  delete: [row: ExpenseRow];
  retry: [];
  retryDay: [];
}>();

const locale = toRef(props, "khmer");
const { t } = useAppI18n(locale);
const { productCategoryText } = useProductCopy(locale);

const EXPENSE_ICONS: Record<string, Component> = {
  Food: Utensils,
  Coffee,
  Beer,
  Transport: Bus,
  Gasoline: Fuel,
  Rent: House,
  Bills: ReceiptText,
  Internet: Wifi,
  "Phone Topup": Smartphone,
  Subscription: Repeat,
  Shopping: ShoppingBag,
  Health: HeartPulse,
  Entertainment: Clapperboard,
  "Go on a date": Heart,
  Loan: Landmark,
  Braces: Smile,
  Other: CircleEllipsis,
};
const INCOME_ICONS: Record<string, Component> = {
  Salary: Banknote,
  Bonus: Sparkles,
  Freelance: Laptop,
  Seniority: Award,
  OT: Clock,
  Gift,
  Allowance: HandCoins,
  Other: CircleEllipsis,
};

const isIncome = (row: ExpenseRow) => row.type === "income";
function categoryIcon(row: ExpenseRow) {
  return isIncome(row)
    ? (INCOME_ICONS[row.category] ?? Wallet)
    : (EXPENSE_ICONS[row.category] ?? ReceiptText);
}
function categoryLabel(row: ExpenseRow) {
  const key = getPresetCategoriesForExpenseRow(row).includes(row.category)
    ? row.category
    : undefined;
  return productCategoryText(resolveExpenseCategory(row), key);
}
function amountText(row: ExpenseRow, compact = true) {
  const value = Number(row.amount);
  if (!row.amount || !Number.isFinite(value)) return "—";
  return formatCalendarAmount(
    value,
    props.currency,
    isIncome(row) ? "income" : "expense",
    compact,
  );
}
/** Entries are filed by day; the clock time is when the entry was last saved. */
function savedTime(row: ExpenseRow, withDate = false) {
  const saved = row.updatedAt ? new Date(row.updatedAt) : null;
  if (!saved || !Number.isFinite(saved.getTime())) return "";
  return new Intl.DateTimeFormat(props.khmer ? "km" : "en", {
    ...(withDate ? { dateStyle: "medium" } : {}),
    timeStyle: "short",
  }).format(saved);
}

// Newest first, matching the order of the tracker's own history.
const rows = computed(() => [...props.entries].reverse());
const summary = computed(() =>
  [
    { key: "income", label: t("tools.khmerCalendar.finance.income"), value: props.totals.income },
    { key: "expense", label: t("tools.khmerCalendar.finance.expense"), value: props.totals.spent },
    { key: "net", label: t("tools.khmerCalendar.finance.net"), value: props.totals.net },
  ] as const,
);

const menuRow = ref<ExpenseRow | null>(null);
const menuAnchor = ref({ x: 0, y: 0 });
const detailId = ref("");
const deleteId = ref("");
const summaryElement = ref<HTMLElement | null>(null);
const listHeading = ref<HTMLElement | null>(null);

const menuItems = computed<CalendarFinanceMenuItem[]>(() => [
  { id: "details", label: t("tools.khmerCalendar.finance.viewDetails"), icon: Eye },
  { id: "edit", label: t("tools.khmerCalendar.finance.editTransaction"), icon: Pencil },
  { id: "duplicate", label: t("tools.khmerCalendar.finance.duplicateTransaction"), icon: Copy },
  { id: "delete", label: t("tools.khmerCalendar.finance.deleteTransaction"), icon: Trash2, tone: "danger", divided: true },
]);

function openMenu(event: MouseEvent, row: ExpenseRow) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  menuAnchor.value = { x: box.right, y: box.bottom + 4 };
  menuRow.value = row;
}
function runMenu(action: string) {
  // The list may have been re-read while the menu was open; act on the current version.
  const row = props.entries.find((item) => item.id === menuRow.value?.id);
  menuRow.value = null;
  if (!row?.id) return;
  if (action === "details") detailId.value = detailId.value === row.id ? "" : row.id;
  else if (action === "edit") emit("edit", row);
  else if (action === "duplicate") emit("duplicate", row);
  else if (action === "delete") deleteId.value = row.id;
}
function confirmDelete(row: ExpenseRow) {
  if (props.busy) return;
  emit("delete", row);
}

// Another day's rows must not inherit an open menu, confirmation or detail view, while a
// background refresh of the same day must not close what the user is in the middle of.
watch(
  () => props.entries,
  (entries) => {
    const listed = (id: string | undefined) => entries.some((row) => row.id === id);
    if (!listed(menuRow.value?.id)) menuRow.value = null;
    if (!listed(deleteId.value)) deleteId.value = "";
    if (!listed(detailId.value)) detailId.value = "";
  },
);

defineExpose({
  focusSummary: () => summaryElement.value?.focus(),
  focusTransactions: () => listHeading.value?.focus(),
});
</script>

<template>
  <div class="finance-day" :aria-busy="loading">
    <div v-if="status === 'encrypted'" class="finance-notice">
      <LockKeyhole :size="16" aria-hidden="true" />
      <p>{{ t("tools.khmerCalendar.finance.encrypted") }}</p>
      <a :href="privateHref" class="finance-link">
        {{ t("tools.khmerCalendar.finance.openPrivateCalendar") }}
        <ExternalLink :size="13" aria-hidden="true" />
      </a>
    </div>
    <div v-else-if="status === 'error'" class="finance-notice" role="alert">
      <p>{{ t("tools.khmerCalendar.finance.loadFailed") }}</p>
      <button type="button" class="finance-link" @click="emit('retry')">
        <RefreshCw :size="13" aria-hidden="true" />{{ t("tools.khmerCalendar.finance.retry") }}
      </button>
    </div>
    <p v-else-if="status !== 'ready'" class="finance-muted" role="status">
      {{ t("tools.khmerCalendar.finance.loading") }}
    </p>
    <template v-else>
      <dl
        ref="summaryElement"
        class="finance-totals"
        tabindex="-1"
        :aria-label="`${t('tools.khmerCalendar.finance.dailySummary')} · ${dateLabel}`"
      >
        <div v-for="item in summary" :key="item.key" :class="`is-${item.key}`">
          <dt>{{ item.label }}</dt>
          <dd :title="formatCalendarAmount(item.value, currency, item.key, false)">
            {{ formatCalendarAmount(item.value, currency, item.key) }}
          </dd>
        </div>
      </dl>

      <div class="finance-actions">
        <button type="button" class="finance-add is-expense" :disabled="busy" aria-haspopup="dialog" @click="emit('add', 'expense')">
          <Plus :size="14" aria-hidden="true" />{{ t("tools.khmerCalendar.finance.addExpense") }}
        </button>
        <button type="button" class="finance-add is-income" :disabled="busy" aria-haspopup="dialog" @click="emit('add', 'income')">
          <Plus :size="14" aria-hidden="true" />{{ t("tools.khmerCalendar.finance.addIncome") }}
        </button>
      </div>

      <p v-if="actionError" class="finance-error" role="alert">{{ actionError }}</p>

      <h4 ref="listHeading" class="finance-list-heading" tabindex="-1">
        {{ t("tools.khmerCalendar.finance.transactions") }}
        <span v-if="!loading && !error">{{ rows.length }}</span>
      </h4>
      <p v-if="loading" class="finance-muted" role="status">
        {{ t("tools.khmerCalendar.finance.loading") }}
      </p>
      <div v-else-if="error" class="finance-notice" role="alert">
        <p>{{ error }}</p>
        <button type="button" class="finance-link" @click="emit('retryDay')">
          <RefreshCw :size="13" aria-hidden="true" />{{ t("tools.khmerCalendar.finance.retry") }}
        </button>
      </div>
      <p v-else-if="!rows.length" class="finance-muted">
        {{ t("tools.khmerCalendar.finance.noTransactions") }}
      </p>
      <ul v-else class="finance-list">
        <li v-for="row in rows" :key="row.id">
          <div class="finance-row">
            <span class="finance-icon" :class="isIncome(row) ? 'is-income' : 'is-expense'" aria-hidden="true">
              <component :is="categoryIcon(row)" :size="16" />
            </span>
            <div class="finance-row-text">
              <p class="finance-category">{{ categoryLabel(row) }}</p>
              <p v-if="row.note" class="finance-note">{{ row.note }}</p>
              <p v-if="savedTime(row)" class="finance-time">
                <time :datetime="row.updatedAt" :title="`${t('tools.khmerCalendar.finance.savedAt')} ${savedTime(row, true)}`">{{ savedTime(row) }}</time>
              </p>
            </div>
            <p class="finance-amount" :class="isIncome(row) ? 'is-income' : 'is-expense'" :title="amountText(row, false)">
              {{ amountText(row) }}<small>{{ currency }}</small>
            </p>
            <button
              type="button"
              class="finance-more"
              aria-haspopup="menu"
              :aria-expanded="menuRow?.id === row.id"
              :aria-label="t('tools.khmerCalendar.finance.transactionActions', { category: categoryLabel(row) })"
              :disabled="busy"
              @click="openMenu($event, row)"
            >
              <EllipsisVertical :size="16" aria-hidden="true" />
            </button>
          </div>
          <dl v-if="detailId === row.id" class="finance-details">
            <div><dt>{{ t("tools.khmerCalendar.finance.type") }}</dt><dd>{{ isIncome(row) ? t("tools.khmerCalendar.finance.income") : t("tools.khmerCalendar.finance.expense") }}</dd></div>
            <div><dt>{{ t("tools.khmerCalendar.finance.category") }}</dt><dd>{{ categoryLabel(row) }}</dd></div>
            <div><dt>{{ t("tools.khmerCalendar.finance.amount") }}</dt><dd>{{ amountText(row, false) }} {{ currency }}</dd></div>
            <div><dt>{{ t("tools.khmerCalendar.finance.date") }}</dt><dd><time :datetime="row.date">{{ dateLabel }}</time></dd></div>
            <div v-if="savedTime(row)"><dt>{{ t("tools.khmerCalendar.finance.savedAt") }}</dt><dd>{{ savedTime(row, true) }}</dd></div>
            <div v-if="row.note"><dt>{{ t("tools.khmerCalendar.finance.description") }}</dt><dd class="finance-detail-note">{{ row.note }}</dd></div>
          </dl>
          <div v-if="deleteId === row.id" class="finance-confirm" role="alertdialog" :aria-label="t('tools.khmerCalendar.finance.deleteTransaction')">
            <p>{{ t("tools.khmerCalendar.finance.confirmDelete") }}</p>
            <div>
              <button type="button" :disabled="busy" @click="deleteId = ''">{{ t("tools.khmerCalendar.finance.cancel") }}</button>
              <button type="button" class="is-danger" :disabled="busy" @click="confirmDelete(row)">
                {{ busy ? t("tools.khmerCalendar.finance.deleting") : t("tools.khmerCalendar.finance.delete") }}
              </button>
            </div>
          </div>
        </li>
      </ul>
      <a :href="trackerHref" class="finance-link finance-tracker-link">
        {{ t("tools.khmerCalendar.finance.openTracker") }}
        <ExternalLink :size="13" aria-hidden="true" />
      </a>
    </template>

    <CalendarFinanceMenu
      v-if="menuRow"
      :items="menuItems"
      :anchor="menuAnchor"
      :label="t('tools.khmerCalendar.finance.transactionActions', { category: categoryLabel(menuRow) })"
      :teleport-to="menuTarget"
      @select="runMenu"
      @close="menuRow = null"
    />
  </div>
</template>

<style scoped>
.finance-day {
  --finance-income: var(--teal, #0f7257);
  --finance-expense: var(--red, #c9274a);
  --finance-line: var(--grid-line, #dde1e6);
  --finance-muted: var(--muted, #565960);
  --finance-hover: var(--cell-hover, #f3f4f6);
  display: grid;
  gap: 10px;
  min-width: 0;
  font-size: 13px;
}
.finance-muted,
.finance-notice {
  color: var(--finance-muted);
  font-size: 12.5px;
}
.finance-notice {
  display: grid;
  gap: 6px;
  justify-items: start;
}
.finance-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 32px;
  color: var(--finance-income);
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.finance-tracker-link {
  justify-self: start;
}
.finance-error {
  color: var(--finance-expense);
  font-size: 12.5px;
}
.finance-totals {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border: 1px solid var(--finance-line);
  border-radius: 10px;
  outline-offset: 2px;
}
.finance-totals > div {
  min-width: 0;
  padding: 7px 9px;
}
.finance-totals > div + div {
  border-left: 1px solid var(--finance-line);
}
.finance-totals dt {
  color: var(--finance-muted);
  font-size: 11.5px;
}
.finance-totals dd {
  overflow: hidden;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.is-income dd,
.finance-amount.is-income,
.finance-icon.is-income {
  color: var(--finance-income);
}
.is-expense dd,
.finance-amount.is-expense,
.finance-icon.is-expense {
  color: var(--finance-expense);
}
.finance-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.finance-add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 38px;
  padding: 4px 8px;
  border: 1px solid currentColor;
  border-radius: 10px;
  font-size: 12.5px;
  font-weight: 600;
}
.finance-add.is-expense {
  color: var(--finance-expense);
}
.finance-add.is-income {
  color: var(--finance-income);
}
.finance-add:hover {
  background: color-mix(in srgb, currentColor 9%, transparent);
}
.finance-add:disabled,
.finance-more:disabled {
  opacity: 0.5;
}
.finance-list-heading {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 600;
  outline-offset: 2px;
}
.finance-list-heading span {
  color: var(--finance-muted);
  font-weight: 400;
}
.finance-list > li + li {
  border-top: 1px solid var(--finance-line);
}
.finance-row {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 8px 0;
}
.finance-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: color-mix(in srgb, currentColor 11%, transparent);
}
.finance-row-text {
  flex: 1;
  min-width: 0;
  line-height: 1.5;
}
.finance-category {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.finance-note,
.finance-time {
  color: var(--finance-muted);
  font-size: 12px;
}
.finance-note {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.finance-amount {
  flex-shrink: 0;
  max-width: 45%;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.finance-amount small {
  margin-left: 3px;
  color: var(--finance-muted);
  font-size: 10.5px;
  font-weight: 500;
}
.finance-more {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-right: -6px;
  border-radius: 8px;
  color: var(--finance-muted);
}
.finance-more:hover,
.finance-more[aria-expanded="true"] {
  background: var(--finance-hover);
}
.finance-details {
  display: grid;
  gap: 3px;
  margin: 0 0 9px 39px;
  font-size: 12px;
}
.finance-details > div {
  display: grid;
  grid-template-columns: 84px minmax(0, 1fr);
  gap: 8px;
}
.finance-details dt {
  color: var(--finance-muted);
}
.finance-detail-note {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.finance-confirm {
  display: grid;
  gap: 7px;
  margin-bottom: 9px;
  padding: 9px 10px;
  border: 1px solid color-mix(in srgb, var(--finance-expense) 45%, transparent);
  border-radius: 10px;
  font-size: 12.5px;
}
.finance-confirm > div {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.finance-confirm button {
  min-height: 34px;
  padding: 3px 12px;
  border: 1px solid var(--finance-line);
  border-radius: 8px;
  font-weight: 600;
}
.finance-confirm button.is-danger {
  border-color: var(--finance-expense);
  background: var(--finance-expense);
  color: var(--on-today, #fff);
}
.finance-confirm button:disabled {
  opacity: 0.6;
}
@media (pointer: coarse) {
  .finance-more {
    width: 44px;
    height: 44px;
  }
  .finance-add,
  .finance-confirm button {
    min-height: 44px;
  }
}
</style>
