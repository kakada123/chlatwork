<template>
  <div
    class="flex w-full min-w-0 flex-col gap-5 pb-4 text-slate-950 dark:text-white"
  >
    <VaultOpeningSkeleton v-if="vaultClosed && vault.opening.value && secureDocument" />
    <VaultGate v-else-if="vaultClosed" :protected-page="secureDocument" @retry="connectVault" />
    <template v-else>
    <div
      v-if="signedIn && vaultStatus === 'unlocked'"
      class="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-emerald-50 px-4 py-2.5 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"
    >
      <p class="flex min-w-0 items-center gap-2 text-xs font-semibold leading-5">
        <ShieldCheck class="size-4 shrink-0" aria-hidden="true" />{{ t("tools.expenseVault.encryptedNotice") }}
      </p>
      <div class="flex gap-1">
        <button type="button" class="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-white/5" @click="vault.lockNow()">
          <LockKeyhole class="size-3.5" aria-hidden="true" />{{ t("tools.expenseVault.lock") }}
        </button>
        <button type="button" aria-haspopup="dialog" :aria-label="t('tools.expenseVault.settings')" class="grid size-10 place-items-center rounded-lg hover:bg-emerald-100 dark:hover:bg-white/5" @click="vaultSettingsOpen = true">
          <Settings class="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div
      v-if="signedIn && vaultStatus === 'unlocked' && vault.passkeyOffered.value"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 dark:bg-[#101214] dark:ring-white/[0.08]"
      data-passkey-offer
    >
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold">{{ t("tools.expenseVault.passkeyOfferTitle") }}</p>
        <p class="mt-0.5 text-xs leading-5 text-slate-500 dark:text-white/55">
          {{ vault.failure.value === "PASSKEY_FAILED" || vault.failure.value === "PASSKEY_UNSUPPORTED" ? vaultMessage(vault.failure.value) : t("tools.expenseVault.passkeyOfferDescription") }}
        </p>
      </div>
      <div class="flex gap-2">
        <button type="button" class="vault-secondary" @click="vault.declinePasskeyOffer()">
          {{ t("tools.expenseVault.passkeyOfferDecline") }}
        </button>
        <button type="button" class="vault-secondary" @click="acceptPasskeyOffer">
          <ScanFace class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.passkeyOfferAccept") }}
        </button>
      </div>
    </div>
    <div
      v-if="signedIn && vaultStatus === 'none' && vault.setupEnabled.value"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 dark:bg-[#101214] dark:ring-white/[0.08]"
    >
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold">{{ t("tools.expenseVault.bannerTitle") }}</p>
        <p class="mt-0.5 text-xs leading-5 text-slate-500 dark:text-white/55">{{ t("tools.expenseVault.bannerDescription") }}</p>
      </div>
      <button type="button" :disabled="entryBusy" aria-haspopup="dialog" class="vault-secondary" @click="startVaultSetup">
        <LockKeyhole class="size-4" aria-hidden="true" />{{ t("tools.expenseVault.turnOn") }}
      </button>
    </div>
    <header
      class="grid items-center gap-2 sm:hidden"
      :class="isExpenseProduct ? 'grid-cols-[minmax(0,1fr)_auto_auto]' : 'grid-cols-[auto_minmax(0,1fr)_auto_auto]'"
      :aria-label="t(&quot;tools.expenseTracker.expenseTrackerControls&quot;)"
    >
      <NuxtLink
        v-if="!isExpenseProduct"
        :to="route.query.from === 'account' ? '/account' : '/tools'"
        :aria-label="
          route.query.from === 'account' ? (t(&quot;tools.expenseTracker.backToAccount&quot;)) : (t(&quot;tools.expenseTracker.backToTools&quot;))
        "
        class="app-bar-button -ml-2.5"
        ><ChevronLeft class="size-6" aria-hidden="true"
      /></NuxtLink>
      <div class="min-w-0">
        <h1
          class="truncate text-[clamp(0.875rem,4.4vw,1.125rem)] font-semibold tracking-tight"
        >
          {{ isExpenseProduct ? (t("tools.expenseTracker.overview")) : (t("tools.expenseTracker.expenseTracker")) }}
        </h1>
        <p
          v-if="!isExpenseProduct"
          class="mt-0.5 truncate text-[12px] text-slate-500 dark:text-white/50"
        >
          {{ t("tools.expenseTracker.trackSpendingStayOnBudget") }}
        </p>
      </div>
      <button
        type="button"
        :aria-expanded="mobileFiltersOpen"
        aria-controls="expense-period-controls"
        :aria-label="(t(&quot;tools.expenseTracker.changeSummaryPeriod&quot;)) + rangeLabel"
        class="flex min-h-10 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold ring-1 ring-slate-200 dark:ring-white/15"
        @click="mobileFiltersOpen = !mobileFiltersOpen"
      >
        <CalendarDays class="size-3.5" aria-hidden="true" />{{
          mobilePeriodLabel
        }}<ChevronDown class="size-3" aria-hidden="true" />
      </button>
      <button
        v-if="signedIn"
        type="button"
        :disabled="entryBusy"
        :aria-label="t(&quot;tools.expenseTracker.addExpense&quot;)"
        aria-haspopup="dialog"
        class="grid size-10 place-items-center rounded-full bg-sky-600 text-white disabled:opacity-50 dark:bg-cyan-200 dark:text-slate-950"
        @click="openQuickExpense"
      >
        <Plus class="size-5" aria-hidden="true" />
      </button>
      <NuxtLink
        v-else
        to="/login"
        @click="storeGuestDraft"
        :aria-label="t(&quot;tools.expenseTracker.signInToAddExpenses&quot;)"
        class="grid size-10 place-items-center rounded-full bg-sky-600 text-white dark:bg-cyan-200 dark:text-slate-950"
        ><Plus class="size-5" aria-hidden="true"
      /></NuxtLink>
    </header>
    <div v-if="signedIn" class="flex gap-2 sm:hidden" :class="isExpenseProduct ? 'justify-stretch' : 'justify-end'">
      <button v-if="isExpenseProduct" type="button" :disabled="entryBusy" aria-haspopup="dialog" class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 text-sm font-semibold text-white disabled:opacity-50 dark:bg-cyan-200 dark:text-slate-950" @click="openQuickExpense">
        <Plus class="size-4" aria-hidden="true" />{{ t("tools.expenseTracker.addExpense") }}
      </button>
      <button
        type="button"
        :disabled="entryBusy"
        aria-haspopup="dialog"
        class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 text-sm font-semibold text-emerald-700 disabled:opacity-50 dark:bg-emerald-400/10 dark:text-emerald-300"
        :class="isExpenseProduct ? 'min-h-11 flex-1' : undefined"
        @click="openQuickIncome"
      >
        <Plus class="size-4" aria-hidden="true" />{{ t("tools.expenseTracker.addIncome") }}
      </button>
    </div>
    <header class="hidden flex-wrap items-center justify-between gap-4 sm:flex">
      <div class="flex min-w-0 items-center gap-3">
        <IconTile name="expense" app size="lg" />
        <div class="min-w-0">
          <h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">
            {{ t("tools.expenseTracker.expenseDashboard") }}
          </h1>
          <p class="mt-1 text-xs text-slate-500 dark:text-white/50 sm:text-sm">
            {{ t("tools.expenseTracker.trackYourSpendingStayOnBudgetAndBuildBetter") }}
          </p>
        </div>
      </div>
      <div class="flex w-full items-center gap-2 sm:w-auto">
        <button
          v-if="signedIn"
          type="button"
          :disabled="!favoritesReady || isFavoriteSaving('expense-tracker')"
          :aria-pressed="isFavorite('expense-tracker')"
          :aria-label="
            isFavorite('expense-tracker')
              ? (t(&quot;tools.expenseTracker.removeFromFavorites&quot;))
              : (t(&quot;tools.expenseTracker.addToFavorites&quot;))
          "
          class="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-semibold disabled:opacity-50"
          :class="
            isFavorite('expense-tracker')
              ? 'bg-sky-500/10 text-sky-700 dark:bg-cyan-200/10 dark:text-cyan-200'
              : 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-white/55'
          "
          @click="toggleFavorite('expense-tracker')"
        >
          <Heart
            class="h-4 w-4"
            :fill="isFavorite('expense-tracker') ? 'currentColor' : 'none'"
            aria-hidden="true"
          /><span class="hidden sm:inline">{{
            isFavorite("expense-tracker")
              ? (t("tools.expenseTracker.favorited"))
              : (t("tools.expenseTracker.favorite"))
          }}</span>
        </button>
        <!-- Manual entry remains available when the optional floating shortcut is off. -->
        <button
          v-if="signedIn"
          type="button"
          :disabled="entryBusy"
          aria-haspopup="dialog"
          class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 text-sm font-semibold text-emerald-700 disabled:opacity-50 dark:bg-emerald-400/10 dark:text-emerald-300"
          @click="openQuickIncome"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />{{ t("tools.expenseTracker.addIncome") }}
        </button>
        <button
          v-if="signedIn"
          type="button"
          :disabled="entryBusy"
          aria-haspopup="dialog"
          class="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50 dark:bg-cyan-200 dark:text-slate-950 dark:hover:bg-cyan-100 sm:flex-none"
          @click="openQuickExpense"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />{{ t("tools.expenseTracker.addExpense") }}
        </button>
        <ModernSelect
          v-model="currency"
          :aria-label="t(&quot;tools.expenseTracker.expenseCurrency&quot;)"
          :disabled="entryBusy"
          class="h-10 rounded-xl bg-white px-3 text-xs font-semibold ring-1 ring-slate-200 dark:bg-[#101214] dark:ring-white/10"
        >
          <option value="USD">USD</option>
          <option value="KHR">KHR</option>
        </ModernSelect>
      </div>
    </header>

    <div
      id="expense-period-controls"
      class="flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200/80 dark:bg-[#101214] dark:ring-white/[0.08]"
      :class="mobileFiltersOpen ? 'flex' : 'hidden sm:flex'"
      :aria-label="t(&quot;tools.expenseTracker.summaryDateRange&quot;)"
    >
      <details ref="rangePicker" class="relative w-full lg:w-auto">
        <summary
          class="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/[0.035]"
        >
          <CalendarDays
            class="h-5 w-5 shrink-0 text-sky-600 dark:text-cyan-200"
            aria-hidden="true"
          />
          <span class="min-w-0 flex-1"
            ><span
              class="block text-[12px] font-medium text-slate-400 dark:text-white/40"
              >{{ t("tools.expenseTracker.summaryPeriod") }}</span
            ><span
              class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold sm:text-sm"
              >{{ formatExpenseRangeDate(activeRange.from)
              }}<ArrowRight
                class="h-3.5 w-3.5 text-slate-400 dark:text-white/30"
                aria-hidden="true"
              />{{ formatExpenseRangeDate(activeRange.to) }}</span
            ></span
          >
          <ChevronDown
            class="h-4 w-4 text-slate-400 dark:text-white/40"
            aria-hidden="true"
          />
        </summary>
        <form
          class="mt-2 grid w-full gap-3 rounded-xl bg-white p-2 dark:bg-[#181b1e] sm:absolute sm:left-0 sm:top-full sm:z-40 sm:rounded-2xl sm:p-4 sm:shadow-xl sm:ring-1 sm:ring-slate-200 dark:sm:ring-white/10 lg:w-80"
          @submit.prevent="applyCustomRange"
        >
          <fieldset
            :disabled="entryBusy"
            class="grid min-w-0 grid-cols-2 gap-3"
          >
            <div class="min-w-0">
              <p class="mb-1 text-xs text-slate-500 dark:text-white/50">
                {{ t("tools.expenseTracker.fromDate") }}
              </p>
              <ModernDateInput
                v-model="dateFrom"
                :aria-label="t(&quot;tools.expenseTracker.expenseStartDate&quot;)"
              />
            </div>
            <div class="min-w-0">
              <p class="mb-1 text-xs text-slate-500 dark:text-white/50">
                {{ t("tools.expenseTracker.toDate") }}
              </p>
              <ModernDateInput v-model="dateTo" :aria-label="t(&quot;tools.expenseTracker.expenseEndDate&quot;)" />
            </div>
            <button
              type="submit"
              class="col-span-2 min-h-10 rounded-xl bg-sky-600 px-4 text-sm font-semibold text-white disabled:opacity-50 dark:bg-cyan-200 dark:text-slate-950"
            >
              {{ loading ? (t("tools.expenseTracker.loading")) : (t("tools.expenseTracker.applyDates")) }}
            </button>
          </fieldset>
        </form>
      </details>
      <div
        class="flex w-full flex-wrap gap-1 lg:w-auto"
        role="group"
        :aria-label="t(&quot;tools.expenseTracker.summaryPeriodShortcuts&quot;)"
      >
        <button
          v-for="preset in datePresets"
          :key="preset.key"
          type="button"
          :disabled="entryBusy"
          :aria-pressed="isPresetActive(preset.key)"
          class="min-h-9 rounded-full px-3 text-xs font-semibold transition disabled:opacity-50"
          :class="
            isPresetActive(preset.key)
              ? 'bg-sky-600 text-white dark:bg-cyan-200 dark:text-slate-950'
              : 'text-slate-500 hover:bg-slate-100 dark:text-white/60 dark:hover:bg-white/5'
          "
          @click="applyPreset(preset.key)"
        >
          {{ preset.label }}
        </button>
        <button
          type="button"
          :disabled="entryBusy"
          class="min-h-9 rounded-full px-3 text-xs font-semibold text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-white/60 dark:hover:bg-white/5"
          @click="showCustomRange"
        >
          {{ t("tools.expenseTracker.custom") }}
        </button>
      </div>
      <label
        class="flex items-center gap-2 text-xs text-slate-500 dark:text-white/55 sm:hidden"
        >{{ t("tools.expenseTracker.currency") }}<ModernSelect
          v-model="currency"
          :disabled="entryBusy"
          class="h-9 rounded-lg bg-slate-100 px-2 font-semibold text-slate-950 dark:bg-white/5 dark:text-white"
        >
          <option value="USD">USD</option>
          <option value="KHR">KHR</option>
        </ModernSelect></label
      >
      <button
        v-if="signedIn"
        type="button"
        :disabled="!favoritesReady || isFavoriteSaving('expense-tracker')"
        :aria-pressed="isFavorite('expense-tracker')"
        class="flex min-h-9 items-center gap-2 rounded-lg px-2 text-xs font-semibold text-sky-700 disabled:opacity-50 dark:text-cyan-200 sm:hidden"
        @click="toggleFavorite('expense-tracker')"
      >
        <Heart
          class="size-4"
          :fill="isFavorite('expense-tracker') ? 'currentColor' : 'none'"
          aria-hidden="true"
        />{{ isFavorite("expense-tracker") ? "Favorited" : "Favorite" }}
      </button>
    </div>

    <p
      v-if="error || favoriteError"
      role="alert"
      class="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-200"
    >
      {{ localizeToolError(error || favoriteError, isKhmer) }}
    </p>
    <div
      v-if="saveError"
      role="alert"
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-200"
    >
      <p>{{ localizeToolError(saveError, isKhmer) }}</p>
      <button
        type="button"
        :disabled="saving"
        class="min-h-10 rounded-lg px-3 font-semibold ring-1 ring-current disabled:opacity-50"
        @click="retrySave"
      >{{ t("tools.expenseTracker.retrySave") }}</button>
    </div>

    <section
      class="min-w-0"
      :aria-label="t(&quot;tools.expenseTracker.expenseSummaryDashboard&quot;)"
      :aria-busy="loadingSummary || !ready"
    >
      <p
        v-if="!ready || loadingSummary"
        role="status"
        class="mb-3 text-xs text-slate-500 dark:text-white/50"
      >{{ t("tools.expenseTracker.loadingYourSpendingSummary") }}</p>
      <ExpenseTrackerSummaryCard
        v-if="ready && (!signedIn || summary)"
        v-model:budget="budget"
        v-model:income-visible="incomeVisible"
        v-model:net-balance-visible="netBalanceVisible"
        :currency="currency"
        :range-label="rangeLabel"
        :range-from="activeRange.from"
        :range-to="activeRange.to"
        :items-count="itemsCount"
        :busy="loading || loadingEntries || editingSaving"
        :total-income="totalIncome"
        :total-spent="totalSpent"
        :net-balance="netBalance"
        :daily-avg="dailyAvg"
        :budget-value="budgetValue"
        :budget-remaining="budgetRemaining"
        :budget-percent="budgetPercent"
        :budget-status="budgetStatus"
        :category-breakdown="categoryBreakdown"
        :trend-data="dailyTrend"
      >
        <template #entries>
          <ExpenseEntryHistory
            v-model:date="entryDate"
            :rows="rows"
            :currency="currency"
            :income-visible="incomeVisible"
            :searched-range="searchedRange"
            :loading="loadingEntries || !ready"
            :busy="entryBusy"
            :can-delete="signedIn"
            :error="entryHistoryError"
            @search="searchEntries()"
            @search-period="searchHistoryPeriod"
            @edit="openEditor"
            @delete="deleteSavedEntry"
            @toggle-income="incomeVisible = !incomeVisible"
          />
        </template>
      </ExpenseTrackerSummaryCard>
      <div
        v-else-if="!ready || loadingSummary"
        class="grid grid-cols-2 gap-3 lg:grid-cols-4"
        aria-hidden="true"
      >
        <div
          v-for="card in 4"
          :key="card"
          class="h-28 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5"
        />
      </div>
      <!-- A failed summary request must not hide successfully loaded entries. -->
      <ExpenseEntryHistory
        v-else
        v-model:date="entryDate"
        :rows="rows"
        :currency="currency"
        :income-visible="incomeVisible"
        :searched-range="searchedRange"
        :loading="loadingEntries"
        :busy="entryBusy"
        :can-delete="signedIn"
        :error="entryHistoryError"
        @search="searchEntries()"
        @search-period="searchHistoryPeriod"
        @edit="openEditor"
        @delete="deleteSavedEntry"
        @toggle-income="incomeVisible = !incomeVisible"
      />
    </section>
    <AuthResultAuthGate
      v-if="!signedIn && isAuthReady"
      @login="storeGuestDraft"
    />
    <p
      role="status"
      class="text-right text-[12px] text-slate-400 dark:text-white/35"
    >
      {{ persistenceMessage }}
    </p>

    <ExpenseEntryEditDialog
      v-if="editingEntry"
      :row="editingEntry"
      :currency="currency"
      :busy="editingSaving"
      :error="localizeToolError(editError, isKhmer)"
      @close="closeEditor"
      @save="saveEditedEntry"
    />
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="translate-y-2 opacity-0"
    >
      <div
        v-if="quickSaveNotice"
        role="status"
        class="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-[115] max-w-[calc(100vw-2rem)] rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xl sm:bottom-6 sm:max-w-sm"
      >
        <span class="block">
          {{ t("tools.expenseTracker.expenseSavedToYourAccount") }}
        </span
        ><span class="mt-1 block text-xs font-medium text-white/80">{{
          EXPENSE_SAVE_MOTIVATION
        }}</span>
      </div>
    </Transition>
    <details class="text-xs text-slate-400 dark:text-white/35">
      <summary class="w-fit cursor-pointer">
        {{ t("tools.expenseTracker.aboutThisTracker") }}
      </summary>
      <p class="mt-2 max-w-2xl leading-5">
        {{ t("tools.expenseTracker.forPlanningAndEducationReconcileTotalsWithYourReceipts") }}
        <NuxtLink to="/editorial-policy" class="underline"
          >{{ t("tools.expenseTracker.editorialPolicy") }}</NuxtLink
        >
        · <NuxtLink to="/disclaimer" class="underline">{{ t("tools.expenseTracker.disclaimer") }}</NuxtLink> ·
        <NuxtLink to="/contact" class="underline">{{ t("tools.expenseTracker.contact") }}</NuxtLink>
      </p>
    </details>
    </template>
    <VaultSetupDialog v-if="vaultSetupOpen && vaultStatus === 'none'" @close="vaultSetupOpen = false" />
    <VaultSettingsDialog v-if="vaultSettingsOpen && vaultStatus === 'unlocked'" @close="vaultSettingsOpen = false" />
  </div>
</template>

<script setup lang="ts">
import IconTile from "~/components/icons/IconTile.vue";
import { useAppI18n } from "~/composables/useAppI18n";
import { useLanguage } from "~/composables/useLanguage";
import { localizeToolError } from "~/data/tool-ui-km";
import ExpenseEntryHistory from "~/components/expense-tracker/ExpenseEntryHistory.vue";
import ExpenseEntryEditDialog from "~/components/expense-tracker/ExpenseEntryEditDialog.vue";
import VaultGate from "~/components/expense-vault/VaultGate.vue";
import VaultOpeningSkeleton from "~/components/expense-vault/VaultOpeningSkeleton.vue";
import VaultSettingsDialog from "~/components/expense-vault/VaultSettingsDialog.vue";
import VaultSetupDialog from "~/components/expense-vault/VaultSetupDialog.vue";
import { useExpenseVault } from "~/composables/useExpenseVault";
import { useVaultMessages } from "~/composables/useVaultMessages";
import { SECURE_DOCUMENT_QUERY } from "~/lib/secure-document";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  Heart,
  LockKeyhole,
  Plus,
  ScanFace,
  Settings,
  ShieldCheck,
} from "lucide-vue-next";
import {
  formatExpenseRangeDate,
  getExpensePresetRange,
  type ExpensePeriodPreset,
} from "~/lib/expense-dashboard-view";
import type { ExpenseRow } from "~/lib/expense-tracker";
import { openQuickExpense, openQuickIncome } from "~/composables/useQuickExpense";
import {
  EXPENSE_SAVE_MOTIVATION,
  buildExpenseBreakdown,
  collectExpenseItems,
  getBudgetPercent,
  getBudgetRemaining,
  getBudgetStatus,
  getBudgetValue,
  getExpenseExampleState,
  getNetBalance,
  getTotalIncome,
  getTotalSpent,
  hasCompleteExpenseStoredRows,
  normalizeExpenseStoredState,
} from "~/lib/expense-tracker";

const { t } = useAppI18n();

const { isKhmer } = useLanguage();
const route = useRoute();
const { product } = useProductDomain();
const isExpenseProduct = product === "expense";
const { user, isReady: isAuthReady, fetchMe } = useAuth();
const signedIn = computed(
  () => isAuthReady.value && Boolean(user.value) && route.query.example !== "1",
);
const vault = useExpenseVault();
const vaultMessage = useVaultMessages();
const vaultStatus = vault.status;
const secureDocument = useSecureDocument();
const vaultSetupOpen = ref(false);
const vaultSettingsOpen = ref(false);
/** Nothing is rendered until it is certain where this account's expenses live. */
const vaultClosed = computed(
  () =>
    signedIn.value &&
    (["locked", "migrating", "changed", "error"].includes(vaultStatus.value) ||
      (vaultStatus.value === "unknown" && secureDocument)),
);
const {
  currency,
  budget,
  quickExpenseEnabled,
  rows,
  summary,
  dateFrom,
  dateTo,
  activeRange,
  entryDate,
  searchedRange,
  loadingEntries,
  entrySearchError,
  entryDeleteError,
  editingSaving,
  editError,
  loading,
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
  clear: clearDashboard,
} = useExpenseDashboard(signedIn, () => vault.store());
const editingEntry = ref<ExpenseRow | null>(null);
const incomeVisible = ref(false);
const netBalanceVisible = ref(false);
const entryHistoryError = computed(() => {
  const message = entrySearchError.value || entryDeleteError.value;
  return message ? t(message) : "";
});
// Revealing one period must not automatically reveal another period or currency.
watch(
  [() => activeRange.value.from, () => activeRange.value.to, currency],
  () => {
    incomeVisible.value = false;
    netBalanceVisible.value = false;
  },
);
watch(searchedRange, () => {
  incomeVisible.value = false;
});
const entryBusy = computed(
  () =>
    !ready.value ||
    loading.value ||
    saving.value ||
    editingSaving.value ||
    loadingEntries.value,
);
const quickSaveNotice = ref(false);
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
const rangePicker = ref<HTMLDetailsElement | null>(null);
const mobileFiltersOpen = ref(false);
const mobilePeriodLabel = computed(() => {
  const { from, to } = activeRange.value;
  const start = new Date(from + "T00:00:00Z");
  const last = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  )
    .toISOString()
    .slice(0, 10);
  if (from.endsWith("-01") && to === last)
    return new Intl.DateTimeFormat("en", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(start);
  if (from === to)
    return new Intl.DateTimeFormat("en", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(start);
  return "Date range";
});
const datePresets = computed<{ label: string; key: ExpensePeriodPreset }[]>(() => [
  { label: t("tools.expenseTracker.today"), key: "today" },
  { label: t("tools.expenseTracker.last7Days"), key: "week" },
  { label: t("tools.expenseTracker.thisMonth"), key: "month" },
  { label: t("tools.expenseTracker.lastMonth"), key: "last-month" },
  { label: t("tools.expenseTracker.thisYear"), key: "year" },
]);
const {
  isFavorite,
  toggleFavorite,
  isFavoriteSaving,
  favoritesReady,
  favoriteError,
} = useToolFavorites();
const { syncSettings, enabled: floatingQuickExpenseEnabled } =
  useQuickExpense();




useSeoMeta({
  title: () => t("tools.expenseTracker.metaTitle"),
  description: () => t("tools.expenseTracker.metaDescription"),
});
const { canonical } = useProductDomain();
useHead(() => ({
  link: [
    { rel: "canonical", href: canonical.value },
  ],
}));

const localItems = computed(
  () =>
    collectExpenseItems(
      rows.value.filter(
        (row) =>
          row.date >= activeRange.value.from &&
          row.date <= activeRange.value.to,
      ),
      "all",
    ).items,
);
const totalSpent = computed(() =>
  signedIn.value
    ? (summary.value?.totalSpent ?? 0)
    : getTotalSpent(localItems.value),
);
const totalIncome = computed(() =>
  signedIn.value
    ? (summary.value?.totalIncome ?? 0)
    : getTotalIncome(localItems.value),
);
const itemsCount = computed(() =>
  signedIn.value ? (summary.value?.itemsCount ?? 0) : localItems.value.length,
);
const categoryBreakdown = computed(() =>
  signedIn.value
    ? (summary.value?.categoryBreakdown ?? [])
    : buildExpenseBreakdown(localItems.value, totalSpent.value),
);
const netBalance = computed(() =>
  getNetBalance(totalIncome.value, totalSpent.value),
);
const rangeLabel = computed(
  () => `${activeRange.value.from} – ${activeRange.value.to}`,
);
const dailyAvg = computed(() => {
  const days =
    (Date.parse(activeRange.value.to) - Date.parse(activeRange.value.from)) /
      86400000 +
    1;
  return days > 0 ? totalSpent.value / days : 0;
});
const budgetValue = computed(() => getBudgetValue(budget.value));
const budgetRemaining = computed(() =>
  getBudgetRemaining(budgetValue.value, totalSpent.value),
);
const budgetPercent = computed(() =>
  getBudgetPercent(totalSpent.value, budgetValue.value),
);
const budgetStatus = computed(() =>
  getBudgetStatus(budgetValue.value, totalSpent.value),
);
const dailyTrend = computed(() =>
  signedIn.value
    ? (summary.value?.dailyTrend ?? [])
    : localItems.value.map((item) => ({
        date: item.date,
        spent: item.type === "expense" ? item.amount : 0,
        income: item.type === "income" ? item.amount : 0,
      })),
);
const persistenceMessage = computed(() => {
  if (!signedIn.value) {
    return t("tools.expenseTracker.signInToSaveExpensesToYourAccount");
  }
  if (!ready.value) {
    return t("tools.expenseTracker.loadingYourDashboard");
  }
  if (saveError.value) {
    return t("tools.expenseTracker.changesNeedYourAttention");
  }
  if (saving.value) return t("tools.expenseTracker.savingChanges");
  return vaultStatus.value === "unlocked"
    ? t("tools.expenseVault.savedEncrypted")
    : t("tools.expenseTracker.savedSecurelyToYourAccount");
});

function isPresetActive(preset: ExpensePeriodPreset) {
  const range = getExpensePresetRange(preset);
  return (
    range.from === activeRange.value.from && range.to === activeRange.value.to
  );
}
async function applyPreset(preset: ExpensePeriodPreset) {
  const range = getExpensePresetRange(preset);
  dateFrom.value = range.from;
  dateTo.value = range.to;
  await applyFilter();
  if (
    range.from === activeRange.value.from &&
    range.to === activeRange.value.to
  ) {
    if (rangePicker.value) rangePicker.value.open = false;
    mobileFiltersOpen.value = false;
  }
}
function showCustomRange() {
  if (rangePicker.value) rangePicker.value.open = !rangePicker.value.open;
}
async function applyCustomRange() {
  await applyFilter();
  if (
    rangePicker.value &&
    dateFrom.value === activeRange.value.from &&
    dateTo.value === activeRange.value.to
  ) {
    rangePicker.value.open = false;
    mobileFiltersOpen.value = false;
  }
}

function showSavedNotice() {
  quickSaveNotice.value = true;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    quickSaveNotice.value = false;
  }, 2200);
}

