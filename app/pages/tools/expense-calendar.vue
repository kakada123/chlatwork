<script setup lang="ts">
import VaultGate from "~/components/expense-vault/VaultGate.vue";
import VaultOpeningSkeleton from "~/components/expense-vault/VaultOpeningSkeleton.vue";
import { useExpenseVault } from "~/composables/useExpenseVault";
import type { ExpenseStore } from "~/lib/expense-vault/expense-store";
import { VAULT_CALENDAR } from "~/lib/expense-vault/vault-calendar";
import { CALENDAR_MONEY_QUERY } from "~/lib/secure-document";
import KhmerCalendar from "./khmer-calendar/index.vue";

/**
 * The Khmer calendar for accounts whose expenses are end-to-end encrypted. It is the same calendar,
 * served by the Expense Tracker application as a protected page, because amounts are decrypted in
 * this document and may not be handed to any other application.
 */
definePageMeta({ layout: false, blankCanvas: true });
useSeoMeta({ robots: "noindex, nofollow" });

const route = useRoute();
const { user, isReady, fetchMe } = useAuth();
const { linkTo } = useProductDomain();
const vault = useExpenseVault();
const secureDocument = useSecureDocument();
const signedIn = computed(() => Boolean(user.value));
const open = computed(() => signedIn.value && vault.status.value === "unlocked");

// Looked up on every call, so nothing is read or written through a vault that has locked since.
const store: ExpenseStore = {
  getProfile: () => vault.store().getProfile(),
  saveProfile: (profile) => vault.store().saveProfile(profile),
  getSummary: (range) => vault.store().getSummary(range),
  getEntries: (range) => vault.store().getEntries(range),
  saveEntries: (changes) => vault.store().saveEntries(changes),
};
provide(VAULT_CALENDAR, { store });

/** Back to the ordinary calendar, on the same date and in the same language. */
function leave(moneyOff = false) {
  const query = new URLSearchParams();
  for (const name of ["date", "lang", "mode"]) {
    const value = route.query[name];
    if (typeof value === "string") query.set(name, value);
  }
  if (moneyOff) query.set(CALENDAR_MONEY_QUERY, "off");
  const search = query.toString();
  window.location.replace(`${linkTo("/tools/khmer-calendar")}${search ? `?${search}` : ""}`);
}

async function connect() {
  if (!user.value) return;
  // A failure leaves the status as "error", which the gate explains and lets the user retry.
  await vault.refresh(user.value.id).catch(() => undefined);
}

watch(
  () => vault.status.value,
  (status) => {
    // An account without a vault has nothing to protect; its amounts belong on the ordinary calendar.
    if (status === "none") leave();
  },
);
watch(signedIn, (now, before) => {
  if (now || !before) return;
  // The session ended while this page was open: nothing decrypted may stay on screen.
  vault.lock();
  leave();
});

onMounted(async () => {
  if (!isReady.value) await fetchMe().catch(() => null);
  if (!user.value) return leave();
  await connect();
  if (vault.status.value === "none") leave();
});
</script>

<template>
  <KhmerCalendar v-if="open" />
  <main v-else class="min-h-dvh bg-slate-50 px-4 text-slate-950 dark:bg-[#0b0c0e] dark:text-white">
    <div v-if="vault.opening.value && secureDocument" class="mx-auto max-w-6xl py-6">
      <VaultOpeningSkeleton />
    </div>
    <VaultGate v-else :protected-page="secureDocument" @retry="connect" />
  </main>
</template>
