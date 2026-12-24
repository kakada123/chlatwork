<script setup lang="ts">
import { Search } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";

// Looks like a field but opens the shared search window, so every page searches the same way.
const { t } = useAppI18n();
const { open } = useShellOverlay();
</script>

<template>
  <button type="button" class="shell-search shell-pressable" aria-haspopup="dialog" @click="open('search')">
    <Search class="size-5 shrink-0 text-[var(--app-color-accent)]" aria-hidden="true" />
    <span class="sr-only">{{ t("shared.search_palette.title") }}</span>
    <span class="min-w-0 flex-1 truncate text-left text-[var(--app-color-muted-text)]">{{ t("shared.home.search_hint") }}</span>
    <kbd class="shell-search-key" aria-hidden="true">⌘ / Ctrl K</kbd>
  </button>
</template>
