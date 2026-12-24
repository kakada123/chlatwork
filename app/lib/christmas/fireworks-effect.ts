import { FIREWORKS, STORY_END, type Composition, type Firework } from "./cinematic-timeline.ts";
import { TAU, clamp, glow, noise, seeded, stamp, type Ctx } from "./paint.ts";

const RISE = 1.1;
const LIFE = 3.1;
const HEART_SPARKS = 112;

/** After the story there is one quiet firework now and then, at the edges, clear of the words. */
function encore(index: number): Firework {
  return { at: STORY_END + 4 + index * 7.5, x: (index % 2 ? 1 : -1) * (0.5 + noise(index * 2.7, 3) * 0.32), y: -170 - noise(index * 1.9, 8) * 190, size: 0.65 + noise(index, 5) * 0.2, kind: index % 3 === 2 ? "rose" : "gold" };
}

/**
 * Every spark's place is worked out from the clock, with nothing stored between frames,
 * so replaying, pausing or a slow phone always shows the same display.
 */
export function createFireworks(scene: Composition, half: number) {
  const random = seeded(61);
  const sparks = Array.from({ length: 150 }, () => ({ turn: random() * TAU, speed: 0.35 + random() ** 0.55 * 0.68, fade: 0.65 + random() * 0.35, twinkle: random() * TAU }));
  const gold = glow(255, 196, 98, 64);
  const rose = glow(255, 142, 156, 64);

  const outline = (turn: number) => ({ x: (16 * Math.sin(turn) ** 3) / 17, y: -(13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn)) / 17 });
  // Even steps along the outline; even steps of the angle would crowd the sparks at both points.
  const path = Array.from({ length: 721 }, (_, index) => outline((index / 720) * TAU));
  const lengths = path.map(() => 0);
  for (let index = 1; index < path.length; index += 1) lengths[index] = lengths[index - 1]! + Math.hypot(path[index]!.x - path[index - 1]!.x, path[index]!.y - path[index - 1]!.y);
  const hearts = Array.from({ length: HEART_SPARKS }, (_, index) => path[lengths.findIndex((length) => length >= (index / HEART_SPARKS) * lengths.at(-1)!)]!);

  function burst(ctx: Ctx, work: Firework, time: number) {
    const isHeart = work.kind === "heart";
    const x = isHeart ? scene.heart.x : work.x * half;
    const y = isHeart ? scene.heart.y : work.y;
    const age = time - work.at;
    if (age < 0) {
      const rise = 1 + age / RISE;
      const height = 1 - (1 - rise) ** 2;
      for (let puff = 0; puff < 9; puff += 1) {
        const back = Math.max(0, height - puff * 0.022);
        ctx.globalAlpha = (1 - puff / 9) * 0.8;
        stamp(ctx, gold, x + Math.sin(back * 9) * 3, -20 + (y + 20) * back, 13 - puff);
      }
      return 0;
    }
    const life = isHeart ? LIFE + 0.9 : LIFE;
    const p = age / life;
    const spread = 1 - Math.exp(-age * (isHeart ? 3.1 : 2.5));
    const drop = age * age * (isHeart ? 4 : 11);
    const sprite = work.kind === "gold" ? gold : rose;
    if (age < 0.4) {
      ctx.globalAlpha = (1 - age / 0.4) * 0.75;
      stamp(ctx, gold, x, y, 300 * work.size);
    }
    const count = isHeart ? HEART_SPARKS : Math.round(sparks.length * clamp(work.size + 0.1));
    const radius = isHeart ? scene.heart.size : 148 * work.size;
    for (let index = 0; index < count; index += 1) {
      const spark = sparks[index % sparks.length]!;
      const fade = clamp(1 - p / spark.fade) ** 1.3;
      if (fade <= 0) continue;
      let dx: number;
      let dy: number;
      if (isHeart) {
        const point = hearts[index]!;
        // A few sparks fall inside the outline so the heart looks lit, not drawn.
        const inside = index % 6 === 0 ? 0.55 + spark.speed * 0.3 : 1;
        dx = point.x * inside;
        dy = point.y * inside;
      } else {
        dx = Math.cos(spark.turn) * spark.speed;
        dy = Math.sin(spark.turn) * spark.speed;
      }
      const shine = fade * (p > 0.42 ? 0.45 + 0.55 * Math.sin(age * 15 + spark.twinkle) ** 2 : 1);
      const trail = isHeart ? 3 : 5;
      for (let back = 0; back < trail; back += 1) {
        const before = Math.max(0, age - back * 0.05);
        const reach = back ? (1 - Math.exp(-before * (isHeart ? 3.1 : 2.5))) : spread;
        ctx.globalAlpha = shine * (1 - back / trail) ** 1.6;
        stamp(ctx, isHeart && index % 3 === 0 ? gold : sprite, x + dx * radius * reach, y + dy * radius * reach + (back ? before * before * (isHeart ? 4 : 11) : drop), (isHeart ? 21 : 17) * (1 - back * 0.13));
      }
    }
    return Math.max(0, 1 - age / 1.3) * work.size;
  }

  return {
    /** Draws what is in the sky now and returns how brightly it lights the snow below. */
    draw(ctx: Ctx, time: number) {
      if (time < FIREWORKS[0]!.at - RISE) return 0;
      const soon = Math.max(0, Math.floor((time - STORY_END - 4 - LIFE) / 7.5));
      const active = [...FIREWORKS, encore(soon), encore(soon + 1)].filter((work) => time > work.at - RISE && time < work.at + LIFE + 1);
      ctx.globalCompositeOperation = "lighter";
      let light = 0;
      for (const work of active) light = Math.max(light, burst(ctx, work, time));
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      return light;
    },
  };
}

export type Fireworks = ReturnType<typeof createFireworks>;
