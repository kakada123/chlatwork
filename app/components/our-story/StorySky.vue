<script setup lang="ts">
const props = defineProps<{
  active: boolean;
  reduced: boolean;
  chapter: number;
  pointer: { x: number; y: number };
  celebration: number;
}>();

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const stars = Array.from({ length: 124 }, () => ({
  x: Math.random(),
  y: Math.random(),
  depth: Math.random(),
  phase: Math.random() * Math.PI * 2,
}));
// Pointer trails and tap hearts live in the page-wide particle layer; the sky keeps fireworks.
const bursts: { x: number; y: number; time: number }[] = [];
let context: CanvasRenderingContext2D | null | undefined;
let frame = 0;
let width = 0;
let height = 0;
let resizeObserver: ResizeObserver | undefined;
let compact = false;

function resize() {
  const surface = canvas.value;
  if (!surface || !context || !props.active || document.hidden) return;
  width = surface.clientWidth;
  height = surface.clientHeight;
  compact = width < 700;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2);
  surface.width = Math.round(width * pixelRatio);
  surface.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  draw(performance.now());
}

function draw(now: number) {
  if (!context) return;
  const ctx = context;
  ctx.clearRect(0, 0, width, height);
  const count = compact ? 64 : stars.length;
  const time = props.reduced ? 0 : now / 1000;
  const rain = props.chapter === 5 && props.celebration === 0 && !props.reduced;
  const { x: px, y: py } = props.reduced ? { x: 0, y: 0 } : props.pointer;

  for (const [index, star] of stars.entries()) {
    if (index >= count) break;
    // Project nearby particles with a stronger pointer displacement than faraway stars.
    const perspective = 1 / (1 + (1 - star.depth) * 0.36);
    const x = star.x * width - px * 24 * perspective;
    const y = star.y * height - py * 18 * perspective;
    const radius = 0.45 + star.depth * 1.1;
    ctx.fillStyle = index % 5 === 0 ? "#f6adca" : "#fff4e8";
    ctx.globalAlpha =
      0.16 + (Math.sin(time * (0.3 + star.depth) + star.phase) + 1) * 0.22;
    if (rain) {
      ctx.strokeStyle = "#b9a4e3";
      const drop = (y + time * (65 + star.depth * 130)) % height;
      ctx.beginPath();
      ctx.moveTo(x, drop);
      ctx.lineTo(x - 4, drop + 9 + star.depth * 10);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let index = bursts.length - 1; index >= 0; index -= 1) {
    const burst = bursts[index]!;
    const age = (now - burst.time) / 1550;
    if (age >= 1) {
      bursts.splice(index, 1);
      continue;
    }
    ctx.globalAlpha = (1 - age) * 0.9;
    ctx.fillStyle = "#ffd6e5";
    for (let spark = 0; spark < 24; spark += 1) {
      const angle = (spark * Math.PI) / 12;
      const radius = (45 + (spark % 4) * 14) * (1 - (1 - age) ** 3);
      ctx.beginPath();
      ctx.arc(
        burst.x + Math.cos(angle) * radius,
        burst.y + Math.sin(angle) * radius + age * age * 26,
        1.6,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function tick(now: number) {
  draw(now);
  frame = requestAnimationFrame(tick);
}

function sync() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (!props.active || document.hidden) {
    bursts.length = 0;
    // Release the pixel buffer of visited chapters while preserving their interactive state.
    const surface = canvas.value;
    if (surface) surface.width = surface.height = 1;
    return;
  }
  resize();
  if (!props.reduced) frame = requestAnimationFrame(tick);
}

watch(() => [props.active, props.reduced], sync);
watch(
  () => props.celebration,
  (value) => {
    if (!value || props.reduced || !props.active) return;
    const now = performance.now();
    for (const [x, y] of [
      [0.27, 0.47],
      [0.72, 0.3],
      [0.58, 0.64],
    ]) {
      bursts.push({ x: width * x!, y: height * y!, time: now });
    }
  },
);

onMounted(() => {
  context = canvas.value?.getContext("2d");
  if (!context || !canvas.value) return;
  document.addEventListener("visibilitychange", sync);
  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas.value);
  sync();
});

onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame);
  resizeObserver?.disconnect();
  document.removeEventListener("visibilitychange", sync);
});
</script>

<template>
  <canvas ref="canvas" class="story-sky" aria-hidden="true"></canvas>
</template>