async function retrySave() {
  await persist();
}

async function searchHistoryPeriod(preset: "week" | "month") {
  const { from, to } = getExpensePresetRange(preset);
  await searchEntries(from, to);
}

function storeGuestDraft() {
  sessionStorage.setItem(
    "chlatwork-expense-login-draft",
    JSON.stringify({
      currency: currency.value,
      budget: budget.value,
      rows: rows.value,
    }),
  );
}

function openEditor(row: ExpenseRow) {
  if (entryBusy.value) return;
  // A detached snapshot keeps modal typing and Cancel separate from saved list data.
  editingEntry.value = { ...row };
  editError.value = "";
}

function closeEditor() {
  if (editingSaving.value) return;
  editingEntry.value = null;
  editError.value = "";
}

async function saveEditedEntry(row: ExpenseRow) {
  if (!(await updateEntry(row))) return;
  editingEntry.value = null;
  if (signedIn.value) showSavedNotice();
}

async function deleteSavedEntry(row: ExpenseRow) {
  if (!signedIn.value || entryBusy.value || !row.updatedAt) return;
  const prompt = t("products.expenses.confirm_delete_entry", { date: row.date });
  if (!window.confirm(prompt)) return;
  await deleteEntry(row);
}

function handleFloatingQuickExpense(event: Event) {
  const row = (event as CustomEvent<ExpenseRow>).detail;
  if (row?.id && (row.type === "expense" || row.type === "income"))
    acceptSavedEntry(row);
}

