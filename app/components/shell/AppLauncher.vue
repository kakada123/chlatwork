<script setup lang="ts">
import { BookOpen, LayoutGrid, X } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import IconTile from "~/components/icons/IconTile.vue";

const { t } = useAppI18n();
const { apps, hrefFor } = useAppCatalog();
const { recordOpen } = useRecentTools();
const { product } = useProductDomain();
const { anchor, close } = useShellOverlay();
const dialog = ref<HTMLDialogElement | null>(null);

onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="shell-dialog app-launcher"
      :style="{ '--launcher-left': `${anchor.left}px`, '--launcher-top': `${anchor.top}px` }"
      :aria-label="t('shared.home.apps_title')"
      @close="close"
      @click.self="dialog?.close()"
    >
      <div class="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div class="flex items-center justify-between gap-3 pl-2">
          <h2 class="text-lg font-semibold">{{ t("shared.home.apps_title") }}</h2>
          <button type="button" class="shell-icon-button" :aria-label="t('shared.apps.close')" @click="dialog?.close()">
            <X class="size-5" aria-hidden="true" />
          </button>
        </div>
        <ul class="app-launcher-grid mt-2 grid grid-cols-4 gap-1">
          <li v-for="(app, index) in apps" :key="app.key" :style="{ '--index': index }">
            <NuxtLink
              :to="hrefFor(app.path)"
              class="shell-pressable flex flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center hover:bg-[var(--app-color-hover)]"
              :aria-current="app.icon === product ? 'page' : undefined"
              @click="recordOpen(app.toolKey); dialog?.close()"
            >
              <IconTile :name="app.icon" app size="lg" />
              <span class="line-clamp-2 text-[13px] font-medium leading-snug">{{ app.name }}</span>
            </NuxtLink>
          </li>
        </ul>
        <div class="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--app-color-border)] pt-3">
          <NuxtLink :to="hrefFor('/tools')" class="shell-secondary-button" @click="dialog?.close()">
            <LayoutGrid class="size-4" aria-hidden="true" />{{ t("shared.components_tools_mobile_tools_directory.all_tools") }}
          </NuxtLink>
          <NuxtLink :to="hrefFor('/guides')" class="shell-secondary-button" @click="dialog?.close()">
            <BookOpen class="size-4" aria-hidden="true" />{{ t("shared.layouts_default.guides") }}
          </NuxtLink>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
