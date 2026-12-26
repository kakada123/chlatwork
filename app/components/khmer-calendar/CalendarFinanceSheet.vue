<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from "vue";
import { X } from "lucide-vue-next";

defineProps<{ title: string; closeLabel: string }>();
const emit = defineEmits<{ close: [] }>();

const dialog = ref<HTMLDialogElement | null>(null);
const titleId = useId();
let previousOverflow = "";

onMounted(() => {
  // A modal dialog sits in the top layer, so it also shows above a fullscreen calendar.
  dialog.value?.showModal();
  previousOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";
});
onBeforeUnmount(() => {
  document.documentElement.style.overflow = previousOverflow;
  dialog.value?.close();
});
</script>

<template>
  <dialog
    ref="dialog"
    class="finance-sheet"
    :aria-labelledby="titleId"
    @cancel.prevent="emit('close')"
    @click.self="emit('close')"
  >
    <div class="finance-sheet-panel">
      <div class="finance-sheet-grip" aria-hidden="true" />
      <header>
        <h3 :id="titleId">{{ title }}</h3>
        <button type="button" :aria-label="closeLabel" @click="emit('close')">
          <X :size="18" aria-hidden="true" />
        </button>
      </header>
      <!-- Menus opened inside must be descendants of this dialog to appear above it. -->
      <slot :container="dialog" />
    </div>
  </dialog>
</template>

<style scoped>
.finance-sheet {
  position: fixed;
  inset: auto 0 0;
  width: 100%;
  max-width: 560px;
  max-height: 86dvh;
  margin: 0 auto;
  padding: 0;
  border: 1px solid var(--grid-line, #dde1e6);
  border-bottom: 0;
  border-radius: 18px 18px 0 0;
  background: var(--paper, #fff);
  color: var(--ink, #202124);
  overflow: hidden;
}
.finance-sheet::backdrop {
  background: rgb(15 23 42 / 0.5);
}
.finance-sheet-panel {
  display: grid;
  gap: 10px;
  max-height: 86dvh;
  padding: 8px 16px calc(18px + env(safe-area-inset-bottom));
  overflow-y: auto;
  overscroll-behavior: contain;
}
.finance-sheet-grip {
  justify-self: center;
  width: 40px;
  height: 5px;
  border-radius: 999px;
  background: var(--grid-line, #dde1e6);
}
.finance-sheet header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.finance-sheet h3 {
  min-width: 0;
  font-size: 16px;
  font-weight: 650;
}
.finance-sheet header button {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-right: -10px;
  border-radius: 10px;
  color: var(--muted, #565960);
}
@media (prefers-reduced-motion: no-preference) {
  .finance-sheet[open] .finance-sheet-panel {
    animation: finance-sheet-in 220ms ease-out;
  }
}
@keyframes finance-sheet-in {
  from {
    opacity: 0;
    transform: translateY(24px);
  }
}
</style>