watch(currency, (value) => {
  if (ready.value && signedIn.value)
    syncSettings({
      enabled: floatingQuickExpenseEnabled.value,
      currency: value,
    });
});

/** Encrypted data is only opened on a page that was served without third-party scripts. */
function openSecureDocument(mode: "unlock" | "setup") {
  const target = new URL(window.location.href);
  // Already asked once, so the server is not honoring it; the notice on screen explains what to do.
  if (target.searchParams.has(SECURE_DOCUMENT_QUERY)) return;
  target.searchParams.set(SECURE_DOCUMENT_QUERY, mode);
  window.location.replace(target);
}

/** Declined devices stop offering, so an unsupported one does not ask on every unlock. */
async function acceptPasskeyOffer() {
  try {
    await vault.acceptPasskeyOffer(t("tools.expenseVault.passkeyLabel"));
  } catch {
    if (vault.failure.value === "PASSKEY_UNSUPPORTED") vault.declinePasskeyOffer();
  }
}

async function startVaultSetup() {
  if (secureDocument) {
    vaultSetupOpen.value = true;
    return;
  }
  if (await persist()) openSecureDocument("setup");
}

async function connectVault() {
  if (!user.value) return;
  // A failure leaves the status as "error", which the gate explains and lets the user retry.
  await vault.refresh(user.value.id).catch(() => undefined);
}

