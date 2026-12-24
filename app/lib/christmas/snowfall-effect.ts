import { TAU, clamp, glow, seeded, sheet, stamp, type Ctx } from "./paint.ts";

interface Flake { x: number; y: number; near: number; size: number; sway: number; phase: number; spin: number }
export interface WarmLight { x: number; y: number; reach: number; strength: number }

/** Snow falls in screen space: `far` behind the couple, `near` in front, the closest flakes out of focus. */
export function createSnowfall(width: number, height: number) {
  const random = seeded(4);
  const flakes: Flake[] = Array.from({ length: Math.round(clamp((width * height) / 1150, 260, 760)) }, () => {
    const near = random() ** 2.1;
    return { x: random(), y: random(), near, size: 1.1 + near * 4.2 + random() * 0.8, sway: 6 + random() * 20, phase: random() * TAU, spin: 0.3 + random() * 0.9 };
  });
  const close = Array.from({ length: Math.round(clamp(width / 60, 7, 18)) }, () => ({ x: random(), y: random(), near: 1.3 + random(), size: 16 + random() * 34, sway: 20 + random() * 30, phase: random() * TAU, spin: 0.2 + random() * 0.4 }));
  const soft = glow(255, 255, 255, 48);
  const gold = glow(255, 206, 128, 48);
  const { canvas: blurred, ctx } = sheet(64, 64);
  const disc = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  disc.addColorStop(0, "rgba(232,240,255,.62)");
  disc.addColorStop(0.6, "rgba(228,236,255,.42)");
  disc.addColorStop(1, "rgba(228,236,255,0)");
  ctx.fillStyle = disc;
  ctx.fillRect(0, 0, 64, 64);

  const place = (flake: Flake, time: number, pan: number, tilt: number) => {
    const gust = Math.sin(time * 0.21) * 26 + Math.sin(time * 0.083 + 2) * 40;
    const speed = 20 + flake.near * 74;
    const spanX = width + 80;
    const spanY = height + 80;
    const x = flake.x * spanX + Math.sin(time * flake.spin + flake.phase) * flake.sway + (gust + time * 5) * (0.35 + flake.near) - pan * flake.near;
    const y = flake.y * spanY + time * speed - tilt * flake.near;
    return { x: (((x % spanX) + spanX) % spanX) - 40, y: (((y % spanY) + spanY) % spanY) - 40 };
  };

  return {
    draw(target: Ctx, layer: "far" | "near", time: number, density: number, wonder: number, pan: number, tilt: number, lights: readonly WarmLight[]) {
      const count = Math.round(flakes.length * density);
      for (let index = 0; index < count; index += 1) {
        const flake = flakes[index]!;
        if ((flake.near > 0.22) !== (layer === "near")) continue;
        const { x, y } = place(flake, time, pan, tilt);
        let warm = 0;
        for (const light of lights) warm = Math.max(warm, light.strength * (1 - Math.hypot(x - light.x, y - light.y) / light.reach));
        target.globalAlpha = 0.42 + flake.near * 0.45;
        stamp(target, soft, x, y, flake.size * 2.3);
        if (warm > 0.06) {
          const glint = Math.max(0, Math.sin(time * (2 + flake.spin * 3) + flake.phase)) ** 6;
          target.globalAlpha = clamp(warm * (0.35 + glint * (0.7 + wonder)));
          stamp(target, gold, x, y, flake.size * (2.6 + glint * 4.5 * (0.6 + wonder)));
        }
      }
      target.globalAlpha = 1;
    },
    drawClose(target: Ctx, time: number, density: number, pan: number, tilt: number) {
      target.globalAlpha = 0.34;
      for (let index = 0; index < close.length * density; index += 1) {
        const flake = close[index]!;
        const { x, y } = place(flake, time, pan, tilt);
        stamp(target, blurred, x, y, flake.size);
      }
      target.globalAlpha = 1;
    },
    /** Slow golden motes. `amount` is how many of them are awake. */
    drawMotes(target: Ctx, time: number, amount: number, box: { x: number; y: number; w: number; h: number }) {
      if (amount <= 0.01) return;
      target.globalCompositeOperation = "lighter";
      for (let index = 0; index < 46 * amount; index += 1) {
        const flake = flakes[index]!;
        const life = (time * (0.07 + flake.spin * 0.05) + flake.phase) % 1;
        const x = box.x + (flake.x - 0.5) * box.w + Math.sin(time * 0.6 + flake.phase) * 12;
        const y = box.y + (0.5 - life) * box.h + (flake.y - 0.5) * 30;
        const shine = Math.sin(life * Math.PI) * (0.4 + 0.6 * Math.sin(time * 2.4 + flake.phase * 5) ** 2);
        target.globalAlpha = clamp(shine * amount);
        stamp(target, gold, x, y, 5 + (index % 5) * 3);
      }
      target.globalCompositeOperation = "source-over";
      target.globalAlpha = 1;
    },
  };
}

export type Snowfall = ReturnType<typeof createSnowfall>;
