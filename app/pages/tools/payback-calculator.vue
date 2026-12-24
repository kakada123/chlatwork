<template>
  <div class="w-full text-slate-950 dark:text-white">
    <PaybackCalculatorHeader
      :share-state="shareState"
      @reset="reset"
      @share="shareLink"
    />

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
      <PaybackCalculatorInputCard
        v-model:currency="currency"
        v-model:rows="rows"
        v-model:raw="raw"
        :copied="copied"
        :can-copy="settlements.length > 0"
        :error="localizeToolError(error, isKhmer)"
        @copy-result="copyResult"
        @load-example="loadExample"
        @sync-rows-from-raw="syncRowsFromRaw"
      />

      <PaybackCalculatorSummaryCard
        v-if="user"
        class="lg:h-full"
        v-model:khr-remainder-mode="khrRemainderMode"
        v-model:khr-remainder-payer="khrRemainderPayer"
        :currency="currency"
        :people="people"
        :total="total"
        :avg="avg"
        :settlements="settlements"
        :khr-remainder="khrRemainder"
        :unique-names="uniqueNames"
        :can-save="people.length >= 2 && total > 0"
        :save-state="historySaveState"
        @save="saveCalculationHistory"
      />
      <AuthResultAuthGate v-else class="lg:h-full" @login="storeGuestDraft" />
    </div>

    <p class="mt-4 text-right text-xs text-gray-500 dark:text-white/50" role="status">
      {{ persistenceMessage }}
    </p>

    <PaybackCalculatorHistory
      v-if="user"
      :items="historyItems"
      :loading="historyLoading"
      :deleting-id="historyDeletingId"
      @load="reopenCalculationHistory"
      @remove="removeCalculationHistory"
    />

    <details
      class="payback-card mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 dark:text-white sm:p-6"
      :aria-label="t(&quot;tools.paybackCalculator.howWeValidateFinanceExamples&quot;)"
    >
      <summary class="cursor-pointer text-sm font-semibold">
        {{ t("tools.paybackCalculator.accuracyAndSafetyNotes") }}
      </summary>
      <p class="mt-3 text-sm leading-6 text-slate-600 dark:text-white/60">
        {{ t("tools.paybackCalculator.payBackExamplesAreReviewedAgainstTheCalculatorLogic") }}
      </p>
      <ul
        class="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600 dark:text-white/60"
      >
        <li>
          {{ t("tools.paybackCalculator.allSampleTotalsAreReCheckedForSplitAccuracy") }}
        </li>
        <li>
          {{ t("tools.paybackCalculator.khrExamplesIncludeLeftoverHandlingNotesAndWhoCovers") }}
        </li>
        <li>
          {{ t("tools.paybackCalculator.beforeRealTransfersConfirmBankFeesExchangeRatesAnd") }}
        </li>
        <li>
          {{ t("tools.paybackCalculator.ifYouSpotAnIssueRequestACorrectionFrom") }}
        </li>
      </ul>
      <div class="mt-3 flex flex-wrap gap-3 text-sm font-semibold text-sky-700 dark:text-cyan-300">
        <NuxtLink to="/editorial-policy" class="underline">
          {{ t("tools.paybackCalculator.editorialPolicy") }}
        </NuxtLink>
        <NuxtLink to="/disclaimer" class="underline">
          {{ t("tools.paybackCalculator.disclaimer") }}
        </NuxtLink>
        <NuxtLink to="/contact" class="underline">
          {{ t("tools.paybackCalculator.contact") }}
        </NuxtLink>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { localizeToolError } from "~/data/tool-ui-km";
import type {
  PaybackCurrency,
  PaybackKhrRemainderMode,
  PaybackSharePayload,
} from "~/lib/payback-calculator";
import type { PaybackHistoryItem } from "~/components/payback-calculator/PaybackCalculatorHistory.vue";
import {
  buildPaybackKhrRemainderMeta,
  buildPaybackPeople,
  buildPaybackRawFromRows,
  buildPaybackRowsFromRaw,
  buildPaybackSharePayload,
  computePaybackSettlements,
  createEmptyPaybackKhrRemainder,
  createEmptyPaybackRow,
  createPaybackRows,
  formatPaybackAmount,
  formatPaybackExactKhr,
  getPaybackAverage,
  getPaybackExampleRaw,
  getPaybackTotal,
  groupPaybackEntries,
  hasPaybackInput,
  parsePaybackRows,
  parsePaybackSharePayload,
} from "~/lib/payback-calculator";
import { useLanguage } from "~/composables/useLanguage";
import { withSocialLanguage } from "~/lib/social-preview";

