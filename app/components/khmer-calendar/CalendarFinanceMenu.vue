<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, type Component } from "vue";
import { placeFloatingMenu } from "~/lib/calendar-finance";

export type CalendarFinanceMenuItem = {
  id: string;
  label: string;
  icon: Component;
  /** Rendered as a real link, so it can also be opened in a new tab. */
  href?: string;
  tone?: "income" | "expense" | "danger";
  /** Starts a new group with a divider above this item. */
  divided?: boolean;
};

const props = defineProps<{
  items: CalendarFinanceMenuItem[];
  /** Viewport coordinates of the pointer, or of the control that opened the menu. */
  anchor: { x: number; y: number };
  label: string;
  /** Native fullscreen and modal sheets only show their own descendants. */
  teleportTo?: HTMLElement | null;
}>();
const emit = defineEmits<{ select: [id: string]; close: [] }>();

const menu = ref<HTMLElement | null>(null);
const position = ref<{ left: number; top: number } | null>(null);
let opener: HTMLElement | null = null;
let restoreFocus = true;
let openedAt = 0;
// Bringing the opening control into view scrolls first and reports it a frame later.
const SETTLE_MS = 250;

function controls() {
  return Array.from(
    menu.value?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [],
  );
}
function focusItem(index: number) {
  const items = controls();
  items[(index + items.length) % items.length]?.focus();
}
function handleKey(event: KeyboardEvent) {
  const index = controls().indexOf(document.activeElement as HTMLElement);
  const moves: Record<string, () => void> = {
    ArrowDown: () => focusItem(index + 1),
    ArrowUp: () => focusItem(index < 0 ? -1 : index - 1),
    Home: () => focusItem(0),
    End: () => focusItem(-1),
    Escape: () => emit("close"),
    // Leaving with Tab would strand an open menu behind the focus.
    Tab: () => emit("close"),
  };
  const move = moves[event.key];
  if (!move) return;
  event.preventDefault();
  event.stopPropagation();
  move();
}
function choose(item: CalendarFinanceMenuItem) {
  // The chosen action decides where focus goes next, usually into the dialog it opens.
  restoreFocus = false;
  emit("select", item.id);
}
function closeFromOutside(event: Event) {
  if (menu.value?.contains(event.target as Node | null)) return;
  // A pointer elsewhere already says where the user is going; do not pull focus back.
  if (event.type === "pointerdown") restoreFocus = false;
  emit("close");
}
function closeOnScroll(event: Event) {
  if (performance.now() - openedAt > SETTLE_MS) closeFromOutside(event);
}
const close = () => emit("close");

onMounted(async () => {
  opener = document.activeElement as HTMLElement | null;
  openedAt = performance.now();
  await nextTick();
  if (!menu.value) return;
  const { width, height } = menu.value.getBoundingClientRect();
  position.value = placeFloatingMenu(
    props.anchor,
    { width, height },
    { width: window.innerWidth, height: window.innerHeight },
  );
  // The menu is hidden until it has a position, and a hidden element cannot take focus.
  await nextTick();
  focusItem(0);
  document.addEventListener("pointerdown", closeFromOutside, true);
  document.addEventListener("contextmenu", closeFromOutside, true);
  // The menu is pinned to the viewport, so it would drift away from its date on scroll.
  window.addEventListener("scroll", closeOnScroll, true);
  window.addEventListener("resize", close);
  window.addEventListener("blur", close);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", closeFromOutside, true);
  document.removeEventListener("contextmenu", closeFromOutside, true);
  window.removeEventListener("scroll", closeOnScroll, true);
  window.removeEventListener("resize", close);
  window.removeEventListener("blur", close);
  if (restoreFocus && opener?.isConnected) opener.focus({ preventScroll: true });
});
</script>

<template>
  <Teleport :to="teleportTo || 'body'">
    <div
      ref="menu"
      class="finance-menu"
      role="menu"
      :aria-label="label"
      :style="
        position
          ? { left: `${position.left}px`, top: `${position.top}px` }
          : { left: '0', top: '0', visibility: 'hidden' }
      "
      @keydown="handleKey"
      @contextmenu.prevent
    >
      <template v-for="item in items" :key="item.id">
        <hr v-if="item.divided" role="separator" />
        <component
          :is="item.href ? 'a' : 'button'"
          :href="item.href"
          :type="item.href ? undefined : 'button'"
          role="menuitem"
          tabindex="-1"
          class="finance-menu-item"
          :class="item.tone && `is-${item.tone}`"
          @click="choose(item)"
        >
          <component :is="item.icon" :size="16" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </component>
      </template>
    </div>
  </Teleport>
</template>

<style scoped>
.finance-menu {
  --menu-paper: #fff;
  --menu-ink: #202124;
  --menu-line: #dde1e6;
  --menu-hover: #f3f4f6;
  --menu-income: #0f7257;
  --menu-expense: #c9274a;
  position: fixed;
  z-index: 130;
  min-width: 212px;
  max-width: calc(100vw - 16px);
  padding: 5px;
  border: 1px solid var(--menu-line);
  border-radius: 12px;
  background: var(--menu-paper);
  color: var(--menu-ink);
  box-shadow: 0 12px 32px rgb(15 23 42 / 0.16);
  font-size: 13px;
  line-height: 1.6;
  user-select: none;
}
.dark .finance-menu {
  --menu-paper: #2a2b30;
  --menu-ink: #f5f5f7;
  --menu-line: #45474e;
  --menu-hover: #36373d;
  --menu-income: #5ed6b3;
  --menu-expense: #ff7d91;
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
}
.finance-menu hr {
  margin: 4px 6px;
  border: 0;
  border-top: 1px solid var(--menu-line);
}
.finance-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 36px;
  padding: 5px 10px;
  border-radius: 8px;
  color: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.finance-menu-item:hover,
.finance-menu-item:focus-visible {
  background: var(--menu-hover);
  outline: none;
}
.finance-menu-item svg {
  flex-shrink: 0;
  opacity: 0.8;
}
.finance-menu-item.is-income svg {
  color: var(--menu-income);
  opacity: 1;
}
.finance-menu-item.is-expense svg,
.finance-menu-item.is-danger {
  color: var(--menu-expense);
  opacity: 1;
}
@media (pointer: coarse) {
  .finance-menu-item {
    min-height: 44px;
  }
}
</style>
