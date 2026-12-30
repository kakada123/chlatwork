<script setup lang="ts">
// Load the game's own document so relative assets resolve outside the Nuxt router.
definePageMeta({
  middleware: () => navigateTo("/games/room-13/index.html", { external: true, replace: true }),
});
</script>

<template>
  <a href="/games/room-13/index.html">Room 13</a>
</template>
