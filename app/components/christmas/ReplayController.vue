<template>
  <Transition name="replay">
    <button v-if="ready" type="button" class="replay" aria-label="Watch again" @click="$emit('replay')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4h4" /></svg>
    </button>
  </Transition>
</template>

<script setup lang="ts">
defineProps<{ ready: boolean }>();
defineEmits<{ replay: [] }>();
</script>

<style scoped>
.replay {
  position: absolute;
  z-index: 3;
  right: calc(max(env(safe-area-inset-right), 8px) + 4px);
  bottom: calc(max(env(safe-area-inset-bottom), 8px) + 4px);
  display: grid;
  width: 44px;
  height: 44px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: rgb(6 11 34 / 30%);
  color: #ffe4b0;
  cursor: pointer;
  opacity: .72;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.replay:hover, .replay:focus-visible { opacity: 1; }
.replay:focus-visible { outline: 2px solid #ffe0a3; outline-offset: 2px; }
.replay svg { width: 19px; height: 19px; fill: none; stroke: currentcolor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.replay-enter-active { transition: opacity 1.6s ease; }
.replay-enter-from { opacity: 0; }
</style>
