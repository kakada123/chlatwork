<script setup lang="ts">
import { LogOut, MonitorSmartphone } from "lucide-vue-next";
import ConfirmDialog from "~/components/ui/ConfirmDialog.vue";
import { useAppI18n } from "~/composables/useAppI18n";
import { useLanguage } from "~/composables/useLanguage";

interface AccountSession {
  id: string;
  provider: "GOOGLE" | "TELEGRAM";
  deviceLabel: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

const { t } = useAppI18n();
const { isKhmer } = useLanguage();
const { user } = useAuth();
const sessions = ref<AccountSession[]>([]);
const status = ref<"loading" | "ready" | "error">("loading");
const busyId = ref("");
const actionFailed = ref(false);
const confirmAll = ref(false);
const signingOutAll = ref(false);

const PROVIDER_NAMES = { GOOGLE: "Google", TELEGRAM: "Telegram" } as const;
const formatDate = (value: string) =>
  new Intl.DateTimeFormat(isKhmer.value ? "km-KH" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

async function load() {
  status.value = "loading";
  try {
    sessions.value = (await $fetch<{ sessions: AccountSession[] }>("/api/auth/sessions")).sessions;
    status.value = "ready";
  } catch {
    status.value = "error";
  }
}

// This browser's own session ended, so the page it is on no longer belongs to anyone.
async function leaveSignedOut() {
  user.value = null;
  await navigateTo("/");
}

async function signOutDevice(session: AccountSession) {
  busyId.value = session.id;
  actionFailed.value = false;
  try {
    await $fetch(`/api/auth/sessions/${session.id}`, { method: "DELETE" });
    if (session.current) return await leaveSignedOut();
    sessions.value = sessions.value.filter((entry) => entry.id !== session.id);
  } catch {
    actionFailed.value = true;
  } finally {
    busyId.value = "";
  }
}

async function signOutEverywhere() {
  signingOutAll.value = true;
  actionFailed.value = false;
  try {
    await $fetch("/api/auth/logout-all", { method: "POST", body: {} });
    await leaveSignedOut();
  } catch {
    actionFailed.value = true;
    confirmAll.value = false;
  } finally {
    signingOutAll.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#101214]">
    <div class="flex items-start gap-3">
      <span class="tool-icon-tone tool-icon-tone-blue grid size-10 shrink-0 place-items-center rounded-xl"><MonitorSmartphone class="size-5" aria-hidden="true" /></span>
      <div class="min-w-0">
        <h3 class="text-sm font-semibold">{{ t("shared.account_sessions.title") }}</h3>
        <p class="mt-1 text-xs text-slate-500 dark:text-white/50">{{ t("shared.account_sessions.description") }}</p>
      </div>
    </div>

    <p v-if="status === 'loading'" role="status" class="mt-4 text-sm text-slate-500 dark:text-white/50">{{ t("shared.account_sessions.loading") }}</p>
    <p v-else-if="status === 'error'" role="alert" class="mt-4 text-sm text-red-600 dark:text-red-300">
      {{ t("shared.account_sessions.load_failed") }}
      <button type="button" class="font-semibold underline" @click="load">{{ t("shared.account_sessions.retry") }}</button>
    </p>
    <template v-else>
      <ul class="mt-4 divide-y divide-slate-200 dark:divide-white/10">
        <li v-for="session in sessions" :key="session.id" class="flex min-h-14 items-center justify-between gap-3 py-2">
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold">
              {{ session.deviceLabel || t("shared.account_sessions.unknown_device") }}
              <span v-if="session.current" class="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200">{{ t("shared.account_sessions.this_device") }}</span>
            </p>
            <p class="mt-0.5 truncate text-xs text-slate-500 dark:text-white/50">
              {{ PROVIDER_NAMES[session.provider] }} · {{ t("shared.account_sessions.last_active", { date: formatDate(session.lastSeenAt) }) }}
            </p>
          </div>
          <button
            v-if="!session.current"
            type="button"
            :disabled="Boolean(busyId)"
            class="min-h-11 shrink-0 rounded-xl border border-slate-200 px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:border-white/15"
            :aria-label="`${t('shared.account_sessions.sign_out_device')} · ${session.deviceLabel || t('shared.account_sessions.unknown_device')}`"
            @click="signOutDevice(session)"
          >
            {{ busyId === session.id ? t("shared.account_sessions.signing_out") : t("shared.account_sessions.sign_out_device") }}
          </button>
        </li>
      </ul>
      <p v-if="actionFailed" role="alert" class="mt-2 text-sm text-red-600 dark:text-red-300">{{ t("shared.account_sessions.action_failed") }}</p>
      <button
        type="button"
        class="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-500 dark:border-red-400/25 dark:text-red-300"
        @click="confirmAll = true"
      >
        <LogOut class="size-4" aria-hidden="true" />{{ t("shared.account_sessions.sign_out_everywhere") }}
      </button>
    </template>

    <ConfirmDialog
      :open="confirmAll"
      :title="t('shared.account_sessions.sign_out_everywhere_title')"
      :description="t('shared.account_sessions.sign_out_everywhere_description')"
      :confirm-label="t('shared.account_sessions.sign_out_everywhere')"
      :busy="signingOutAll"
      :busy-label="t('shared.account_sessions.signing_out')"
      @close="confirmAll = false"
      @confirm="signOutEverywhere"
    />
  </div>
</template>
