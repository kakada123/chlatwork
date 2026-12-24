<script setup lang="ts">
const { product: domainProduct } = useProductDomain();
</script>
<template>
  <div
    class="min-h-[calc(100dvh-var(--product-header-height,0px))] bg-[var(--app-color-page-bg)] text-slate-950 dark:bg-black dark:text-white"
  >
    <LayoutAppHeader v-if="!domainProduct" />
    <LayoutProductNavigation v-if="!domainProduct" product="tasks" class="sm:hidden" />
    <slot />
  </div>
</template>
