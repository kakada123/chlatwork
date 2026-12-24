<script setup lang="ts">
import { ref } from "vue";
import { FileJson } from "lucide-vue-next";

defineProps<{ title: string; hint: string; accept?: string }>();
const emit = defineEmits<{ select: [file: File] }>();
const dragging = ref(false);

function choose(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Clearing lets the same file be opened again after an error.
  input.value = "";
  if (file) emit("select", file);
}
function drop(event: DragEvent) {
  dragging.value = false;
  const file = event.dataTransfer?.files[0];
  // A disabled fieldset stops clicks but not drops.
  const input = (event.currentTarget as HTMLElement).querySelector("input");
  if (file && !input?.matches(":disabled")) emit("select", file);
}
</script>

<template>
  <label
    class="modern-file"
    :class="{ 'is-dragging': dragging }"
    @dragover.prevent="dragging = true"
    @dragleave="dragging = false"
    @drop.prevent="drop"
  >
    <input type="file" class="sr-only" :accept="accept" @change="choose" />
    <span class="modern-file-icon" aria-hidden="true"
      ><FileJson :size="20"
    /></span>
    <span class="min-w-0">
      <span class="block font-semibold">{{ title }}</span>
      <span class="modern-file-hint">{{ hint }}</span>
    </span>
  </label>
</template>

<style scoped>
.modern-file {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  max-width: 26rem;
  padding: 0.75rem 0.9rem;
  border: 1.5px dashed var(--app-color-border-strong);
  border-radius: 0.875rem;
  cursor: pointer;
  transition:
    background-color 0.15s,
    border-color 0.15s;
}
.modern-file:hover,
.modern-file.is-dragging {
  border-color: var(--app-color-accent);
  background: var(--app-color-accent-soft);
}
.modern-file:has(input:focus-visible) {
  outline: 2px solid var(--app-color-accent);
  outline-offset: 2px;
}
.modern-file:has(input:disabled) {
  opacity: 0.5;
  cursor: default;
}
.modern-file-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 0.7rem;
  background: var(--app-color-accent-soft);
  color: var(--app-color-accent);
}
.modern-file-hint {
  display: block;
  color: var(--app-color-muted-text);
  font-size: 0.8125rem;
  font-weight: 400;
}
</style>
