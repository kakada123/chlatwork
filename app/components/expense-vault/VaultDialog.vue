<script setup lang="ts">
import { X } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";

const props = defineProps<{ title: string; description?: string; busy?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useAppI18n();
const dialog = ref<HTMLDialogElement | null>(null);
const titleId = useId();
let previouslyFocused: HTMLElement | null = null;
let previousOverflow = "";

function close() {
  if (!props.busy) emit("close");
}

onMounted(() => {
  previouslyFocused = document.activeElement as HTMLElement | null;
  previousOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";
  dialog.value?.showModal();
});
onBeforeUnmount(() => {
  dialog.value?.close();
  document.documentElement.style.overflow = previousOverflow;
  previouslyFocused?.focus({ preventScroll: true });
});
</script>

<template>
  <Teleport to="body">
    <!-- No click-outside close: one stray tap must not discard a recovery key being written down. -->
    <dialog
      ref="dialog"
      :aria-labelledby="titleId"
      aria-modal="true"
      class="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-slate-950 backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm dark:text-white"
      @cancel.prevent="close"
    >
      <div class="flex h-full items-end sm:items-center sm:justify-center sm:p-4">
        <div
          class="max-h-full w-full overflow-y-auto rounded-t-[2rem] border border-slate-200 bg-white px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 shadow-2xl dark:border-white/15 dark:bg-[#101214] sm:max-w-xl sm:rounded-3xl sm:p-6"
        >
          <div class="mb-5 flex items-start justify-between gap-4">
            <div class="min-w-0">
              <h2 :id="titleId" class="text-2xl font-semibold">{{ title }}</h2>
              <p v-if="description" class="mt-1 text-sm leading-6 text-slate-500 dark:text-white/55">
                {{ description }}
              </p>
            </div>
            <button
              type="button"
              :disabled="busy"
              :aria-label="t('tools.expenseVault.close')"
              class="grid size-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-white/50 dark:hover:bg-white/10"
              @click="close"
            >
              <X class="size-5" aria-hidden="true" />
            </button>
          </div>
          <slot />
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
