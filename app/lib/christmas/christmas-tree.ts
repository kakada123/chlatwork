import type { Composition } from "./cinematic-timeline.ts";
import { TAU, clamp, ease, glow, lerp, paintLayer, seeded, stamp, type Ctx } from "./paint.ts";

const MARGIN = 40;

/** One large tree. The needles, garlands and ornaments are painted once; every bulb is lit on its own. */
export function createChristmasTree({ tree }: Composition, scale: number) {
  const { x, base, height } = tree;
  const trunk = height * 0.07;
  const reach = height * 0.34;
  /** Half-width at `up` (0 the lowest branch, 1 the tip), scalloped into tiers. */
  const halfAt = (up: number) => reach * (1 - up) ** 0.9 * (0.86 + 0.14 * (1 - ((up * 8) % 1))) + 3;
  const yAt = (up: number) => base - trunk - up * (height - trunk);
  const swag = (level: number, across: number) => {
    const up = level + across * 0.022;
    const half = halfAt(level) * 0.95;
    return { x: x + across * half, y: yAt(up) + (1 - across * across) * height * 0.043 };
  };
  const levels = [0.07, 0.2, 0.33, 0.46, 0.59, 0.72];

  const picture = paintLayer(x - reach - MARGIN, base - height - MARGIN, (reach + MARGIN) * 2, height + MARGIN * 2, 1, scale * 1.35, (ctx) => {
    const random = seeded(2512);
    const bark = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
    bark.addColorStop(0, "#4c342f");
    bark.addColorStop(1, "#1d1522");
    ctx.fillStyle = bark;
    ctx.fillRect(x - height * 0.025, base - trunk * 1.8, height * 0.05, trunk * 1.8 + 6);

    ctx.lineCap = "round";
    const branches = 1700;
    for (let index = 0; index < branches; index += 1) {
      const front = index / branches;
      const up = clamp((random() * 0.72 + (index % 97) / 97 * 0.28) ** 1.12);
      const half = halfAt(up);
      const across = (random() * 2 - 1) * (0.62 + 0.38 * random() ** 0.4);
      const startX = x + across * half * 0.84;
      const startY = yAt(up) - (1 - Math.abs(across)) * 3;
      const angle = Math.PI / 2 - across * 1.12 + (random() - 0.5) * 0.32;
      const length = height * (0.032 + 0.05 * (1 - up)) * (0.75 + random() * 0.5);
      const light = clamp(0.12 + front * 0.5 + random() * 0.32 - across * 0.14);
      ctx.strokeStyle = `rgb(${lerp(4, 38, light)},${lerp(20, 92, light)},${lerp(26, 70, light)})`;
      ctx.lineWidth = height * 0.0026;
      ctx.beginPath();
      const endX = startX + Math.cos(angle) * length;
      const endY = startY + Math.sin(angle) * length * 0.72;
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      for (let needle = 1; needle <= 9; needle += 1) {
        const along = needle / 9;
        const nx = lerp(startX, endX, along);
        const ny = lerp(startY, endY, along);
        const long = height * 0.018 * (1.15 - along * 0.55);
        for (const side of [-0.75, 0.75]) { ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.cos(angle + side) * long, ny + Math.sin(angle + side) * long * 0.8); }
      }
      ctx.stroke();
      if (random() < 0.2 && front > 0.35) {
        ctx.strokeStyle = `rgba(226,236,255,${0.2 + random() * 0.4})`;
        ctx.lineWidth = height * 0.005;
        ctx.beginPath();
        ctx.moveTo(lerp(startX, endX, 0.72), lerp(startY, endY, 0.72) - 1);
        ctx.lineTo(endX, endY - 1);
        ctx.stroke();
      }
    }

    // Ribbons of champagne gold, wrapped round the front.
    for (const [index, level] of levels.entries()) {
      if (index % 2) continue;
      for (const [width, color] of [[0.0165, "rgba(20,14,20,.4)"], [0.0135, "#a9742f"], [0.0085, "#edc674"], [0.0028, "#fff0c4"]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = height * width;
        ctx.beginPath();
        for (let step = -20; step <= 20; step += 1) {
          const point = swag(level + 0.065, step / 20);
          const wave = Math.sin(step * 0.95 + index) * height * 0.0035 + (width > 0.016 ? 2 : 0);
          if (step === -20) ctx.moveTo(point.x, point.y + wave); else ctx.lineTo(point.x, point.y + wave);
        }
        ctx.stroke();
      }
    }

    const paints = [["#ffb3ad", "#c81f36", "#5c0b1c"], ["#fff3c9", "#dfa544", "#7a4715"], ["#fffaf0", "#e8cfa4", "#8d6b47"], ["#ffe1e6", "#df8d9d", "#823f55"]] as const;
    const placed: [number, number][] = [];
    for (let attempt = 0; attempt < 900 && placed.length < 52; attempt += 1) {
      const up = random() ** 1.25 * 0.9 + 0.015;
      const across = (random() * 2 - 1) * 0.86;
      const cx = x + across * halfAt(up);
      const cy = yAt(up) + height * 0.022;
      if (placed.some(([px, py]) => Math.hypot(px - cx, py - cy) < height * 0.056)) continue;
      placed.push([cx, cy]);
      const radius = height * (0.0125 + random() * 0.0065);
      const paint = paints[placed.length % paints.length]!;
      ctx.fillStyle = "rgba(4,14,20,.42)";
      ctx.beginPath(); ctx.arc(cx + radius * 0.3, cy + radius * 0.4, radius * 1.12, 0, TAU); ctx.fill();
      const ball = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.4, radius * 0.08, cx, cy, radius * 1.08);
      paint.forEach((color, stop) => ball.addColorStop([0, 0.42, 1][stop]!, color));
      ctx.fillStyle = ball;
      ctx.beginPath(); ctx.arc(cx, cy, radius, 0, TAU); ctx.fill();
      ctx.fillStyle = "#e9c57c";
      ctx.fillRect(cx - radius * 0.24, cy - radius * 1.28, radius * 0.48, radius * 0.34);
      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.beginPath(); ctx.ellipse(cx - radius * 0.36, cy - radius * 0.42, radius * 0.2, radius * 0.12, -0.7, 0, TAU); ctx.fill();
    }

    // Three red velvet bows.
    for (const [across, up] of [[-0.5, 0.17], [0.5, 0.4], [-0.32, 0.63]] as const) {
      const bx = x + across * halfAt(up);
      const by = yAt(up);
      const size = height * 0.034;
      const velvet = ctx.createLinearGradient(bx, by - size, bx, by + size);
      velvet.addColorStop(0, "#ea4258");
      velvet.addColorStop(1, "#8b1026");
      ctx.fillStyle = velvet;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.bezierCurveTo(bx + side * size * 0.5, by - size * 0.95, bx + side * size * 1.45, by - size * 0.7, bx + side * size * 1.2, by); ctx.bezierCurveTo(bx + side * size * 1.3, by + size * 0.6, bx + side * size * 0.5, by + size * 0.4, bx, by); ctx.fill();
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + side * size * 0.6, by + size * 0.8, bx + side * size * 0.85, by + size * 1.7); ctx.lineTo(bx + side * size * 0.42, by + size * 1.5); ctx.lineTo(bx + side * size * 0.2, by + size * 1.75); ctx.fill();
      }
      ctx.fillStyle = "#f36a78";
      ctx.beginPath(); ctx.arc(bx, by, size * 0.24, 0, TAU); ctx.fill();
    }

    const drift = ctx.createLinearGradient(0, base - 16, 0, base + 22);
    drift.addColorStop(0, "#b4c3ee");
    drift.addColorStop(1, "rgba(112,130,190,0)");
    ctx.fillStyle = drift;
    ctx.beginPath(); ctx.ellipse(x, base + 7, reach * 0.34, 12, 0, 0, TAU); ctx.fill();
  });

  const random = seeded(88);
  const bulbs = levels.flatMap((level, row) => {
    const count = Math.round(lerp(23, 7, level));
    return Array.from({ length: count }, (_, index) => {
      const point = swag(level, (index / (count - 1)) * 1.9 - 0.95);
      return { ...point, up: clamp(level + random() * 0.05), phase: random() * TAU, speed: 0.8 + random() * 1.7, color: (index + row) % 5 === 0 ? 1 : (index + row * 2) % 7 === 3 ? 2 : 0 };
    });
  });
  const glows = [glow(255, 190, 92), glow(255, 92, 84), glow(255, 168, 178)];
  const shadow = glow(12, 17, 58);
  const cores = ["#fff4d0", "#ffd9d0", "#fff0f2"];
  const starY = base - height - height * 0.012;
  const starSize = height * 0.052;

  return {
    x, starY,
    draw(ctx: Ctx, time: number, lit: number, star: number) {
      stamp(ctx, shadow, x + 8, base + 4, reach * 3.1, 92);
      ctx.drawImage(picture.canvas, picture.x, picture.y, picture.w, picture.h);
      ctx.globalCompositeOperation = "lighter";
      // Warmth climbs the tree with the bulbs instead of brightening it all at once.
      for (let band = 0; band < 7; band += 1) {
        const up = (band + 0.4) / 7.4;
        ctx.globalAlpha = 0.3 * ease(up * 0.9, up * 0.9 + 0.14, lit);
        if (ctx.globalAlpha) stamp(ctx, glows[0]!, x, yAt(up), halfAt(up) * 3.3 + 60, height * 0.36);
      }
      ctx.globalAlpha = 0.55 * lit;
      stamp(ctx, glows[0]!, x - 10, base + 16, reach * 4, 108);
      for (const bulb of bulbs) {
        const on = ease(bulb.up * 0.92, bulb.up * 0.92 + 0.05, lit);
        if (on <= 0) continue;
        const flicker = 0.62 + 0.38 * Math.sin(time * bulb.speed + bulb.phase);
        ctx.globalAlpha = on * (0.35 + 0.65 * flicker);
        stamp(ctx, glows[bulb.color]!, bulb.x, bulb.y, height * (0.062 + 0.022 * flicker));
        ctx.fillStyle = cores[bulb.color]!;
        ctx.beginPath(); ctx.arc(bulb.x, bulb.y, height * 0.0042, 0, TAU); ctx.fill();
      }
      const pulse = star * (0.88 + 0.12 * Math.sin(time * 1.7));
      ctx.globalAlpha = 0.85 * pulse;
      stamp(ctx, glows[0]!, x, starY, starSize * 8.5);
      ctx.globalAlpha = 0.5 * pulse;
      stamp(ctx, glows[0]!, x, starY, starSize * 13, starSize * 0.55);
      stamp(ctx, glows[0]!, x, starY, starSize * 0.55, starSize * 13);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      for (let point = 0; point < 5; point += 1) {
        for (const side of [0, 1]) {
          const tip = -Math.PI / 2 + (point * TAU) / 5;
          const notch = tip + (side ? 1 : -1) * (TAU / 10);
          ctx.fillStyle = star > 0.02 ? (side ? "#f2b84f" : "#fff0b8") : side ? "#8c6a3a" : "#c4a468";
          ctx.beginPath();
          ctx.moveTo(x, starY);
          ctx.lineTo(x + Math.cos(tip) * starSize, starY + Math.sin(tip) * starSize);
          ctx.lineTo(x + Math.cos(notch) * starSize * 0.43, starY + Math.sin(notch) * starSize * 0.43);
          ctx.fill();
        }
      }
    },
    dispose() { picture.canvas.width = picture.canvas.height = 0; },
  };
}

export type ChristmasTree = ReturnType<typeof createChristmasTree>;
