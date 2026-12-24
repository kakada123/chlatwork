<script setup lang="ts">
const checked = defineModel<boolean>({ required: true });
defineProps<{ disabled?: boolean; indeterminate?: boolean }>();
</script>

<template>
  <!-- A real checkbox underneath keeps keyboard, form and screen reader behaviour. -->
  <label class="modern-checkbox">
    <input
      v-model="checked"
      type="checkbox"
      :disabled="disabled"
      :indeterminate="indeterminate"
    />
    <span><slot /></span>
  </label>
</template>

<style scoped>
.modern-checkbox {
  display: flex;
  width: fit-content;
  align-items: flex-start;
  gap: 0.6rem;
  min-height: 44px;
  padding: 0.65rem 0;
  line-height: 1.5rem;
  font-weight: 500;
  cursor: pointer;
}
.modern-checkbox:has(input:disabled) {
  opacity: 0.5;
  cursor: default;
}
input {
  appearance: none;
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  margin: 0.125rem 0 0;
  border: 1.5px solid var(--app-color-border-strong);
  border-radius: 0.4rem;
  background: var(--app-color-control-bg) center / 0.8rem no-repeat;
  cursor: inherit;
  transition:
    background-color 0.15s,
    border-color 0.15s;
}
.modern-checkbox:hover input:not(:disabled) {
  border-color: var(--app-color-accent);
}
input:checked {
  border-color: #2f54d9;
  background-color: #2f54d9;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2.5 6.3 5 8.7l4.5-5.2'/%3E%3C/svg%3E");
}
input:indeterminate {
  border-color: #2f54d9;
  background-color: #2f54d9;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' stroke='white' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M3 6h6'/%3E%3C/svg%3E");
}
input:focus-visible {
  outline: 2px solid var(--app-color-accent);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  input {
    transition: none;
  }
}
@media (forced-colors: active) {
  input {
    appearance: auto;
  }
}
</style>
