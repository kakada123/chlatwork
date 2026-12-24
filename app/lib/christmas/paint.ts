export type Ctx = CanvasRenderingContext2D;

export const TAU = Math.PI * 2;
export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
/** 0 before `from`, 1 after `to`, eased in between. */
export const ease = (from: number, to: number, value: number) => {
  const amount = clamp((value - from) / (to - from));
  return amount * amount * (3 - 2 * amount);
};

/** The picture must be the same on every visit, so nothing painted uses Math.random. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function lattice(x: number, y: number) {
  let hash = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export function noise(x: number, y = 0) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const across = x - left;
  const down = y - top;
  const u = across * across * (3 - 2 * across);
  const v = down * down * (3 - 2 * down);
  return lerp(lerp(lattice(left, top), lattice(left + 1, top), u), lerp(lattice(left, top + 1), lattice(left + 1, top + 1), u), v);
}

export function fbm(x: number, y: number, octaves: number) {
  let sum = 0;
  let level = 0.5;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += noise(x, y) * level;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.2;
    level /= 2;
  }
  return sum;
}

export function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return { canvas, ctx: canvas.getContext("2d")! };
}

/** A painted plane of the scene. `depth` is how much it follows the camera: 0 is the sky, 1 the couple. */
export interface Layer {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
}

export function paintLayer(x: number, y: number, w: number, h: number, depth: number, scale: number, paint: (ctx: Ctx) => void): Layer {
  const { canvas, ctx } = sheet(w * scale, h * scale);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  paint(ctx);
  return { canvas, x, y, w, h, depth };
}

export function glow(red: number, green: number, blue: number, size = 128) {
  const { canvas, ctx } = sheet(size, size);
  const middle = size / 2;
  const light = ctx.createRadialGradient(middle, middle, 0, middle, middle, middle);
  for (const [stop, alpha] of [[0, 1], [0.12, 0.62], [0.3, 0.26], [0.55, 0.08], [0.8, 0.018], [1, 0]] as const) {
    light.addColorStop(stop, `rgba(${red},${green},${blue},${alpha})`);
  }
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function stamp(ctx: Ctx, sprite: HTMLCanvasElement, x: number, y: number, width: number, height = width) {
  ctx.drawImage(sprite, x - width / 2, y - height / 2, width, height);
}

/** A snowy pine, painted bottom tier first so each tier rests on the one below. */
export function pine(ctx: Ctx, x: number, base: number, height: number, seed: number, far: number) {
  const random = seeded(seed);
  const tiers = 8 + Math.round(random() * 2);
  const green = (light: number) => `rgb(${lerp(lerp(10, 26, light), 52, far)},${lerp(lerp(30, 62, light), 74, far)},${lerp(lerp(44, 72, light), 116, far)})`;
  ctx.fillStyle = `rgb(${lerp(26, 40, far)},${lerp(22, 50, far)},${lerp(34, 80, far)})`;
  ctx.fillRect(x - height * 0.018, base - height * 0.12, height * 0.036, height * 0.13);
  for (let tier = 0; tier < tiers; tier += 1) {
    const up = tier / tiers;
    const half = height * (0.045 + 0.225 * (1 - up) ** 0.95) * (0.92 + random() * 0.16);
    const low = base - height * (0.07 + up * 0.8);
    const peak = low - height * 0.2;
    const points: [number, number][] = [];
    const jags = 9;
    for (let jag = 0; jag <= jags; jag += 1) {
      const across = (jag / jags) * 2 - 1;
      points.push([x + across * half, low + (1 - Math.abs(across)) * height * 0.03 + (jag % 2 ? -height * 0.022 : height * 0.012) + random() * height * 0.008]);
    }
    const body = ctx.createLinearGradient(x - half, low, x + half, low);
    body.addColorStop(0, green(1));
    body.addColorStop(0.55, green(0.35));
    body.addColorStop(1, green(0));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x, peak);
    ctx.quadraticCurveTo(x - half * 0.38, low - height * 0.06, points[0]![0], points[0]![1]);
    for (const point of points) ctx.lineTo(point[0], point[1]);
    ctx.quadraticCurveTo(x + half * 0.38, low - height * 0.06, x, peak);
    ctx.fill();
    // Snow lies on the upper face, brightest on the moon's side.
    for (const side of [-1, 1]) {
      const shine = side < 0 ? 1 : 0.62;
      ctx.fillStyle = `rgba(${lerp(206, 120, far) * shine},${lerp(222, 142, far) * shine},${lerp(248, 190, far) * shine},${0.92 - far * 0.3})`;
      ctx.beginPath();
      ctx.moveTo(x, peak + height * 0.01);
      ctx.quadraticCurveTo(x + side * half * 0.4, low - height * 0.065, x + side * half * 0.97, low - height * 0.004);
      for (let step = 1; step <= 4; step += 1) {
        const back = 0.97 - step * 0.22;
        ctx.quadraticCurveTo(x + side * half * (back + 0.12), low - height * (0.015 + random() * 0.012), x + side * half * back, low - height * (0.034 + step * 0.016 + random() * 0.02));
      }
      ctx.closePath();
      ctx.fill();
    }
  }
}
