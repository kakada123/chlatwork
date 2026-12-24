<script setup lang="ts">
/**
 * Decorative pointer effects for mouse users: a soft halo, a trailing ring, light on the card under the
 * pointer, and a slight pull on main actions. The native cursor always stays visible.
 * Everything is written straight to the DOM from one animation frame, so moving the mouse never re-renders Vue,
 * and the frame loop stops as soon as the ring has caught up.
 */
const route = useRoute();
const { active: shellOverlay } = useShellOverlay();
const ring = ref<HTMLElement | null>(null);
const halo = ref<HTMLElement | null>(null);

const TEXT_TARGETS = "input:not([type=button], [type=submit], [type=reset], [type=checkbox], [type=radio], [type=range], [type=color], [type=file]), textarea, select, [contenteditable=true], canvas, iframe, video";
const ACTION_TARGETS = "a, button, summary, label, [role=button], [role=tab], [role=option]";
/** Work screens keep only the card light; a ring following long forms and tables would distract. */
const QUIET_ROUTES = ["/admin", "/account", "/tasks", "/prephub", "/moments", "/creator/", "/bot", "/tools/expense-tracker", "/tools/roster"];
const MAGNET_PULL = 0.18;
const MAGNET_LIMIT = 6;
const MIN_CARD_HEIGHT = 64;

const ringEnabled = computed(() => !QUIET_ROUTES.some((path) => route.path.startsWith(path)));

let frame = 0;
let pointerX = 0;
let pointerY = 0;
let ringX = 0;
let ringY = 0;
let haloX = 0;
let haloY = 0;
let visible = false;
let card: HTMLElement | null = null;
let magnet: HTMLElement | null = null;

function show(next: boolean) {
  if (visible === next) return;
  visible = next;
  if (next) { ringX = haloX = pointerX; ringY = haloY = pointerY; }
  for (const element of [ring.value, halo.value]) element?.toggleAttribute("data-visible", next);
}

function draw() {
  frame = 0;
  ringX += (pointerX - ringX) * 0.24;
  ringY += (pointerY - ringY) * 0.24;
  haloX += (pointerX - haloX) * 0.12;
  haloY += (pointerY - haloY) * 0.12;
  if (ring.value) ring.value.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
  if (halo.value) halo.value.style.transform = `translate3d(${haloX}px, ${haloY}px, 0)`;
  if (Math.abs(pointerX - haloX) + Math.abs(pointerY - haloY) > 0.4) schedule();
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(draw);
}

function releaseCard() {
  card?.removeAttribute("data-spotlight");
  card = null;
}
function releaseMagnet() {
  magnet?.style.removeProperty("translate");
  magnet = null;
}

/** Cards are recognised by how they look, so every page gets the same light without extra markup. */
function findCard(target: Element) {
  const candidate = target.closest<HTMLElement>("a, article, li > button");
  if (!candidate || candidate.offsetHeight < MIN_CARD_HEIGHT) return null;
  if (candidate === card) return card;
  const style = getComputedStyle(candidate);
  return style.borderTopWidth !== "0px" && style.backgroundImage === "none" ? candidate : null;
}

function onOver(event: PointerEvent) {
  if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
  const nextCard = findCard(event.target);
  if (nextCard !== card) {
    releaseCard();
    card = nextCard;
    card?.setAttribute("data-spotlight", "");
  }
  const nextMagnet = event.target.closest<HTMLElement>("[data-magnetic]");
  if (nextMagnet !== magnet) {
    releaseMagnet();
    magnet = nextMagnet;
  }
  show(ringEnabled.value && !event.target.closest(`${TEXT_TARGETS}, dialog, [aria-modal=true]`));
  ring.value?.toggleAttribute("data-active", Boolean(event.target.closest(ACTION_TARGETS)));
}

function onMove(event: PointerEvent) {
  if (event.pointerType !== "mouse") return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (card) {
    const bounds = card.getBoundingClientRect();
    card.style.setProperty("--spot-x", `${pointerX - bounds.left}px`);
    card.style.setProperty("--spot-y", `${pointerY - bounds.top}px`);
  }
  if (magnet) {
    const bounds = magnet.getBoundingClientRect();
    const pull = (distance: number) => Math.max(-MAGNET_LIMIT, Math.min(MAGNET_LIMIT, distance * MAGNET_PULL));
    magnet.style.translate = `${pull(pointerX - bounds.left - bounds.width / 2)}px ${pull(pointerY - bounds.top - bounds.height / 2)}px`;
  }
  if (visible) schedule();
}
const press = () => ring.value?.setAttribute("data-pressed", "");
const release = () => ring.value?.removeAttribute("data-pressed");
function leave() {
  show(false);
  releaseCard();
  releaseMagnet();
}

onMounted(() => {
  document.addEventListener("pointerover", onOver, { passive: true });
  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerdown", press, { passive: true });
  document.addEventListener("pointerup", release, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
});
// Dialogs open above this layer, so a ring left behind would look stuck.
watch([() => route.path, shellOverlay], leave);
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  leave();
  document.removeEventListener("pointerover", onOver);
  document.removeEventListener("pointermove", onMove);
  document.removeEventListener("pointerdown", press);
  document.removeEventListener("pointerup", release);
  document.documentElement.removeEventListener("pointerleave", leave);
});
</script>

<template>
  <div class="cursor-layer" aria-hidden="true">
    <div ref="halo" class="cursor-halo" />
    <div ref="ring" class="cursor-ring"><span /></div>
  </div>
</template>

<style scoped>
.cursor-layer { position: fixed; inset: 0; z-index: var(--z-cursor); overflow: hidden; pointer-events: none; contain: strict; }
.cursor-halo, .cursor-ring { position: absolute; left: 0; top: 0; opacity: 0; transition: opacity var(--motion-component) ease; }
.cursor-halo[data-visible], .cursor-ring[data-visible] { opacity: 1; }
.cursor-halo { width: 22rem; height: 22rem; margin: -11rem; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--app-color-accent) 7%, transparent), transparent 65%); }
.cursor-ring span { display: block; width: 1.75rem; height: 1.75rem; margin: -0.875rem; border: 1.5px solid color-mix(in srgb, var(--app-color-accent) 45%, transparent); border-radius: 50%; transition: transform var(--motion-component) var(--ease-out), background-color var(--motion-component) ease; }
.cursor-ring[data-active] span { transform: scale(1.5); background: color-mix(in srgb, var(--app-color-accent) 8%, transparent); }
.cursor-ring[data-pressed] span { transform: scale(0.8); }
</style>
