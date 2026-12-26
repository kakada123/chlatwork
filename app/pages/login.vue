<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { useLanguage } from "~/composables/useLanguage";

const { t } = useAppI18n();
definePageMeta({ middleware: "guest" });

const { isKhmer } = useLanguage();

useSeoMeta({
  title: computed(() => t("shared.pages_login.login_chlat_work")),
  robots: "noindex, nofollow",
});

const route = useRoute();
const { continueTo } = useSingleSignOn();
// Set by this host's sign-in callback when the central sign-in could not be completed.
const errorMessage = ref(route.query.sso === "failed" ? t("shared.pages_login.sign_in_could_not_be_completed") : "");

</script>

<template>
  <div class="flex items-start justify-center py-4 sm:min-h-[60vh] sm:items-center">
    <section class="w-full max-w-md rounded-3xl border border-black/10 bg-white p-6 shadow-xl dark:border-white/15 dark:bg-neutral-950 sm:p-8">
      <NuxtLink to="/" class="text-sm font-semibold text-sky-600 dark:text-cyan-300">ChlatWork</NuxtLink>
      <h1 class="mt-4 text-3xl font-semibold">
        {{ t("shared.pages_login.welcome_to_chlat_work") }}
      </h1>
      <p class="mt-2 text-sm text-gray-600 dark:text-gray-400">
        {{ t("shared.pages_login.continue_securely_with_google_or_telegram") }}
      </p>

      <p v-if="errorMessage" role="alert" class="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">{{ errorMessage }}</p>

      <AuthSocialAuthButtons auto-redirect @success="continueTo(route.query.redirect)" @error="errorMessage = $event" />
    </section>
  </div>
</template>