let opening = false;
async function openDashboard() {
  if (opening || ready.value) return;
  opening = true;
  error.value = "";
  try {
    await loadDashboard();
  } finally {
    opening = false;
  }
}

watch(signedIn, (current, previous) => {
  if (current || !previous || vaultStatus.value === "none") return;
  // The session ended while this page was open: nothing decrypted may stay on screen.
  vault.lock();
  clearDashboard();
});

watch(vaultStatus, (status, previous) => {
  if (!signedIn.value) return;
  // Protection was turned off or erased here. A reload must not open the setup it once asked for.
  if (status === "none" && previous !== "unknown") {
    const url = new URL(window.location.href);
    url.searchParams.delete(SECURE_DOCUMENT_QUERY);
    window.history.replaceState(window.history.state, "", url);
  }
  if (status === "unlocked" || status === "none") {
    void openDashboard();
    return;
  }
  editingEntry.value = null;
  vaultSettingsOpen.value = false;
  clearDashboard();
  if (!secureDocument && (status === "locked" || status === "migrating"))
    openSecureDocument("unlock");
});

onMounted(async () => {
  window.addEventListener(
    "chlatwork:quick-expense-saved",
    handleFloatingQuickExpense,
  );
  vault.onBeforeLock(persist);
  if (!isAuthReady.value) await fetchMe();
  if (!signedIn.value) {
    const example =
      route.query.example === "1" ? getExpenseExampleState() : null;
    await initialize(
      example
        ? normalizeExpenseStoredState({
            ...example,
            currency: route.query.c === "KHR" ? "KHR" : "USD",
          })
        : null,
    );
    return;
  }
  await connectVault();
  // The watcher does not run when returning to this page with an unchanged status.
  if (vaultStatus.value === "none" || vaultStatus.value === "unlocked")
    await openDashboard();
  else if (
    !secureDocument &&
    (vaultStatus.value === "locked" || vaultStatus.value === "migrating")
  )
    openSecureDocument("unlock");
  if (
    secureDocument &&
    vaultStatus.value === "none" &&
    vault.setupEnabled.value &&
    route.query[SECURE_DOCUMENT_QUERY] === "setup"
  )
    vaultSetupOpen.value = true;
});

