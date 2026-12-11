<script setup lang="ts">
import type {
  StoryBurstOptions,
  StoryParticleKind,
} from "~/composables/useStoryMotion";

const props = defineProps<{ reduced: boolean; fine: boolean }>();

type Shape = "heart" | "spark" | "petal" | "ring";
type Particle = {
  shape: Shape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  angle: number;
  spin: number;
  gravity: number;
  drag: number;
  color: string;
  alpha: number;
};
type Drifter = { x: number; y: number; vx: number; vy: number; size: number; phase: number };

const ROSE = "#e887ab";
const BLUSH = "#ffd6e5";
const CREAM = "#fff4e8";
const LAVENDER = "#b9a4e3";
const GOLD = "#f6c177";
const PALETTE = [ROSE, BLUSH, CREAM, LAVENDER, GOLD];

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const particles: Particle[] = [];
const drifters: Drifter[] = [];
const pointer = { x: -1e4, y: -1e4, at: 0 };
let context: CanvasRenderingContext2D | null = null;
let heart: Path2D | undefined;
let spark: Path2D | undefined;
let frame = 0;
let previous = 0;
let lastTrail = 0;
let width = 0;
let height = 0;
let compact = false;

const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]!;

function limit() {
  return compact ? 90 : 220;
}

function add(particle: Omit<Particle, "age" | "angle"> & { angle?: number }) {
  if (particles.length >= limit()) particles.shift();
  particles.push({ age: 0, angle: 0, ...particle });
}

function burst(
  x: number,
  y: number,
  kind: StoryParticleKind = "hearts",
  count = 12,
  options: StoryBurstOptions = {},
) {
  if (props.reduced || !context) return;
  // Phones get fewer, slightly larger particles: the same feeling for a fraction of the work.
  const total = Math.max(1, Math.round(count * (compact ? 0.55 : 1)));
  const spread = ((options.spread ?? 360) * Math.PI) / 180;
  const direction = ((options.angle ?? -90) * Math.PI) / 180;
  const radial = options.angle === undefined;
  const power = options.speed ?? 1;
  for (let index = 0; index < total; index += 1) {
    const angle = radial
      ? (index / total) * Math.PI * 2 + random(-0.3, 0.3)
      : direction + random(-spread / 2, spread / 2);
    const shape: Shape =
      kind === "hearts"
        ? index % 4 === 3
          ? "spark"
          : "heart"
        : kind === "sparkles"
          ? "spark"
          : kind === "petals"
            ? "petal"
            : pick<Shape>(["heart", "spark", "petal"]);
    const speed =
      random(kind === "sparkles" ? 1.4 : 2.2, kind === "petals" ? 3.6 : 5.6) * power;
    add({
      shape,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (kind === "hearts" ? 1.4 : 0),
      life: random(kind === "petals" ? 1700 : 850, kind === "petals" ? 2600 : 1450),
      size:
        shape === "spark"
          ? random(3, 6)
          : shape === "petal"
            ? random(4.5, 7.5)
            : random(6, compact ? 13 : 12),
      spin: random(-0.08, 0.08),
      gravity: kind === "sparkles" ? 0 : kind === "petals" ? 0.035 : 0.07,
      drag: kind === "sparkles" ? 0.92 : 0.965,
      color:
        kind === "confetti"
          ? pick(PALETTE)
          : kind === "sparkles"
            ? pick([BLUSH, CREAM, GOLD])
            : kind === "petals"
              ? pick([ROSE, BLUSH, "#f4a6bd"])
              : pick([ROSE, BLUSH, ROSE, CREAM]),
      alpha: shape === "spark" ? 1 : 0.92,
    });
  }
  start();
}

/** A heart-shaped ripple that answers every button press. */
function ripple(x: number, y: number) {
  if (props.reduced || !context) return;
  add({
    shape: "ring",
    x,
    y,
    vx: 0,
    vy: 0,
    life: 620,
    size: 18,
    spin: 0,
    gravity: 0,
    drag: 1,
    color: BLUSH,
    alpha: 0.85,
  });
  start();
}

function trail(event: PointerEvent) {
  if (event.pointerType !== "mouse") return;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.at = performance.now();
  if (props.reduced || !props.fine || pointer.at - lastTrail < 48) {
    start();
    return;
  }
  lastTrail = pointer.at;
  const heartTurn = Math.random() < 0.38;
  add({
    shape: heartTurn ? "heart" : "spark",
    x: event.clientX + random(-6, 6),
    y: event.clientY + random(-4, 8),
    vx: random(-0.35, 0.35),
    vy: random(-0.9, -0.35),
    life: random(620, 900),
    size: heartTurn ? random(4, 6.5) : random(2.2, 3.6),
    spin: random(-0.04, 0.04),
    gravity: -0.004,
    drag: 0.985,
    color: heartTurn ? pick([ROSE, BLUSH]) : pick([CREAM, BLUSH, GOLD]),
    alpha: heartTurn ? 0.7 : 0.85,
  });
  start();
}

function seedDrifters() {
  drifters.length = 0;
  if (props.reduced || !props.fine || !width) return;
  for (let index = 0; index < 7; index += 1) {
    drifters.push({
      x: random(0, width),
      y: random(0, height),
      vx: random(-0.25, 0.25),
      vy: random(-0.25, 0.1),
      size: random(4.5, 8.5),
      phase: random(0, Math.PI * 2),
    });
  }
}

