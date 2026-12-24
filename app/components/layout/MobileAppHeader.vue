<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { ChevronLeft, Search } from "lucide-vue-next";

const { t } = useAppI18n();


const props = defineProps<{
  title: string;
  backTo: string;
  backAriaLabel?: string;
}>();

const emit = defineEmits<{
  search: [];
}>();
</script>

<template>
  <header class="app-bar sticky top-0 z-40 sm:hidden">
    <div class="app-bar-row">
      <NuxtLink
        :to="backTo"
        class="app-bar-button"
        :aria-label="props.backAriaLabel ?? t(&quot;shared.components_layout_mobile_app_header.go_back&quot;)"
      >
        <ChevronLeft class="size-6" aria-hidden="true" />
      </NuxtLink>

      <div class="min-w-0 flex-1">
        <p class="app-bar-title">{{ title }}</p>
      </div>

      <button
        type="button"
        class="app-bar-button"
        :aria-label="t(&quot;shared.components_layout_mobile_app_header.search_chlat_work&quot;)"
        @click="emit('search')"
      >
        <Search class="size-5" aria-hidden="true" />
      </button>
    </div>
  </header>
</template>