async function loadDashboard() {
  await initialize();
  if (!ready.value) return;
  if (route.query.add === "income") openQuickIncome();
  else if (route.query.add === "expense") openQuickExpense();
  syncSettings({
    enabled: quickExpenseEnabled.value,
    currency: currency.value,
  });
  const draft = sessionStorage.getItem("chlatwork-expense-login-draft");
  if (draft) {
    try {
      const parsed: unknown = JSON.parse(draft);
      if (!hasCompleteExpenseStoredRows(parsed))
        throw new Error("Incomplete draft");
      const saved = normalizeExpenseStoredState(parsed);
      if (!saved) throw new Error("Invalid draft");
      currency.value = saved.currency;
      budget.value = saved.budget;
      // Retain client IDs in the recoverable draft so a retry cannot duplicate saved entries.
      saved.rows = saved.rows.map((row) => ({
        ...row,
        id: row.id ?? crypto.randomUUID(),
        updatedAt: undefined,
      }));
      sessionStorage.setItem(
        "chlatwork-expense-login-draft",
        JSON.stringify(saved),
      );
      if (await appendRows(saved.rows))
        sessionStorage.removeItem("chlatwork-expense-login-draft");
    } catch {
      error.value =
        "Your expense draft is kept on this device. Reload to try importing it again.";
    }
  }
}

onBeforeRouteLeave(async () => !signedIn.value || (await persist()));
onBeforeUnmount(() => {
  vault.onBeforeLock(null);
  window.removeEventListener(
    "chlatwork:quick-expense-saved",
    handleFloatingQuickExpense,
  );
  if (noticeTimer) clearTimeout(noticeTimer);
});
</script>
