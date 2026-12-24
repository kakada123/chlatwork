<script setup lang="ts">
import { ChevronRight } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import AnimatedToolIcon from "~/components/animated-icons/AnimatedToolIcon.vue";
import ToolFavoriteButton from "~/components/tools/ToolFavoriteButton.vue";
import { TOOL_DIRECTORY_CATEGORIES } from "~/data/tool-categories";
import { arriveAt } from "~/lib/chlat/flight";

const props = defineProps<{ toolKey: string; toolName: string; showTrail: boolean }>();

const { t } = useAppI18n();
const activity = useToolActivity();
const mascot = ref<{ $el: HTMLElement } | null>(null);
// These pages start with a full-width stage, so there is no empty corner to stand in.
const compact = computed(() => props.toolKey === "lucky-draw" || props.toolKey === "kla-klok");
const { copy, localizeDirectoryCategory } = useLanguage();
const category = computed(() => {
  const match = TOOL_DIRECTORY_CATEGORIES.find((item) => item.toolKeys.includes(props.toolKey));
  return match ? localizeDirectoryCategory(match) : null;
});

onMounted(() => { if (mascot.value) arriveAt(props.toolKey, mascot.value.$el); });
</script>

<template>
  <div class="tool-bar mb-4 flex items-center gap-3" :class="{ 'tool-bar-roomy': !compact }" :aria-label="t('shared.layouts_default.tool_actions')" role="group">
    <div class="flex min-w-0 flex-1 items-center gap-3">
      <nav v-if="showTrail" class="flex min-w-0 items-center gap-1 text-sm text-[var(--app-color-muted-text)]" aria-label="Breadcrumb">
        <NuxtLink to="/tools" class="trail-link">{{ copy.nav.tools }}</NuxtLink>
        <template v-if="category">
          <ChevronRight class="size-4 shrink-0 opacity-60" aria-hidden="true" />
          <NuxtLink :to="category.path" class="trail-link truncate">{{ category.shortTitle }}</NuxtLink>
        </template>
      </nav>
    </div>
    <ToolFavoriteButton :tool-key="toolKey" :tool-name="toolName" show-label />
    <AnimatedToolIcon ref="mascot" class="tool-bar-chlat" :name="toolKey" :state="activity" />
  </div>
</template>

<style scoped>
.tool-bar-chlat { --chlat-size: 4.5rem; order: -1; margin-block: -0.5rem; }
/* The character is taller than the bar: it borrows the empty corner beside the page title, not extra height. */
@media (min-width: 1024px) {
    .tool-bar-roomy .tool-bar-chlat { --chlat-size: 8.5rem; order: 0; margin-block: -1.25rem -4.5rem; }
}
.trail-link { display: inline-flex; min-height: 2.75rem; align-items: center; border-radius: 0.5rem; padding-inline: 0.25rem; }
.trail-link:hover { color: var(--app-color-text); }
.trail-link.truncate { display: block; line-height: 2.75rem; }
</style>
