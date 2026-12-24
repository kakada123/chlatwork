<script setup lang="ts">
import { defineAsyncComponent } from "vue";

const loadPalette = () => import("~/components/shell/CommandPalette.vue");
const loadLauncher = () => import("~/components/shell/AppLauncher.vue");
const CommandPalette = defineAsyncComponent(loadPalette);
const AppLauncher = defineAsyncComponent(loadLauncher);

const { active, open, close } = useShellOverlay();
const route = useRoute();
const { product } = useProductDomain();

function handleShortcut(event: KeyboardEvent) {
  if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
  // Full-screen experiences without ChlatWork's header keep their own keyboard.
  if ((route.meta.blankCanvas === true && !product) || route.meta.momentEditor === true) return;
  event.preventDefault();
  if (active.value === "search") close();
  else open("search");
}

onMounted(() => window.addEventListener("keydown", handleShortcut));
onBeforeUnmount(() => window.removeEventListener("keydown", handleShortcut));
watch(() => route.fullPath, close);
// Fetch both once the page is idle, so the first tap opens immediately and iOS still allows the keyboard.
onNuxtReady(() => {
  void loadPalette().catch(() => undefined);
  void loadLauncher().catch(() => undefined);
});
</script>

<template>
  <ClientOnly>
    <CommandPalette v-if="active === 'search'" />
    <AppLauncher v-else-if="active === 'apps'" />
  </ClientOnly>
</template>