const { t } = useAppI18n();

const { isKhmer } = useLanguage();

const route = useRoute();
const router = useRouter();

const { user, isReady: isAuthReady, fetchMe } = useAuth();

type PaybackShareState =
  | "idle"
  | "busy"
  | "copied"
  | "shared"
  | "ready"
  | "failed";

type PaybackStoredState = {
  currency: PaybackCurrency;
  remainderMode: PaybackKhrRemainderMode;
  remainderPayer: string;
  raw: string;
  rows: Array<{ name: string; amount: string }>;
};




useSeoMeta({
  title: () => t("tools.paybackCalculator.metaTitle"),
  description: () => t("tools.paybackCalculator.metaDescription"),
  ogTitle: () => t("tools.paybackCalculator.metaOgTitle"),
  ogDescription: () => t("tools.paybackCalculator.metaOgDescription"),
  ogType: "website",
  twitterCard: "summary_large_image",
  twitterTitle: () => t("tools.paybackCalculator.metaTwitterTitle"),
  twitterDescription: () => t("tools.paybackCalculator.metaTwitterDescription"),
});

useHead({
  link: [
    {
      rel: "canonical",
      href: "https://chlatwork.com/tools/payback-calculator",
    },
  ],
});

const copied = ref(false);
const shareState = ref<PaybackShareState>("idle");
const persistenceState = ref<"loading" | "saved" | "saving" | "failed" | "guest">("loading");
const isHydrated = ref(false);
const historyItems = ref<PaybackHistoryItem[]>([]);
const historyLoading = ref(false);
const historyDeletingId = ref("");
const historySaveState = ref<'idle' | 'saving' | 'saved' | 'failed'>('idle');
let historySaveTimer: ReturnType<typeof setTimeout> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const persistenceMessage = computed(() => {
  if (persistenceState.value === "loading") {
    return t("tools.paybackCalculator.loadingYourSavedPayBackData");
  }
  if (persistenceState.value === "saving") {
    return t("tools.paybackCalculator.saving");
  }
  if (persistenceState.value === "failed") {
    return t("tools.paybackCalculator.couldNotSaveChanges");
  }
  if (persistenceState.value === "guest") {
    return t("tools.paybackCalculator.signInToSaveThisDataToYourAccount");
  }
  return t("tools.paybackCalculator.savedSecurelyToYourAccount");
});

let copiedTimer: ReturnType<typeof setTimeout> | null = null;
let shareTimer: ReturnType<typeof setTimeout> | null = null;

const currency = ref<PaybackCurrency>("USD");
const khrRemainderMode = ref<PaybackKhrRemainderMode>("LEFTOVER_ONLY");
const khrRemainderPayer = ref("");
const raw = ref("");
const rows = ref(createPaybackRows());
const syncError = ref("");

function flashCopied(ms = 1500) {
  copied.value = true;
  if (copiedTimer) {
    clearTimeout(copiedTimer);
  }

  copiedTimer = setTimeout(() => {
    copied.value = false;
    copiedTimer = null;
  }, ms);
}

function clearShareTimer() {
  if (shareTimer) {
    clearTimeout(shareTimer);
    shareTimer = null;
  }
}

function setShareState(state: PaybackShareState, ms = 0) {
  clearShareTimer();
  shareState.value = state;

  if (!ms) {
    return;
  }

  shareTimer = setTimeout(() => {
    shareState.value = "idle";
    shareTimer = null;
  }, ms);
}

function fmt(value: number) {
  return formatPaybackAmount(value, currency.value);
}

function syncRowsFromRaw() {
  syncError.value = "";

  if (!raw.value.trim()) {
    rows.value = [createEmptyPaybackRow()];
    return;
  }

  try {
    rows.value = buildPaybackRowsFromRaw(raw.value);
  } catch (error: any) {
    syncError.value = error?.message || "Invalid paste input";
  }
}

const parsedRowsState = computed(() => {
  try {
    return {
      entries: parsePaybackRows(rows.value),
      error: "",
    };
  } catch (error: any) {
    return {
      entries: [],
      error: hasPaybackInput(rows.value)
        ? error?.message || "Invalid input"
        : "",
    };
  }
});

const groupedEntries = computed(() =>
  groupPaybackEntries(parsedRowsState.value.entries),
);

const uniqueNames = computed(() =>
  groupedEntries.value.map((entry) => entry.name),
);

