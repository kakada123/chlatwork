import { createChristmasTree, type ChristmasTree } from "./christmas-tree.ts";
import { LIGHTS, compose, createClock, sample, type Composition } from "./cinematic-timeline.ts";
import { createFireworks, type Fireworks } from "./fireworks-effect.ts";
import { clamp, stamp, type Layer } from "./paint.ts";
import { createRomanticCouple, type RomanticCouple } from "./romantic-couple.ts";
import { createSnowfall, type Snowfall, type WarmLight } from "./snowfall-effect.ts";
import { createWinterEnvironment, type WinterEnvironment } from "./winter-environment.ts";

/** The horizon sits a little below the middle, which leaves the sky free for words. */
const HORIZON = 0.56;
const MAX_PIXELS = 3_400_000;

interface World {
  scene: Composition;
  half: number;
  width: number;
  height: number;
  environment: WinterEnvironment;
  tree: ChristmasTree;
  couple: RomanticCouple;
  snow: Snowfall;
  fireworks: Fireworks;
}

export interface StageOptions {
  /** For people who ask for less motion: a still camera, light snow and no fireworks. */
  calm: boolean;
  onTime: (time: number) => void;
}

export function createStage(canvas: HTMLCanvasElement, { calm, onTime }: StageOptions) {
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return undefined;
  const ctx = context;
  const clock = createClock();
  let world: World | undefined;
  let width = 0;
  let height = 0;
  let ratio = 1;
  let sharpness = 1;
  let density = calm ? 0.35 : 1;
  let frame = 0;
  let building = false;
  let disposed = false;
  let running = false;
  let begun = false;
  /** Snow, clouds and stars keep moving on their own time, also before the story begins. */
  let ambient = 0;
  let slow = 0;
  let counted = 0;

  const discard = (old?: World) => { old?.environment.dispose(); old?.tree.dispose(); old?.couple.dispose(); };

  function fit() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (width * height))) * sharpness;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }

  async function build() {
    if (building || disposed || !width || !height) return;
    building = true;
    const [w, h] = [width, height];
    const scene = compose(w, h);
    const unit = h / 1000;
    const half = w / 2 / unit;
    const scale = unit * ratio;
    const environment = await createWinterEnvironment(scene, half, scale);
    const next: World = { scene, half, width: w, height: h, environment, tree: createChristmasTree(scene, scale), couple: createRomanticCouple(scene, scale), snow: createSnowfall(w, h), fireworks: createFireworks(scene, half) };
    building = false;
    if (disposed) return discard(next);
    discard(world);
    world = next;
    if (outgrown()) await build();
  }

  /** A browser bar sliding away only stretches the view a little; turning the phone needs a new picture. */
  const outgrown = () => Boolean(world && (Math.abs(width / world.width - 1) > 0.04 || Math.abs(height / world.height - 1) > 0.18));

  function draw(time: number) {
    if (!world) return;
    const { scene, environment, tree, couple, snow, fireworks, half } = world;
    const shotTime = calm ? 18.5 : time;
    const drift = calm ? 0 : 1;
    const camX = sample(scene.shot.x, shotTime) + Math.sin(ambient * 0.19) * 5 * drift;
    const camY = sample(scene.shot.y, shotTime) + Math.sin(ambient * 0.23 + 1) * 3 * drift;
    const zoom = sample(scene.shot.zoom, shotTime) + Math.sin(ambient * 0.13) * 0.008 * drift;
    const unit = height / 1000;
    const horizon = height * HORIZON;
    const village = sample(LIGHTS.village, time);
    const lit = sample(LIGHTS.tree, time);
    const star = sample(LIGHTS.star, time);
    const dim = sample(LIGHTS.dim, time);
    const wonder = sample(LIGHTS.wonder, time);

    const view = (depth: number) => {
      const scale = unit * (1 + (zoom - 1) * depth);
      ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * (width / 2 - camX * depth * scale), ratio * (horizon - camY * depth * scale));
      return scale;
    };
    const lay = (layer: Layer) => { view(layer.depth); ctx.drawImage(layer.canvas, layer.x, layer.y, layer.w, layer.h); };
    const onScreen = (x: number, y: number) => {
      const scale = unit * zoom;
      return { x: width / 2 + (x - camX) * scale, y: horizon + (y - camY) * scale, scale };
    };
    const flat = () => ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    ctx.globalAlpha = 1;
    lay(environment.sky);
    environment.drawStars(ctx, ambient);
    environment.drawMoon(ctx, ambient);
    if (!calm) environment.drawShootingStar(ctx, ambient);
    view(0.07);
    environment.drawClouds(ctx, ambient);
    lay(environment.farRange);
    lay(environment.nearRange);
    view(0.2);
    const flash = calm ? 0 : fireworks.draw(ctx, time);
    lay(environment.forest);
    lay(environment.village);
    environment.drawVillageLife(ctx, ambient, village);
    lay(environment.middle);

    const place = couple.place(time);
    const spot = onScreen(place.x, place.y - 95 * place.size);
    const top = onScreen(tree.x, scene.tree.base - scene.tree.height * 0.45);
    const lamp = onScreen(scene.lamp, 10);
    const lights: WarmLight[] = [
      { x: top.x, y: top.y, reach: 380 * top.scale, strength: lit },
      { x: lamp.x, y: lamp.y, reach: 230 * lamp.scale, strength: village },
    ];
    const pan = camX * unit * 0.6;
    const tilt = camY * unit * 0.6;
    const snowTime = calm ? ambient * 0.4 : ambient;
    flat();
    snow.draw(ctx, "far", snowTime, density, wonder, pan, tilt, lights);

    lay(environment.near);
    if (flash > 0.01) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = flash * 0.4;
      stamp(ctx, environment.warm, 0, 150, half * 3, 620);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
    lay(environment.lamp);
    environment.drawLampLight(ctx, ambient, village);
    const behind = place.y < scene.tree.base;
    if (behind) couple.draw(ctx, time, Math.max(lit, village * 0.4), calm);
    tree.draw(ctx, ambient, lit, star);

    if (dim > 0.01) {
      flat();
      ctx.fillStyle = `rgba(5,8,30,${0.46 * dim})`;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.26 * dim;
      stamp(ctx, environment.warm, spot.x, spot.y, 620 * spot.scale);
      ctx.globalAlpha = 0.34 * dim;
      stamp(ctx, environment.warm, spot.x, spot.y + 105 * spot.scale, 520 * spot.scale, 120 * spot.scale);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
    view(1);
    if (dim > 0.01) environment.drawLampLight(ctx, ambient, village * dim * 0.7);
    if (!behind) couple.draw(ctx, time, Math.max(lit, village * 0.4), calm);

    flat();
    snow.draw(ctx, "near", snowTime, density, wonder, pan, tilt, lights);
    snow.drawMotes(ctx, ambient, sample(LIGHTS.textSparkle, time) * density, { x: width / 2, y: height * 0.24, w: Math.min(width, 760), h: height * 0.26 });
    snow.drawMotes(ctx, ambient, wonder * density, { x: spot.x, y: spot.y - 20, w: 330 * spot.scale, h: 340 * spot.scale });
    lay(environment.frame);
    flat();
    snow.drawClose(ctx, snowTime, density, pan, tilt);
  }

  /** Steps down once or twice on a phone that cannot keep up, instead of stuttering all the way. */
  function watchSpeed(step: number) {
    counted += 1;
    if (step > 0.026) slow += 1;
    if (counted < 90) return;
    if (slow > 45 && sharpness > 0.6) {
      sharpness *= 0.78;
      density *= 0.7;
      fit();
    }
    counted = slow = 0;
  }

  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    if (!world) return;
    const step = clock.tick(now);
    ambient += step;
    if (!begun) clock.hold();
    watchSpeed(step);
    draw(clock.time);
    onTime(clock.time);
  }

  const resize = () => {
    fit();
    if (outgrown()) void build();
    draw(clock.time);
  };
  const observer = new ResizeObserver(resize);

  const stage = {
    async prepare() {
      fit();
      await build();
      observer.observe(canvas);
    },
    play() {
      if (running || disposed) return;
      running = true;
      clock.pause();
      counted = slow = 0;
      frame = requestAnimationFrame(loop);
    },
    pause() {
      running = false;
      cancelAnimationFrame(frame);
      clock.pause();
    },
    begin() { begun = true; },
    seek(time: number) {
      begun = true;
      clock.seek(clamp(time, 0, 3600));
      draw(clock.time);
      onTime(clock.time);
    },
    dispose() {
      disposed = true;
      stage.pause();
      observer.disconnect();
      discard(world);
      world = undefined;
      canvas.width = canvas.height = 0;
    },
  };
  return stage;
}
