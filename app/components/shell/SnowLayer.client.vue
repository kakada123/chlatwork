<script setup lang="ts">
/** Quiet snowfall over the page. It never takes a click, and stops in hidden tabs and for reduced motion. */
const AREA_PER_FLAKE = 26_000;
const MAX_FLAKES = 55;
const FRAME_MS = 1000 / 30;

type Flake = { x: number; y: number; r: number; speed: number; sway: number; phase: number };

const canvas = ref<HTMLCanvasElement | null>(null);
const { isDark } = useColorMode();
let context: CanvasRenderingContext2D | null = null;
let flakes: Flake[] = [];
let frame = 0;
let last = 0;
let width = 0;
let height = 0;
let reduced: MediaQueryList | undefined;

function flake(y = Math.random() * height): Flake {
  const depth = Math.random();
  return { x: Math.random() * width, y, r: 1 + depth * 2, speed: 14 + depth * 26, sway: 6 + Math.random() * 14, phase: Math.random() * Math.PI * 2 };
}

function resize() {
  if (!canvas.value || !context) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.value.width = width * ratio;
  canvas.value.height = height * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const count = Math.min(MAX_FLAKES, Math.round(width * height / AREA_PER_FLAKE));
  flakes = Array.from({ length: count }, (_, index) => flakes[index] ?? flake());
}

function draw(now: number) {
  frame = requestAnimationFrame(draw);
  // Slow snow looks the same at half the frame rate and leaves the time to scrolling.
  if (!context || now - last < FRAME_MS) return;
  const seconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  context.clearRect(0, 0, width, height);
  context.fillStyle = isDark.value ? "#ffffff" : "#b3b3b3";
  for (const item of flakes) {
    item.y += item.speed * seconds;
    if (item.y > height + 4 || item.x > width) Object.assign(item, flake(-4));
    context.globalAlpha = 0.25 + item.r * 0.16;
    context.beginPath();
    context.arc(item.x + Math.sin(now / 1800 + item.phase) * item.sway, item.y, item.r, 0, Math.PI * 2);
    context.fill();
  }
}

function update() {
  cancelAnimationFrame(frame);
  context?.clearRect(0, 0, width, height);
  if (!document.hidden && !reduced?.matches) frame = requestAnimationFrame(draw);
}

// Nuxt shows a placeholder until a client-only component has mounted, so the canvas arrives after `onMounted`.
watch(canvas, (element) => {
  context = element?.getContext("2d") ?? null;
  resize();
  update();
}, { flush: "post" });
onMounted(() => {
  reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", update);
  reduced.addEventListener("change", update);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  window.removeEventListener("resize", resize);
  document.removeEventListener("visibilitychange", update);
  reduced?.removeEventListener("change", update);
});
</script>

<template>
  <canvas ref="canvas" class="snow-layer" aria-hidden="true" />
</template>

<style scoped>
.snow-layer { position: fixed; inset: 0; z-index: calc(var(--z-header) - 1); width: 100%; height: 100%; pointer-events: none; }
@media print { .snow-layer { display: none; } }
</style>