watch(
  uniqueNames,
  (names) => {
    const firstName = names[0];

    if (firstName === undefined) {
      khrRemainderPayer.value = "";
      return;
    }

    if (!names.includes(khrRemainderPayer.value)) {
      khrRemainderPayer.value = firstName;
    }
  },
  { immediate: true },
);

const people = computed(() =>
  buildPaybackPeople(
    groupedEntries.value,
    currency.value,
    khrRemainderMode.value,
    khrRemainderPayer.value,
  ),
);

const total = computed(() => getPaybackTotal(people.value));
const avg = computed(() => getPaybackAverage(people.value));

const settlements = computed(() => computePaybackSettlements(people.value));

const khrRemainder = computed(() => {
  if (currency.value !== "KHR") {
    return createEmptyPaybackKhrRemainder();
  }

  return buildPaybackKhrRemainderMeta(
    groupedEntries.value,
    khrRemainderMode.value,
    khrRemainderPayer.value,
  );
});

const error = computed(() => syncError.value || parsedRowsState.value.error);

let syncing = false;
let routeHydrationReady = false;

function releaseSyncLock() {
  void nextTick(() => {
    syncing = false;
  });
}

function applyRawInput(nextRaw: string) {
  syncing = true;
  syncError.value = "";
  raw.value = nextRaw;

  if (!nextRaw.trim()) {
    rows.value = [createEmptyPaybackRow()];
    releaseSyncLock();
    return;
  }

  try {
    rows.value = buildPaybackRowsFromRaw(nextRaw);
  } catch (error: any) {
    syncError.value = error?.message || "Invalid paste input";
  } finally {
    releaseSyncLock();
  }
}

watch(
  rows,
  () => {
    if (syncing) {
      return;
    }

    syncing = true;
    syncError.value = "";
    raw.value = buildPaybackRawFromRows(rows.value);
    releaseSyncLock();
  },
  { deep: true },
);

watch(
  raw,
  () => {
    if (syncing) {
      return;
    }

    syncing = true;
    syncRowsFromRaw();
    releaseSyncLock();
  },
  { immediate: true },
);

watch(
  [currency, khrRemainderMode, khrRemainderPayer, raw, rows],
  () => {
    if (!isHydrated.value || !user.value) return;
    if (saveTimer) clearTimeout(saveTimer);
    persistenceState.value = "saving";
    saveTimer = setTimeout(() => void savePaybackState(), 700);
  },
  { deep: true },
);

async function savePaybackState() {
  try {
    await $fetch("/api/payback/state", {
      method: "PUT",
      body: {
        currency: currency.value,
        remainderMode: khrRemainderMode.value,
        remainderPayer: khrRemainderPayer.value,
        raw: raw.value,
        rows: rows.value.map((row) => ({
          name: row.name ?? "",
          amount: row.amount ?? "",
        })),
      },
    });
    persistenceState.value = "saved";
  } catch {
    persistenceState.value = "failed";
  }
}

function storeGuestDraft() {
  sessionStorage.setItem("chlatwork-payback-login-draft", JSON.stringify({
    currency: currency.value,
    remainderMode: khrRemainderMode.value,
    remainderPayer: khrRemainderPayer.value,
    raw: raw.value,
    rows: rows.value,
  }));
}

function loadExample() {
  applyRawInput(getPaybackExampleRaw(currency.value));
}

function loadExampleForCurrency(nextCurrency: PaybackCurrency) {
  currency.value = nextCurrency;
  khrRemainderMode.value = "LEFTOVER_ONLY";
  khrRemainderPayer.value = "";
  applyRawInput(getPaybackExampleRaw(nextCurrency));
}

function reset() {
  raw.value = "";
  syncError.value = "";
  rows.value = createPaybackRows();
  khrRemainderMode.value = "LEFTOVER_ONLY";
  khrRemainderPayer.value = "";
}

async function loadCalculationHistory() {
  if (!user.value) return;
  historyLoading.value = true;
  try {
    historyItems.value = await $fetch<PaybackHistoryItem[]>('/api/payback/history');
  } catch {
    historyItems.value = [];
  } finally {
    historyLoading.value = false;
  }
}

async function saveCalculationHistory() {
  if (!user.value || people.value.length < 2 || total.value <= 0 || historySaveState.value === 'saving') return;
  historySaveState.value = 'saving';
  try {
    await $fetch('/api/payback/history', {
      method: 'POST',
      body: {
        currency: currency.value,
        remainderMode: khrRemainderMode.value,
        remainderPayer: khrRemainderPayer.value,
        rows: rows.value.map((row) => ({ name: row.name ?? '', amount: row.amount ?? '' })),
      },
    });
    historySaveState.value = 'saved';
    await loadCalculationHistory();
    if (historySaveTimer) clearTimeout(historySaveTimer);
    historySaveTimer = setTimeout(() => { historySaveState.value = 'idle'; }, 1800);
  } catch {
    historySaveState.value = 'failed';
  }
}

