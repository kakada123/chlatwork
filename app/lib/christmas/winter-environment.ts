import type { Composition } from "./cinematic-timeline.ts";
import { TAU, clamp, ease, fbm, glow, lerp, noise, paintLayer, pine, seeded, sheet, stamp, type Ctx, type Layer } from "./paint.ts";

interface Window { x: number; y: number; w: number; h: number; order: number }
interface House { x: number; base: number; w: number; h: number; order: number; chimney?: { x: number; y: number } }

const villageGround = (x: number) => 2 + Math.sin(x * 0.006) * 7 + noise(x * 0.012, 3) * 14;
const middleGround = (x: number) => 40 - Math.min(34, Math.abs(x) * 0.075) + noise(x * 0.009, 8) * 16;
/** The near snow dips in the middle, where the couple walk down from the village. */
export const nearGround = (x: number) => 96 - Math.min(40, (Math.abs(x) * 0.055) ** 1.3) + noise(x * 0.007, 5) * 14;

function paintSky(ctx: Ctx, half: number) {
  const sky = ctx.createLinearGradient(0, -700, 0, 90);
  for (const [stop, color] of [[0, "#040818"], [0.3, "#081230"], [0.58, "#10214c"], [0.8, "#27376e"], [0.92, "#4d4c82"], [1, "#7c6590"]] as const) sky.addColorStop(stop, color);
  ctx.fillStyle = sky;
  ctx.fillRect(-half, -700, half * 2, 1200);
  const random = seeded(7);
  // A faint band of far starlight gives the darkness some depth.
  const mist = glow(120, 146, 224, 96);
  ctx.globalCompositeOperation = "lighter";
  for (let index = 0; index < 130; index += 1) {
    const along = random() * 2 - 1;
    ctx.globalAlpha = 0.025 + random() * 0.035;
    stamp(ctx, mist, along * half, -420 - along * 130 + (random() - 0.5) * 210, 120 + random() * 260, 90 + random() * 120);
  }
  const count = Math.round(half * 4.4);
  for (let index = 0; index < count; index += 1) {
    const x = (random() * 2 - 1) * half;
    const band = random() < 0.42;
    const y = band ? -420 - (x / half) * 130 + (random() + random() - 1) * 150 : -700 + random() ** 1.25 * 720;
    const big = random() ** 9;
    ctx.globalAlpha = (0.22 + random() * 0.6) * (1 - ease(-140, 40, y));
    ctx.fillStyle = random() < 0.16 ? "#ffe3c2" : random() < 0.4 ? "#c8d9ff" : "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, 0.4 + big * 1.1, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintMoon(size: number) {
  const { canvas, ctx } = sheet(size, size);
  const image = ctx.createImageData(size, size);
  const radius = size / 2 - 1;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x - size / 2) / radius;
      const v = (y - size / 2) / radius;
      const away = Math.hypot(u, v);
      if (away > 1.02) continue;
      const seas = ease(0.42, 0.64, fbm(u * 1.9 + 4.2, v * 1.9 + 1.4, 4));
      const grain = fbm(u * 9 + 20, v * 9 + 3, 3) - 0.44;
      const light = (0.99 - seas * 0.19 + grain * 0.16) * (1 - 0.2 * away ** 3);
      const at = (y * size + x) * 4;
      image.data[at] = 255 * light;
      image.data[at + 1] = 248 * light;
      image.data[at + 2] = 226 * light;
      image.data[at + 3] = 255 * clamp((1.0 - away) * radius * 0.7);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function paintCloud(seed: number) {
  const width = 460;
  const height = 170;
  const { canvas, ctx } = sheet(width, height);
  const image = ctx.createImageData(width, height);
  const cloud = (x: number, y: number) => {
    const fade = 1 - Math.hypot((x / width - 0.5) * 2, (y / height - 0.54) * 2.1);
    return fbm(x * 0.013 + seed * 9, y * 0.03 + seed, 5) * 1.15 + fade * 0.62 - 0.78;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const thick = cloud(x, y);
      if (thick <= 0) continue;
      // Thinner above means the moon reaches this spot, which gives the cloud its volume.
      const lit = clamp(0.35 + (thick - cloud(x - 5, y - 9)) * 3.4);
      const at = (y * width + x) * 4;
      image.data[at] = lerp(46, 186, lit);
      image.data[at + 1] = lerp(58, 198, lit);
      image.data[at + 2] = lerp(104, 236, lit);
      image.data[at + 3] = 255 * clamp(thick * 2.1) * 0.74;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Snow and rock are lit pixel by pixel, so the range reads as rock instead of a cut-out. */
function paintMountains(half: number, seed: number, top: number, rise: number, far: number, depth: number): Layer {
  const width = Math.round(half * 1.5);
  const height = 300;
  const { canvas, ctx } = sheet(width, height);
  const image = ctx.createImageData(width, height);
  const step = (half * 2) / width;
  const rock = (x: number, y: number) => 1 - Math.abs(fbm(x * 0.013 + y * 0.004 + seed * 3, y * 0.0065 + seed, 4) * 2.1 - 1);
  for (let column = 0; column < width; column += 1) {
    const x = column * step - half;
    const peak = 1 - Math.abs(noise(x * 0.0052 + seed * 5, seed) * 2 - 1);
    const ridge = top + rise * (1 - peak) + (fbm(x * 0.03 + seed, seed, 4) - 0.45) * 44;
    for (let row = 0; row < height; row += 1) {
      const y = row * step - 300;
      if (y < ridge - step) continue;
      const here = rock(x, y);
      const lit = clamp(0.46 + (rock(x + 5, y + 2) - here) * 4.6);
      const bare = ease(0.5, 0.74, fbm(x * 0.024 + 40, y * 0.05 + seed, 4) + (y - ridge) * 0.0013);
      const haze = 0.12 + clamp((y - ridge) / 190) * 0.62 + far * 0.3;
      const at = (row * width + column) * 4;
      const mix = (snowDark: number, snowLight: number, stone: number, air: number) => lerp(lerp(lerp(snowDark, snowLight, lit), stone * (0.6 + lit * 0.7), bare * 0.7), air, clamp(haze));
      image.data[at] = mix(38, 176, 32, 74);
      image.data[at + 1] = mix(54, 194, 42, 84);
      image.data[at + 2] = mix(104, 236, 78, 138);
      image.data[at + 3] = 255 * clamp((y - ridge) / step);
    }
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, x: -half, y: -300, w: half * 2, h: height * step, depth };
}

function snowBank(ctx: Ctx, half: number, bottom: number, edge: (x: number) => number, colors: readonly [string, string, string]) {
  ctx.beginPath();
  ctx.moveTo(-half, bottom);
  for (let x = -half; x <= half; x += 6) ctx.lineTo(x, edge(x));
  ctx.lineTo(half, bottom);
  ctx.closePath();
  const snow = ctx.createLinearGradient(0, edge(0) - 20, 0, bottom);
  snow.addColorStop(0, colors[0]);
  snow.addColorStop(0.3, colors[1]);
  snow.addColorStop(1, colors[2]);
  ctx.fillStyle = snow;
  ctx.fill();
}

function snowRoof(ctx: Ctx, points: readonly [number, number][], thick: number) {
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  const xs = points.map(([x]) => x);
  const snow = ctx.createLinearGradient(Math.min(...xs), 0, Math.max(...xs), 0);
  snow.addColorStop(0, "#d3def7");
  snow.addColorStop(1, "#7f90c2");
  ctx.fillStyle = snow;
  ctx.strokeStyle = snow;
  ctx.lineJoin = "round";
  ctx.lineWidth = thick;
  ctx.fill();
  ctx.stroke();
}

function paintHouse(ctx: Ctx, house: House, windows: Window[], random: () => number, back: number) {
  const { x, base, w, h } = house;
  const left = x - w / 2;
  const walls = [["#6d4a44", "#3c2b3a"], ["#7d6455", "#433443"], ["#5b4a5e", "#33293f"], ["#84574a", "#48303c"]][Math.floor(random() * 4)]!;
  const wall = ctx.createLinearGradient(left, 0, left + w, 0);
  wall.addColorStop(0, walls[0]!);
  wall.addColorStop(1, walls[1]!);
  ctx.fillStyle = wall;
  const front = random() < 0.5;
  const peak = h * (front ? 0.95 : 0.72);
  ctx.beginPath();
  ctx.moveTo(left, base + 8);
  ctx.lineTo(left, base - h);
  if (front) ctx.lineTo(x, base - h - peak);
  ctx.lineTo(left + w, base - h);
  ctx.lineTo(left + w, base + 8);
  ctx.fill();
  ctx.strokeStyle = "rgba(28,18,28,.62)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(left, base - h * 0.5); ctx.lineTo(left + w, base - h * 0.5);
  ctx.moveTo(left, base - h); ctx.lineTo(left + w, base - h);
  for (const at of [0.03, 0.5, 0.97]) { ctx.moveTo(left + w * at, base); ctx.lineTo(left + w * at, base - h); }
  if (front) { ctx.moveTo(x, base - h); ctx.lineTo(x, base - h - peak * 0.8); }
  ctx.stroke();
  const over = 4;
  if (front) {
    snowRoof(ctx, [[left - over, base - h + 3], [x, base - h - peak], [left + w + over, base - h + 3], [x, base - h - peak + 5]], 4);
  } else {
    snowRoof(ctx, [[left - over, base - h + 1], [left + w * 0.13, base - h - peak], [left + w * 0.87, base - h - peak], [left + w + over, base - h + 1]], 4);
    ctx.fillStyle = "rgba(40,30,58,.55)";
    ctx.fillRect(left, base - h + 3, w, 2.4);
  }
  const chimney = { x: x + w * (random() < 0.5 ? -0.24 : 0.24), y: base - h - peak * 0.98 };
  ctx.fillStyle = "#4c3340";
  ctx.fillRect(chimney.x - 3, chimney.y - 5, 6, peak * 0.52);
  ctx.fillStyle = "#cfdaf5";
  ctx.fillRect(chimney.x - 4, chimney.y - 7, 8, 3);
  if (random() < 0.62) house.chimney = { x: chimney.x, y: chimney.y - 8 };
  const columns = Math.max(2, Math.round(w / 19));
  for (let floor = 0; floor < 2; floor += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (floor === 0 && column === Math.floor(columns / 2)) {
        ctx.fillStyle = "#2b1b26";
        ctx.fillRect(left + ((column + 0.5) / columns) * w - 3.6, base - h * 0.38, 7.2, h * 0.42);
        continue;
      }
      windows.push({ x: left + ((column + 0.5) / columns) * w, y: base - h * (floor ? 0.76 : 0.25), w: 6.6 * (1 - back * 0.2), h: 8.4 * (1 - back * 0.2), order: clamp(house.order + random() * 0.12) });
    }
  }
  if (front) windows.push({ x, y: base - h - peak * 0.36, w: 5.6, h: 7, order: clamp(house.order + 0.1) });
}

function paintChurch(ctx: Ctx, x: number, base: number, windows: Window[]) {
  const stone = ctx.createLinearGradient(x - 40, 0, x + 40, 0);
  stone.addColorStop(0, "#8d86a4");
  stone.addColorStop(1, "#46415f");
  ctx.fillStyle = stone;
  ctx.fillRect(x + 6, base - 44, 58, 52);
  snowRoof(ctx, [[x + 4, base - 43], [x + 14, base - 74], [x + 58, base - 74], [x + 68, base - 43]], 4);
  ctx.fillStyle = stone;
  ctx.fillRect(x - 14, base - 92, 27, 100);
  ctx.fillStyle = "rgba(24,18,40,.4)";
  ctx.fillRect(x - 14, base - 62, 27, 2);
  snowRoof(ctx, [[x - 17, base - 91], [x - 0.5, base - 158], [x + 16, base - 91]], 3);
  ctx.strokeStyle = "#f1cf85";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 0.5, base - 159); ctx.lineTo(x - 0.5, base - 173);
  ctx.moveTo(x - 4.5, base - 168); ctx.lineTo(x + 3.5, base - 168);
  ctx.stroke();
  windows.push({ x: x - 0.5, y: base - 78, w: 9, h: 14, order: 0.5 }, { x: x - 0.5, y: base - 42, w: 7, h: 13, order: 0.52 });
  for (const at of [22, 36, 50]) windows.push({ x: x + at, y: base - 24, w: 7, h: 15, order: 0.55 });
}

function paintWindow() {
  const { canvas, ctx } = sheet(28, 36);
  const light = ctx.createRadialGradient(14, 22, 2, 14, 18, 24);
  light.addColorStop(0, "#fff3c4");
  light.addColorStop(0.5, "#ffc765");
  light.addColorStop(1, "#ee8f38");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 28, 36);
  ctx.fillStyle = "rgba(84,42,30,.85)";
  ctx.fillRect(12.8, 0, 2.4, 36);
  ctx.fillRect(0, 15, 28, 2.4);
  ctx.strokeStyle = "rgba(60,32,30,.9)";
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 28, 36);
  return canvas;
}

