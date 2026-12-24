<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { useProductCopy } from "~/composables/useProductCopy";
import { CalendarDays, Eye, EyeOff, ReceiptText, Trash2 } from "lucide-vue-next";
import type { ExpenseDateRange } from "~/lib/expense-dashboard-view";
import type { ExpenseCurrency, ExpenseRow } from "~/lib/expense-tracker";
import {
  getPresetCategoriesForExpenseRow,
  moneyCentsToNumber,
  moneyNumberToCents,
  resolveExpenseCategory,
} from "~/lib/expense-tracker";

const { t } = useAppI18n();

const { productCategoryText } = useProductCopy();

const props = withDefaults(
  defineProps<{
    currency: ExpenseCurrency;
    rows: ExpenseRow[];
    searchedRange: ExpenseDateRange | null;
    loading: boolean;
    busy: boolean;
    error: string;
    incomeVisible?: boolean;
    canDelete?: boolean;
  }>(),
  { incomeVisible: false, canDelete: false },
);
const date = defineModel<string>("date", { required: true });
const emit = defineEmits<{
  search: [];
  searchPeriod: [preset: "week" | "month"];
  edit: [row: ExpenseRow];
  delete: [row: ExpenseRow];
  toggleIncome: [];
}>();
const entries = computed(() => {
  const range = props.searchedRange;
  if (!range) return [];
  return props.rows
    .filter((row) => row.date >= range.from && row.date <= range.to)
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
});
const entriesByDay = computed(() => {
  const groups = new Map<string, ExpenseRow[]>();
  for (const row of entries.value) {
    const rows = groups.get(row.date);
    if (rows) rows.push(row);
    else groups.set(row.date, [row]);
  }
  return groups;
});
const rangeLabel = computed(() => {
  const range = props.searchedRange;
  if (!range) return "";
  return range.from === range.to ? range.from : `${range.from} – ${range.to}`;
});

function categoryLabel(row: ExpenseRow) {
  const key = getPresetCategoriesForExpenseRow(row).includes(row.category) ? row.category : undefined;
  return productCategoryText(resolveExpenseCategory(row), key);
}

function amountValue(row: ExpenseRow) {
  return row.amount && Number.isFinite(Number(row.amount))
    ? Number(row.amount)
    : null;
}

const hasExpenses = computed(() =>
  entries.value.some((row) => row.type !== "income"),
);
const hasIncome = computed(() =>
  entries.value.some((row) => row.type === "income"),
);

const totalSpent = computed(() => {
  const cents = entries.value
    .filter((row) => row.type !== "income")
    .reduce((sum, row) => sum + moneyNumberToCents(row.amount), 0n);
  return moneyCentsToNumber(cents);
});

const totalIncome = computed(() => {
  const cents = entries.value
    .filter((row) => row.type === "income")
    .reduce((sum, row) => sum + moneyNumberToCents(row.amount), 0n);
  return moneyCentsToNumber(cents);
});
</script>

