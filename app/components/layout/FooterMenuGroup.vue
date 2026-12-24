<script setup lang="ts">
type FooterMenuItem = {
  label: string;
  to?: string;
  href?: string;
  action?: string;
};

defineProps<{
  title: string;
  ariaLabel: string;
  items: FooterMenuItem[];
}>();

const emit = defineEmits<{
  action: [action: string];
}>();

const { isKhmer } = useLanguage();
</script>

<template>
  <nav class="space-y-3" :aria-label="ariaLabel">
    <!-- Khmer headings need natural spacing to keep their glyph clusters readable. -->
    <p
      class="text-xs font-semibold text-[var(--app-color-text)]"
      :class="isKhmer ? 'tracking-normal' : 'tracking-[0.01em]'"
    >
      {{ title }}
    </p>
    <div class="flex flex-col items-start gap-0.5 text-sm text-[var(--app-color-muted-text)]">
      <template v-for="item in items" :key="item.label">
        <button
          v-if="item.action"
          type="button"
          class="footer-link"
          @click="emit('action', item.action)"
        >
          {{ item.label }}
        </button>
        <a
          v-else-if="item.href"
          :href="item.href"
          class="footer-link"
        >
          {{ item.label }}
        </a>
        <NuxtLink
          v-else
          :to="item.to"
          class="footer-link"
        >
          {{ item.label }}
        </NuxtLink>
      </template>
    </div>
  </nav>
</template>