function reopenCalculationHistory(item: PaybackHistoryItem) {
  syncing = true;
  currency.value = item.currency;
  khrRemainderMode.value = item.remainderMode;
  khrRemainderPayer.value = item.remainderPayer;
  rows.value = item.rows.map((row) => ({ ...row }));
  raw.value = buildPaybackRawFromRows(rows.value);
  releaseSyncLock();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function removeCalculationHistory(item: PaybackHistoryItem) {
  if (!window.confirm('Delete this saved calculation? This cannot be undone.')) return;
  historyDeletingId.value = item.id;
  try {
    await $fetch(`/api/payback/history/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
    historyItems.value = historyItems.value.filter((historyItem) => historyItem.id !== item.id);
  } finally {
    historyDeletingId.value = '';
  }
}

async function copyResult() {
  if (settlements.value.length === 0) {
    return;
  }

  const lines: string[] = [
    t("tools.paybackCalculator.payBackCalculator"),
    `${t("tools.paybackCalculator.people")} ${people.value.length}`,
    `${t("tools.paybackCalculator.total")} ${fmt(total.value)}`,
    `${t("tools.paybackCalculator.average")} ${fmt(avg.value)}`,
  ];

  if (currency.value === "KHR" && khrRemainder.value.leftover > 0) {
    lines.push(
      `${t("tools.paybackCalculator.khrLeftover")} ${formatPaybackExactKhr(khrRemainder.value.leftover)}`,
    );

    if (
      khrRemainderMode.value === "ASSIGN_TO_PERSON" &&
      khrRemainder.value.assignedTo
    ) {
      lines.push(`${t("tools.paybackCalculator.coveredBy")} ${khrRemainder.value.assignedTo}`);
    } else {
      lines.push(t("tools.paybackCalculator.leftoverHandlingKeptSeparate"));
    }
  }

  lines.push("", t("tools.paybackCalculator.whoPaysWho"));

  for (const settlement of settlements.value) {
    lines.push(
      `- ${settlement.from} -> ${settlement.to}: ${fmt(settlement.amount)}`,
    );
  }

  if (await copyTextToClipboard(lines.join("\n"))) {
    flashCopied();
  }
}

function applyPaybackSharePayload(payload: PaybackSharePayload) {
  if (payload.c) {
    currency.value = payload.c;
  }

  if (payload.t !== undefined) {
    applyRawInput(payload.t);
  }

  if (payload.krm) {
    khrRemainderMode.value = payload.krm;
  }

  if (payload.krp) {
    khrRemainderPayer.value = payload.krp;
  }
}

function isPaybackExampleState() {
  if (currency.value === "KHR" && khrRemainderMode.value !== "LEFTOVER_ONLY") {
    return false;
  }

  return (
    buildPaybackSharePayload({
      c: currency.value,
      t: raw.value,
      krm: khrRemainderMode.value,
      krp: khrRemainderPayer.value,
    }) ===
    buildPaybackSharePayload({
      c: currency.value,
      t: getPaybackExampleRaw(currency.value),
      krm: "LEFTOVER_ONLY",
      krp: "",
    })
  );
}

function buildExampleShareUrl() {
  const query = currency.value === "KHR" ? "?example=1&c=KHR" : "?example=1";

  return `${window.location.origin}${route.path}${query}`;
}

function replaceShareQuery(query: Record<string, string | undefined>) {
  void router.replace({ query }).catch(() => {});
}

function getRouteQueryValue(value: unknown) {
  return Array.isArray(value) ? value[0] : value;
}

async function hydratePaybackRouteQuery() {
  if (!isAuthReady.value) await fetchMe();

  if (user.value && !route.query.example && !route.query.p && !route.query.s) {
    const draft = sessionStorage.getItem("chlatwork-payback-login-draft");
    if (draft) {
      try {
        const saved = JSON.parse(draft) as PaybackStoredState;
        syncing = true;
        currency.value = saved.currency;
        khrRemainderMode.value = saved.remainderMode;
        khrRemainderPayer.value = saved.remainderPayer;
        raw.value = saved.raw;
        rows.value = saved.rows;
        releaseSyncLock();
        sessionStorage.removeItem("chlatwork-payback-login-draft");
        persistenceState.value = "saving";
        isHydrated.value = true;
        await savePaybackState();
        return;
      } catch {
        sessionStorage.removeItem("chlatwork-payback-login-draft");
      }
    }
  }

  if (getRouteQueryValue(route.query.example) === "1") {
    loadExampleForCurrency(
      getRouteQueryValue(route.query.c) === "KHR" ? "KHR" : "USD",
    );
    persistenceState.value = user.value ? "saved" : "guest";
    isHydrated.value = true;
    return;
  }

  const s =
    getRouteQueryValue(route.query.p) ?? getRouteQueryValue(route.query.s);

  if (typeof s !== "string" || !s.trim()) {
    if (!user.value) {
      persistenceState.value = "guest";
      isHydrated.value = true;
      return;
    }
    try {
      const saved = await $fetch<PaybackStoredState | null>("/api/payback/state");
      if (saved) {
        syncing = true;
        currency.value = saved.currency;
        khrRemainderMode.value = saved.remainderMode;
        khrRemainderPayer.value = saved.remainderPayer;
        raw.value = saved.raw;
        rows.value = saved.rows.length ? saved.rows : createPaybackRows();
        releaseSyncLock();
      }
      persistenceState.value = "saved";
    } catch {
      persistenceState.value = "failed";
    } finally {
      isHydrated.value = true;
    }
    return;
  }

  try {
    applyPaybackSharePayload(parsePaybackSharePayload(s.trim()));
  } catch {
    // ignore invalid payload
  }
  persistenceState.value = user.value ? "saved" : "guest";
  isHydrated.value = true;
}

function shouldUseNativeShare() {
  if (typeof navigator.share !== "function") {
    return false;
  }

  return (
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.("(pointer: coarse)").matches === true
  );
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}

function copyTextWithSelection(value: string) {
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.opacity = "0";

  document.body.appendChild(textarea);

  try {
    textarea.focus({ preventScroll: true });
  } catch {
    textarea.focus();
  }

  textarea.select();
  textarea.setSelectionRange(0, value.length);

  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

async function copyTextToClipboard(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Mobile browsers can reject async clipboard writes after API/link work.
    }
  }

  return copyTextWithSelection(value);
}

async function shareUrlOnDevice(address: string): Promise<PaybackShareState> {
  // The person who receives it sees the preview in the sender's language.
  const url = withSocialLanguage(address, isKhmer.value ? "km" : "en");
  if (shouldUseNativeShare()) {
    try {
      await navigator.share({
        title: "PayBack Calculator | ChlatWork",
        text: "Open this PayBack Calculator share link.",
        url,
      });
      return "shared";
    } catch (error) {
      if (isAbortError(error)) {
        return "idle";
      }
    }
  }

  return (await copyTextToClipboard(url)) ? "copied" : "ready";
}

function showShareResult(state: PaybackShareState) {
  if (state === "ready") {
    setShareState("ready");
    return;
  }

  setShareState(state, state === "idle" ? 0 : 1500);
}

async function shareLink() {
  if (shareState.value === "busy") {
    return;
  }

  setShareState("busy");

  if (isPaybackExampleState()) {
    const query =
      currency.value === "KHR" ? { example: "1", c: "KHR" } : { example: "1" };
    const url = buildExampleShareUrl();

    replaceShareQuery(query);
    showShareResult(await shareUrlOnDevice(url));
    return;
  }

  const s = buildPaybackSharePayload({
    c: currency.value,
    t: raw.value,
    krm: khrRemainderMode.value,
    krp: khrRemainderPayer.value,
  });

  replaceShareQuery({ p: s });
  const url = `${window.location.origin}${route.path}?p=${encodeURIComponent(s)}`;
  showShareResult(await shareUrlOnDevice(url));
}

watch(
  () => [
    route.query.example,
    route.query.c,
    route.query.p,
    route.query.s,
  ],
  () => {
    if (!routeHydrationReady) {
      return;
    }

    void hydratePaybackRouteQuery();
  },
);

onMounted(() => {
  routeHydrationReady = true;
  void hydratePaybackRouteQuery();
  void loadCalculationHistory();
});

watch(user, (nextUser) => {
  if (nextUser) void loadCalculationHistory();
  else historyItems.value = [];
});

onBeforeUnmount(() => {
  routeHydrationReady = false;

  if (copiedTimer) {
    clearTimeout(copiedTimer);
  }

  if (shareTimer) {
    clearShareTimer();
  }

  if (saveTimer) clearTimeout(saveTimer);
  if (historySaveTimer) clearTimeout(historySaveTimer);
});
</script>