function paintNearGround(ctx: Ctx, half: number, scene: Composition) {
  snowBank(ctx, half, 760, nearGround, ["#7f93cc", "#5265a6", "#1b2558"]);
  ctx.save();
  ctx.clip();
  const random = seeded(31);
  const pale = glow(206, 220, 255, 96);
  const deep = glow(26, 36, 88, 96);
  // Long soft drifts, wider the nearer they are.
  for (let index = 0; index < 150; index += 1) {
    const down = random();
    const y = 104 + down ** 1.35 * 560;
    ctx.globalAlpha = 0.06 + random() * 0.13;
    stamp(ctx, index % 2 ? pale : deep, (random() * 2 - 1) * half, y, 130 + down * 420 * random() + 60, 10 + down * 46);
  }
  ctx.globalAlpha = 1;
  // The trodden path, narrowing towards the village.
  for (let index = 0; index <= 46; index += 1) {
    const near = index / 46;
    const y = 98 + near * 330;
    const x = pathX(near, scene);
    ctx.globalAlpha = 0.24;
    stamp(ctx, deep, x, y, 34 + near * 150, 12 + near * 24);
  }
  for (let index = 0; index < 700; index += 1) {
    const down = random();
    ctx.globalAlpha = 0.1 + random() * 0.55;
    ctx.fillStyle = random() < 0.3 ? "#fff1d2" : "#ffffff";
    ctx.fillRect((random() * 2 - 1) * half, 108 + down * 500, 0.7 + down * 0.9, 0.7 + down * 0.7);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** Where the path is, `near` going from the village (0) to where the couple stop (1). */
export const pathX = (near: number, scene: Composition) => scene.couple * ease(0, 1, near) + (scene.tall ? -Math.sin(near * Math.PI) * 44 : Math.sin(near * 5.2) * 26 * (1 - near));

function paintLamp(ctx: Ctx, x: number, base: number) {
  const iron = ctx.createLinearGradient(x - 5, 0, x + 5, 0);
  iron.addColorStop(0, "#5a658f");
  iron.addColorStop(0.5, "#1b2140");
  iron.addColorStop(1, "#6b4b3c");
  ctx.fillStyle = iron;
  ctx.fillRect(x - 2.6, base - 236, 5.2, 238);
  ctx.beginPath();
  ctx.moveTo(x - 9, base + 2); ctx.lineTo(x - 4, base - 26); ctx.lineTo(x + 4, base - 26); ctx.lineTo(x + 9, base + 2);
  ctx.fill();
  ctx.fillRect(x - 6, base - 240, 12, 5);
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath();
  ctx.moveTo(x - 9, base - 240); ctx.lineTo(x - 13, base - 268); ctx.lineTo(x + 13, base - 268); ctx.lineTo(x + 9, base - 240);
  ctx.fill();
  ctx.strokeStyle = "#1b2140";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, base - 240); ctx.lineTo(x, base - 268); ctx.stroke();
  ctx.fillStyle = "#1b2140";
  ctx.beginPath();
  ctx.moveTo(x - 17, base - 267); ctx.lineTo(x, base - 285); ctx.lineTo(x + 17, base - 267);
  ctx.fill();
  ctx.fillStyle = "#e6edff";
  ctx.beginPath();
  ctx.moveTo(x - 17, base - 270); ctx.quadraticCurveTo(x - 6, base - 291, x, base - 291); ctx.quadraticCurveTo(x + 7, base - 291, x + 17, base - 270); ctx.quadraticCurveTo(x, base - 278, x - 17, base - 270);
  ctx.fill();
  // A small wreath with a red ribbon.
  for (let index = 0; index < 34; index += 1) {
    const turn = (index / 34) * TAU;
    ctx.fillStyle = index % 3 ? "#1d5a40" : "#2f7a54";
    ctx.beginPath();
    ctx.arc(x + Math.cos(turn) * 14, base - 196 + Math.sin(turn) * 14, 4.4, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "#c0263a";
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(x, base - 182); ctx.quadraticCurveTo(x + side * 13, base - 194, x + side * 13, base - 182); ctx.quadraticCurveTo(x + side * 12, base - 174, x, base - 182); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, base - 182); ctx.lineTo(x + side * 9, base - 160); ctx.lineTo(x + side * 3, base - 163); ctx.fill();
  }
}

const wait = () => new Promise<void>((resolve) => setTimeout(resolve));

/** Sky, mountains, village and snow, painted once and then only moved. */
export async function createWinterEnvironment(scene: Composition, half: number, scale: number) {
  const reach = half * 1.12 + 60;
  const sky = paintLayer(-reach, -700, reach * 2, 1200, 0.04, scale, (ctx) => paintSky(ctx, reach));
  await wait();
  const moon = paintMoon(Math.round(scene.moon.size * scale * 1.1));
  const clouds = [1, 2, 3].map(paintCloud);
  await wait();
  const farRange = paintMountains(reach, 2.3, -232, 150, 0.8, 0.1);
  await wait();
  const nearRange = paintMountains(reach, 5.1, -156, 128, 0.25, 0.17);
  await wait();

  const forest = paintLayer(-reach, -130, reach * 2, 330, 0.28, scale, (ctx) => {
    const random = seeded(12);
    const edge = (x: number) => -14 + noise(x * 0.008, 2) * -26;
    for (let x = -reach; x < reach; x += 9 + random() * 8) pine(ctx, x, edge(x) + 8 + random() * 5, 34 + random() * 40, Math.round(random() * 1e6), 0.72);
    snowBank(ctx, reach, 210, (x) => edge(x) + 10, ["#6474ad", "#56659f", "#4a588f"]);
  });
  await wait();

  const windows: Window[] = [];
  const houses: House[] = [];
  const wide = Math.max(half * 1.02 + 60, 300);
  const village = paintLayer(-wide, -190, wide * 2, 420, 0.42, scale * 1.2, (ctx) => {
    const random = seeded(44);
    const church = scene.tall ? -104 : -210;
    const row = (lift: number, gap: number, size: number, back: number) => {
      for (let x = -wide + 20; x < wide; x += gap * (0.86 + random() * 0.4)) {
        if (Math.abs(x - church - 20) < 58) continue;
        if (random() < 0.16) { pine(ctx, x, villageGround(x) - lift + 7, 50 + random() * 34, Math.round(random() * 1e6), 0.4); continue; }
        const house: House = { x, base: villageGround(x) - lift, w: (40 + random() * 20) * size, h: (27 + random() * 11) * size, order: clamp(Math.abs(x) / wide * 0.6 + random() * 0.3) };
        paintHouse(ctx, house, windows, random, back);
        houses.push(house);
      }
    };
    row(27, 52, 0.82, 1);
    paintChurch(ctx, church, villageGround(church) - 8, windows);
    houses.push({ x: church + 20, base: villageGround(church), w: 80, h: 60, order: 0.5 });
    snowBank(ctx, wide, 230, (x) => villageGround(x) - 20, ["#7384bd", "#6b7cb6", "#5a69a4"]);
    row(0, 66, 1.06, 0);
    snowBank(ctx, wide, 230, (x) => villageGround(x) + 3, ["#8495cd", "#6f80ba", "#55649f"]);
  });
  await wait();

  const middle = paintLayer(-reach, -230, reach * 2, 480, 0.68, scale * 1.15, (ctx) => {
    const random = seeded(77);
    snowBank(ctx, reach, 250, middleGround, ["#7e91c9", "#5b6dac", "#475793"]);
    const clear = scene.tall ? 118 : 300;
    const spots: [number, number][] = [];
    for (let index = 0; index < half / 14; index += 1) {
      const side = index % 2 ? 1 : -1;
      const x = side * (clear + random() ** 1.3 * Math.max(120, reach - clear));
      spots.push([x, middleGround(x) + 8 + random() * 44]);
    }
    spots.sort((one, other) => one[1] - other[1]);
    for (const [x, y] of spots) pine(ctx, x, y, (110 + random() * 96 + (y - 20)) * (scene.tall ? 0.74 : 1), Math.round(random() * 1e6), 0.18);
  });
  await wait();

  const near = paintLayer(-reach, 20, reach * 2, 740, 1, scale * 1.2, (ctx) => paintNearGround(ctx, reach, scene));
  const lampBase = 262;
  const lamp = paintLayer(scene.lamp - 24, lampBase - 296, 48, 304, 1, scale * 1.5, (ctx) => paintLamp(ctx, scene.lamp, lampBase));
  await wait();

  // Branches close to the lens frame the picture; a soft edge keeps the eye on the couple.
  const frame = paintLayer(-reach * 1.35, -260, reach * 2.7, 900, 1.35, scale * 0.42, (ctx) => {
    const edge = half * (scene.tall ? 1.16 : 1.04);
    ctx.filter = `blur(${scene.tall ? 2 : 3}px)`;
    pine(ctx, -edge - 24, 520, 470, 5, 0);
    pine(ctx, edge + 30, 545, 420, 9, 0);
    if (!scene.tall) { pine(ctx, -edge + 80, 600, 330, 15, 0); pine(ctx, edge - 70, 615, 300, 16, 0); }
    ctx.filter = "none";
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(8,14,40,.6)";
    ctx.fillRect(-reach * 1.35, -260, reach * 2.7, 900);
  });

  const paneOff = "#1c1c38";
  const pane = paintWindow();
  const warm = glow(255, 176, 84);
  const cool = glow(196, 214, 255);
  const smoke = glow(170, 180, 218);
  const random = seeded(90);
  const twinkles = Array.from({ length: Math.round(clamp(half / 5, 60, 170)) }, () => ({ x: (random() * 2 - 1) * reach, y: -690 + random() ** 1.2 * 560, size: 3.4 + random() ** 3 * 9, speed: 0.6 + random() * 1.8, phase: random() * TAU }));
  const smoking = houses.filter((house) => house.chimney).slice(0, 10);

  return {
    sky, farRange, nearRange, forest, village, middle, near, lamp, frame,
    warm,
    drawStars(ctx: Ctx, time: number) {
      ctx.globalCompositeOperation = "lighter";
      for (const star of twinkles) {
        ctx.globalAlpha = 0.35 + 0.5 * Math.sin(time * star.speed + star.phase) ** 2;
        stamp(ctx, cool, star.x, star.y, star.size * 1.7);
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    },
    /** One shooting star about every eleven seconds, never in the same place. */
    drawShootingStar(ctx: Ctx, time: number) {
      const turn = Math.floor((time + 8.4) / 11);
      const age = (time + 8.4) % 11;
      if (age > 1.1) return;
      const p = age / 1.1;
      const side = noise(turn * 7.3, 1);
      const x = lerp(-half * 0.2, half * 0.95, side) - p * 260;
      const y = -640 + noise(turn * 3.1, 4) * 130 + p * 120;
      const trail = ctx.createLinearGradient(x, y, x + 120, y - 55);
      const alpha = Math.sin(p * Math.PI);
      trail.addColorStop(0, `rgba(255,250,232,${alpha})`);
      trail.addColorStop(1, "rgba(200,216,255,0)");
      ctx.strokeStyle = trail;
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 120, y - 55); ctx.stroke();
      ctx.globalAlpha = alpha;
      stamp(ctx, cool, x, y, 20);
      ctx.globalAlpha = 1;
    },
    drawMoon(ctx: Ctx, time: number) {
      const { x, y, size } = scene.moon;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.5 + 0.03 * Math.sin(time * 0.6);
      stamp(ctx, cool, x, y, size * 6.4);
      ctx.globalAlpha = 0.6;
      stamp(ctx, cool, x, y, size * 2.7);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.drawImage(moon, x - size / 2, y - size / 2, size, size);
    },
    drawClouds(ctx: Ctx, time: number) {
      const span = reach * 2 + 520;
      for (let index = 0; index < 5; index += 1) {
        const size = 0.85 + noise(index * 3.7, 2) * 0.8;
        const travel = (index * span * 0.37 + time * (3.4 + index * 1.3)) % span;
        ctx.globalAlpha = 0.42 + noise(index, 9) * 0.26;
        stamp(ctx, clouds[index % 3]!, travel - span / 2, -480 + index * 74, 460 * size, 150 * size);
      }
      ctx.globalAlpha = 1;
    },
    drawVillageLife(ctx: Ctx, time: number, lit: number) {
      for (const window of windows) {
        const on = ease(window.order * 0.86, window.order * 0.86 + 0.1, lit);
        if (on < 1) { ctx.fillStyle = paneOff; ctx.fillRect(window.x - window.w / 2, window.y - window.h / 2, window.w, window.h); }
        if (on > 0) { ctx.globalAlpha = on; stamp(ctx, pane, window.x, window.y, window.w, window.h); ctx.globalAlpha = 1; }
      }
      ctx.globalCompositeOperation = "lighter";
      for (const [index, house] of houses.entries()) {
        const on = ease(house.order * 0.86, house.order * 0.86 + 0.14, lit) * (0.93 + 0.07 * Math.sin(time * 2.1 + index * 1.9));
        if (on <= 0) continue;
        ctx.globalAlpha = 0.3 * on;
        stamp(ctx, warm, house.x, house.base - house.h * 0.45, house.w * 2.3, house.h * 2.7);
        ctx.globalAlpha = 0.4 * on;
        stamp(ctx, warm, house.x, house.base + 13, house.w * 2, 26);
      }
      ctx.globalCompositeOperation = "source-over";
      for (const [index, house] of smoking.entries()) {
        for (let puff = 0; puff < 7; puff += 1) {
          const age = (time * 0.13 + puff / 7 + index * 0.31) % 1;
          ctx.globalAlpha = 0.34 * Math.sin(age * Math.PI) * lit;
          stamp(ctx, smoke, house.chimney!.x + age * age * 34 + Math.sin(age * 7 + index) * 4, house.chimney!.y - age * 76, 9 + age * 44);
        }
      }
      ctx.globalAlpha = 1;
    },
    drawLampLight(ctx: Ctx, time: number, on: number) {
      ctx.globalCompositeOperation = "lighter";
      const flame = on * (0.95 + 0.05 * Math.sin(time * 3.3) * Math.sin(time * 1.7));
      ctx.globalAlpha = 0.85 * flame;
      stamp(ctx, warm, scene.lamp, lampBase - 254, 210);
      ctx.globalAlpha = 0.34 * flame;
      stamp(ctx, warm, scene.lamp, lampBase - 220, 560);
      ctx.globalAlpha = 0.5 * flame;
      stamp(ctx, warm, scene.lamp, lampBase + 12, 420, 110);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    },
    dispose() {
      // Safari keeps canvas memory until the size is zero.
      for (const canvas of [sky, farRange, nearRange, forest, village, middle, near, lamp, frame].map((layer) => layer.canvas).concat(moon, clouds)) canvas.width = canvas.height = 0;
    },
  };
}

export type WinterEnvironment = Awaited<ReturnType<typeof createWinterEnvironment>>;