<template>
  <section
    id="expense-entries"
    class="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 dark:bg-[#101214] dark:ring-white/[0.08] sm:p-5"
    aria-labelledby="expense-entries-heading"
    :aria-busy="loading"
  >
    <div class="flex items-center justify-between gap-2">
      <h2
        id="expense-entries-heading"
        class="flex items-center gap-2 text-base font-semibold text-slate-950 dark:text-white"
      >
        <CalendarDays
          class="h-5 w-5 text-sky-600 dark:text-cyan-200"
          aria-hidden="true"
        />
        {{ t("products.expenses.saved_entries") }}
      </h2>
      <button
        v-if="hasIncome"
        type="button"
        :aria-label="
          incomeVisible ? t(&quot;products.common.hide_income_amounts&quot;) : t(&quot;products.common.show_income_amounts&quot;)
        "
        :aria-pressed="incomeVisible"
        class="grid size-9 shrink-0 place-items-center rounded-lg text-sky-700 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-cyan-200 dark:hover:bg-white/5 dark:focus-visible:outline-cyan-200"
        @click="emit('toggleIncome')"
      >
        <component
          :is="incomeVisible ? EyeOff : Eye"
          class="size-4"
          aria-hidden="true"
        />
      </button>
    </div>
    <p class="mt-1 text-xs text-slate-500 dark:text-white/55">
      {{ t("products.expenses.find_entries_by_period") }}
    </p>
    <form class="mt-4" @submit.prevent="emit('search')">
      <fieldset
        :disabled="busy || loading"
        class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2"
      >
        <ModernDateInput
          v-model="date"
          :aria-label="t(&quot;products.common.search_entries_for_a_specific_day&quot;)"
        />
        <button
          type="submit"
          class="h-11 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white disabled:opacity-50 dark:bg-cyan-200 dark:text-slate-950"
        >
          {{ loading ? t("products.expenses.searching") : t("products.expenses.search_entries") }}
        </button>
      </fieldset>
    </form>
    <div class="mt-2 flex flex-wrap gap-2">
      <button
        type="button"
        :disabled="busy || loading"
        class="min-h-10 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50 dark:bg-white/[0.07] dark:text-white/80 dark:hover:bg-white/10"
        @click="emit('searchPeriod', 'week')"
      >
        {{ t("tools.expenseTracker.last7Days") }}
      </button>
      <button
        type="button"
        :disabled="busy || loading"
        class="min-h-10 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50 dark:bg-white/[0.07] dark:text-white/80 dark:hover:bg-white/10"
        @click="emit('searchPeriod', 'month')"
      >
        {{ t("tools.expenseTracker.thisMonth") }}
      </button>
    </div>
    <p
      v-if="error"
      role="alert"
      class="mt-3 text-sm text-red-600 dark:text-red-300"
    >
      {{ error }}
    </p>
    <p
      v-if="loading"
      role="status"
      class="mt-4 text-sm text-slate-500 dark:text-white/55"
    >
      {{ t("products.expenses.loading_entries") }}
    </p>
    <div v-else-if="searchedRange" class="mt-4">
      <p role="status" class="mb-2 text-xs text-slate-400 dark:text-white/40">
        {{ rangeLabel }} · {{ entries.length }}
        {{ entries.length === 1 ? t("products.expenses.entry") : t("products.expenses.entries") }}
      </p>
      <p
        v-if="entries.length === 0"
        class="py-5 text-sm text-slate-500 dark:text-white/55"
      >
        {{ t("products.expenses.no_entries_for_this_period") }}
      </p>
      <ul v-else class="divide-y divide-slate-100 dark:divide-white/[0.06]">
        <template v-for="[day, dayEntries] in entriesByDay" :key="day">
          <li v-if="searchedRange.from !== searchedRange.to" class="pb-2 pt-3">
            <h3 class="text-xs font-semibold text-slate-600 dark:text-white/70">
              <time :datetime="day">{{ day }}</time>
            </h3>
          </li>
          <li
            v-for="row in dayEntries"
            :key="row.id"
            class="flex min-w-0 items-center gap-2 py-3 sm:gap-3"
          >
            <span
              v-if="!canDelete"
              class="tool-icon-tone tool-icon-tone-blue grid size-8 shrink-0 place-items-center rounded-xl sm:hidden"
              aria-hidden="true"
              ><ReceiptText class="size-4"
            /></span>
            <div class="min-w-0 flex-1">
              <p
                class="whitespace-pre-wrap break-words text-sm font-semibold text-slate-950 dark:text-white"
              >
                {{ row.note || categoryLabel(row) }}
              </p>
              <p
                class="mt-1 break-words text-xs text-slate-500 dark:text-white/50"
              >
                {{ categoryLabel(row) }} · {{ row.date
                }}<span v-if="row.type === 'income'"> {{ t("products.expenses.income") }}</span>
              </p>
            </div>
            <div
              class="min-w-0 max-w-[35%] break-words text-right text-sm font-semibold tabular-nums"
              :class="
                row.type === 'income'
                  ? 'text-emerald-600 dark:text-emerald-300'
                  : 'text-red-500 dark:text-red-300'
              "
            >
              <MoneyAmount
                v-if="
                  (row.type !== 'income' || incomeVisible) &&
                  amountValue(row) !== null
                "
                :value="amountValue(row) ?? 0"
                :currency="currency"
              />
              <span
                v-else-if="row.type === 'income' && !incomeVisible"
                :aria-label="t(&quot;products.common.income_amount_hidden&quot;)"
                >••••</span
              >
              <span v-else class="text-slate-500 dark:text-zinc-400">—</span>
            </div>
            <div class="flex shrink-0 items-center">
              <button
                type="button"
                :disabled="busy || loading"
                :aria-label="`${t(&quot;products.common.edit&quot;)} ${categoryLabel(row)} ${t(&quot;products.common.entry_for&quot;)} ${row.date}`"
                class="min-h-11 rounded-lg px-2 text-xs font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-50 dark:text-cyan-200 dark:hover:bg-white/5"
                @click="emit('edit', row)"
              >
                {{ t("products.common.edit") }}
              </button>
              <button
                v-if="canDelete && row.updatedAt"
                type="button"
                :disabled="busy || loading"
                :aria-label="t('products.expenses.delete_entry_label', { category: categoryLabel(row), date: row.date })"
                :title="t('products.expenses.delete_entry')"
                class="grid size-11 place-items-center rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-500/10"
                @click="emit('delete', row)"
              >
                <Trash2 class="size-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        </template>
        <li
          class="flex min-w-0 items-center gap-2 border-t-2 border-slate-200/80 pt-3 dark:border-white/10 sm:gap-3"
        >
          <span
            v-if="!canDelete"
            class="tool-icon-tone tool-icon-tone-blue grid size-8 shrink-0 place-items-center rounded-xl sm:hidden"
            aria-hidden="true"
          >
            <ReceiptText class="size-4" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold text-slate-950 dark:text-white">
              {{ hasIncome && hasExpenses ? t("products.expenses.total_spent") : t("products.expenses.total") }}
            </p>
          </div>
          <div
            class="min-w-0 max-w-[35%] text-right text-sm font-semibold tabular-nums"
            :class="
              hasExpenses || !hasIncome
                ? 'text-red-500 dark:text-red-300'
                : 'text-emerald-600 dark:text-emerald-300'
            "
          >
            <MoneyAmount
              v-if="hasExpenses || !hasIncome"
              :value="totalSpent"
              :currency="currency"
            />
            <template v-else>
              <MoneyAmount
                v-if="incomeVisible"
                :value="totalIncome"
                :currency="currency"
              />
              <span
                v-else
                :aria-label="t('products.common.income_amount_hidden')"
                >••••</span
              >
            </template>
          </div>
          <span
            class="invisible min-h-11 shrink-0 px-2 text-xs font-semibold select-none"
            :class="{ 'mr-11': canDelete }"
            aria-hidden="true"
          >
            {{ t("products.common.edit") }}
          </span>
        </li>
        <li
          v-if="hasIncome && hasExpenses"
          class="flex min-w-0 items-center gap-2 py-1 sm:gap-3"
        >
          <span v-if="!canDelete" class="size-8 shrink-0 sm:hidden" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold text-slate-950 dark:text-white">
              {{ t("products.expenses.income_alternative") }}
            </p>
          </div>
          <div
            class="min-w-0 max-w-[35%] text-right text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-300"
          >
            <MoneyAmount
              v-if="incomeVisible"
              :value="totalIncome"
              :currency="currency"
            />
            <span
              v-else
              :aria-label="t('products.common.income_amount_hidden')"
              >••••</span
            >
          </div>
          <span
            class="invisible min-h-11 shrink-0 px-2 text-xs font-semibold select-none"
            :class="{ 'mr-11': canDelete }"
            aria-hidden="true"
          >
            {{ t("products.common.edit") }}
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>