function resize() {
  const surface = canvas.value;
  if (!surface || !context) return;
  width = window.innerWidth;
  height = window.innerHeight;
  compact = width < 760 || !props.fine;
  const ratio = Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2);
  surface.width = Math.round(width * ratio);
  surface.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (!drifters.length) seedDrifters();
  start();
}

function drawShape(ctx: CanvasRenderingContext2D, particle: Particle, scale: number) {
  ctx.translate(particle.x, particle.y);
  ctx.rotate(particle.angle);
  if (particle.shape === "petal") {
    ctx.beginPath();
    ctx.ellipse(0, 0, particle.size * 0.52 * scale, particle.size * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.scale(particle.size * scale, particle.size * scale);
  if (particle.shape === "ring") {
    ctx.lineWidth = 0.09;
    ctx.stroke(heart!);
  } else ctx.fill(particle.shape === "heart" ? heart! : spark!);
}

function tick(now: number) {
  const ctx = context;
  if (!ctx) return;
  // Normalize to 60 FPS so motion feels identical on 120 Hz screens.
  const step = Math.min(3, (now - previous) / 16.67 || 1);
  const elapsed = Math.min(50, now - previous || 16.67);
  previous = now;
  ctx.clearRect(0, 0, width, height);

  const chasing = now - pointer.at < 2600;
  for (const drifter of drifters) {
    drifter.phase += 0.012 * step;
    drifter.vx += Math.sin(drifter.phase) * 0.006 * step;
    drifter.vy += Math.cos(drifter.phase * 0.8) * 0.004 * step;
    if (chasing) {
      const dx = pointer.x - drifter.x;
      const dy = pointer.y - drifter.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < 300) {
        // Drift toward the cursor, then keep a polite distance instead of covering it.
        const pull = distance < 46 ? -0.05 : 0.018 * (1 - distance / 300);
        drifter.vx += (dx / distance) * pull * step;
        drifter.vy += (dy / distance) * pull * step;
      }
    }
    drifter.vx *= 0.975;
    drifter.vy *= 0.975;
    drifter.x = (drifter.x + drifter.vx * step + width + 40) % (width + 40);
    drifter.y = (drifter.y + drifter.vy * step + height + 40) % (height + 40);
    ctx.save();
    ctx.globalAlpha = 0.2 + (Math.sin(drifter.phase * 2) + 1) * 0.07;
    ctx.fillStyle = ROSE;
    ctx.translate(drifter.x - 20, drifter.y - 20);
    ctx.scale(drifter.size, drifter.size);
    ctx.fill(heart!);
    ctx.restore();
  }

  for (let index = particles.length - 1; index >= 0; index -= 1) {
    const particle = particles[index]!;
    particle.age += elapsed;
    const progress = particle.age / particle.life;
    if (progress >= 1) {
      particles.splice(index, 1);
      continue;
    }
    particle.vx *= particle.drag ** step;
    particle.vy = particle.vy * particle.drag ** step + particle.gravity * step;
    if (particle.shape === "petal") particle.vx += Math.sin(particle.age / 220) * 0.03;
    particle.x += particle.vx * step;
    particle.y += particle.vy * step;
    particle.angle += particle.spin * step;
    ctx.save();
    const ring = particle.shape === "ring";
    ctx.globalAlpha = particle.alpha * (ring ? (1 - progress) ** 1.6 : 1 - progress ** 2.2);
    ctx.fillStyle = ctx.strokeStyle = particle.color;
    drawShape(ctx, particle, ring ? 0.4 + progress * 1.6 : progress < 0.12 ? progress / 0.12 : 1);
    ctx.restore();
  }

  frame =
    particles.length || (drifters.length && !document.hidden)
      ? requestAnimationFrame(tick)
      : 0;
}

function start() {
  if (frame || !context || document.hidden) return;
  previous = performance.now();
  frame = requestAnimationFrame(tick);
}

function stop() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

function visibility() {
  if (document.hidden) stop();
  else start();
}

watch(
  () => [props.reduced, props.fine],
  () => {
    if (props.reduced) particles.length = 0;
    compact = width < 760 || !props.fine;
    seedDrifters();
    if (!particles.length && !drifters.length) {
      stop();
      context?.clearRect(0, 0, width, height);
    } else start();
  },
);

onMounted(() => {
  context = canvas.value?.getContext("2d") ?? null;
  if (!context) return;
  heart = new Path2D(
    "M0 .42C-.78-.06-.47-.74 0-.33.47-.74.78-.06 0 .42Z",
  );
  spark = new Path2D(
    "M0-1 .2-.2 1 0 .2.2 0 1-.2.2-1 0-.2-.2Z",
  );
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", trail, { passive: true });
  document.addEventListener("visibilitychange", visibility);
  resize();
});

onBeforeUnmount(() => {
  stop();
  window.removeEventListener("resize", resize);
  window.removeEventListener("pointermove", trail);
  document.removeEventListener("visibilitychange", visibility);
});

defineExpose({ burst, ripple });
</script>

<template>
  <canvas ref="canvas" class="story-particles" aria-hidden="true"></canvas>
</template>
