<script setup lang="ts">
import type { NuxtError } from "#app";
import { useAppI18n } from "~/composables/useAppI18n";
import AnimatedToolIcon from "~/components/animated-icons/AnimatedToolIcon.vue";

const props = defineProps<{ error: NuxtError }>();

const { t } = useAppI18n();
const { isKhmer } = useLanguage();
const { open } = useShellOverlay();
const notFound = computed(() => props.error?.statusCode === 404);
const title = computed(() => t(notFound.value ? "shared.error.not_found_title" : "shared.error.problem_title"));

useColorMode();
useHead(() => ({
  title: `${title.value} · ChlatWork`,
  htmlAttrs: { lang: isKhmer.value ? "km" : "en", "data-locale": isKhmer.value ? "km" : "en", "data-khmer-font": "google-sans" },
  meta: [{ name: "robots", content: "noindex" }],
}));

const retry = () => window.location.reload();
const goHome = () => clearError({ redirect: "/" });
</script>

<template>
  <NuxtLayout name="default">
    <section class="mx-auto flex max-w-lg flex-col items-center py-8 text-center sm:py-12">
      <AnimatedToolIcon name="chlatwork-link" :size="176" state="error" />
      <p class="mt-6 text-sm font-semibold tabular-nums text-[var(--app-color-muted-text)]">{{ error?.statusCode ?? 500 }}</p>
      <h1 class="mt-1">{{ title }}</h1>
      <p class="mt-3 text-[var(--app-color-muted-text)]">{{ t(notFound ? "shared.error.not_found_text" : "shared.error.problem_text") }}</p>
      <div class="mt-7 flex flex-wrap justify-center gap-3">
        <button type="button" class="ui-button-primary" data-magnetic @click="goHome">{{ t("shared.error.go_home") }}</button>
        <button v-if="notFound" type="button" class="shell-secondary-button" @click="open('search')">{{ t("shared.search_palette.title") }}</button>
        <button v-else type="button" class="shell-secondary-button" @click="retry">{{ t("shared.common.try_again") }}</button>
      </div>
    </section>
  </NuxtLayout>
  <ShellOverlays />
</template>
