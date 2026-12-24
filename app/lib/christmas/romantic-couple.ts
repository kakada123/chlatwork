import { sample, type Composition, type Track } from "./cinematic-timeline.ts";
import { TAU, clamp, ease, glow, lerp, sheet, stamp, type Ctx } from "./paint.ts";
import { pathX } from "./winter-environment.ts";

/** They stand in their own space: feet at 0, up is negative, he is about 225 tall. */
const BOX = { left: -120, top: -250, width: 240, height: 275 };

const SKIN = { light: "#f6cfab", mid: "#e9b48c", shade: "#c98a68" };

const WALK: Track = [[3.6, 0], [11.6, 1]];
const HOLD: Track = [[8.2, 0], [10.4, 1], [13.4, 1], [15.4, 0]];
const WATCH: Track = [[13.3, 0], [15.6, 1], [20.8, 1], [22.6, 0]];
const GAZE: Track = [[21, 0], [23, 1]];
const HUG: Track = [[24.6, 0], [28.6, 1]];

interface Point { x: number; y: number }
interface Face { turn: number; tilt: number; blink: number; smile: number; look: number }

const at = (from: Point, to: Point, amount: number): Point => ({ x: lerp(from.x, to.x, amount), y: lerp(from.y, to.y, amount) });

function blinkAt(time: number, offset: number) {
  const beat = (time + offset) % 4.3;
  return beat < 0.2 ? Math.sin((beat / 0.2) * Math.PI) : 0;
}

function sleeve(ctx: Ctx, shoulder: Point, hand: Point, bend: number, width: number, colors: readonly [string, string], cuff: string, mitten: string) {
  const middle = { x: (shoulder.x + hand.x) / 2, y: (shoulder.y + hand.y) / 2 };
  const away = Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y) || 1;
  const elbow = { x: middle.x - ((hand.y - shoulder.y) / away) * bend, y: middle.y + ((hand.x - shoulder.x) / away) * bend };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [color, wide, shift] of [[colors[1], width, 0], [colors[0], width * 0.66, -width * 0.12]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.beginPath();
    ctx.moveTo(shoulder.x + shift, shoulder.y + shift);
    ctx.quadraticCurveTo(elbow.x + shift, elbow.y + shift, hand.x + shift, hand.y + shift);
    ctx.stroke();
  }
  const angle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(angle);
  ctx.fillStyle = mitten;
  ctx.beginPath(); ctx.ellipse(9, 0, 8.4, 7.2, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(6, -6, 3.2, 4.6, 0.7, 0, TAU); ctx.fill();
  ctx.fillStyle = cuff;
  ctx.beginPath(); ctx.roundRect(-4, -width * 0.56, 8.5, width * 1.12, 4); ctx.fill();
  ctx.restore();
}

function boot(ctx: Ctx, x: number, lift: number, turn: number, top: number, color: string, trim: string) {
  const y = -lift;
  ctx.fillStyle = "#262338";
  ctx.beginPath(); ctx.roundRect(x - 8, top, 16, y - top - 12, 5); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 9.5, y - 27);
  ctx.lineTo(x + 9.5, y - 27);
  ctx.quadraticCurveTo(x + 10 + turn * 3, y - 12, x + 11 + turn * 8, y - 6);
  ctx.quadraticCurveTo(x + 11 + turn * 8, y + 1, x + turn * 4, y + 1);
  ctx.quadraticCurveTo(x - 11 + turn * 8, y + 1, x - 11 + turn * 8, y - 6);
  ctx.quadraticCurveTo(x - 10 + turn * 3, y - 12, x - 9.5, y - 27);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.roundRect(x - 11, y - 31, 22, 8, 4); ctx.fill();
}

function features(ctx: Ctx, face: Face, her: boolean) {
  const { turn, blink, smile, look } = face;
  const shift = turn * 11;
  const gap = 10.6 * (1 - Math.abs(turn) * 0.2);
  for (const side of [-1, 1]) {
    const narrow = 1 - clamp(side * turn) * 0.32;
    const x = shift + side * gap;
    const y = 4;
    ctx.strokeStyle = "#3a2024";
    ctx.lineCap = "round";
    if (blink > 0.72) {
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 5 * narrow, y + 1); ctx.quadraticCurveTo(x, y + 5.4, x + 5 * narrow, y + 1); ctx.stroke();
      if (her) for (const lash of [-1, 1]) { ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + lash * 4.6 * narrow, y + 1.6); ctx.lineTo(x + lash * 7 * narrow, y + 3.4); ctx.stroke(); }
    } else {
      const open = 1 - blink;
      ctx.fillStyle = "#2b181d";
      ctx.beginPath(); ctx.ellipse(x, y, (her ? 4.1 : 3.5) * narrow, (her ? 5.4 : 4.6) * open, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#6d3f34";
      ctx.beginPath(); ctx.ellipse(x + look, y + 1.8 * open, 2.5 * narrow, 2.4 * open, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(x + look * 0.6 + 1.1, y - 1.9 * open, 1.5 * open, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x + look * 0.6 - 1.3, y + 1.6 * open, 0.7 * open, 0, TAU); ctx.fill();
      if (her) { ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(x - 4.6 * narrow, y - 3.4 * open); ctx.quadraticCurveTo(x, y - 7.4 * open, x + 5 * narrow, y - 3.6 * open); ctx.lineTo(x + side * 6.8 * narrow, y - 5 * open); ctx.stroke(); }
    }
    ctx.strokeStyle = her ? "#4c2c2a" : "#241a22";
    ctx.lineWidth = her ? 1.4 : 2.2;
    ctx.beginPath(); ctx.moveTo(x - 4.6 * narrow, y - (her ? 9.6 : 8.6)); ctx.quadraticCurveTo(x, y - (her ? 12 : 11), x + 4.8 * narrow, y - (her ? 9.8 : 9)); ctx.stroke();
    const blush = ctx.createRadialGradient(x + side * 5, y + 9, 0, x + side * 5, y + 9, 7.6);
    blush.addColorStop(0, her ? "rgba(240,92,100,.52)" : "rgba(232,96,88,.32)");
    blush.addColorStop(1, "rgba(240,96,100,0)");
    ctx.fillStyle = blush;
    ctx.fillRect(x + side * 5 - 8, y + 1, 16, 16);
  }
  ctx.strokeStyle = "#b8694f";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(shift + turn * 4.4 - 1.4, 11.2); ctx.quadraticCurveTo(shift + turn * 5.4, 12.8, shift + turn * 4.4 + 1.6, 11.2); ctx.stroke();
  ctx.strokeStyle = her ? "#b5343f" : "#8c3d36";
  ctx.lineWidth = her ? 2 : 1.7;
  const wide = 4.6 + smile * 2.4;
  ctx.beginPath(); ctx.moveTo(shift + turn * 2 - wide, 16.4); ctx.quadraticCurveTo(shift + turn * 2, 17.4 + smile * 4.4, shift + turn * 2 + wide, 16.4); ctx.stroke();
}

function skull(ctx: Ctx, turn: number) {
  const skin = ctx.createRadialGradient(turn * 8 - 6, -4, 4, turn * 5, 2, 34);
  skin.addColorStop(0, SKIN.light);
  skin.addColorStop(0.62, SKIN.mid);
  skin.addColorStop(1, SKIN.shade);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(turn * 5 - 25, -4);
  ctx.bezierCurveTo(turn * 5 - 26, 14, turn * 6 - 14, 27, turn * 7, 27);
  ctx.bezierCurveTo(turn * 6 + 14, 27, turn * 5 + 26, 14, turn * 5 + 25, -4);
  ctx.bezierCurveTo(turn * 5 + 24, -30, turn * 5 - 24, -30, turn * 5 - 25, -4);
  ctx.fill();
}

function drawHisHead(ctx: Ctx, x: number, y: number, face: Face) {
  const { turn } = face;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(face.tilt);
  ctx.fillStyle = SKIN.shade;
  ctx.fillRect(-9, 14, 18, 20);
  const hair = ctx.createLinearGradient(-26, -34, 24, 14);
  hair.addColorStop(0, "#4a3a44");
  hair.addColorStop(0.5, "#231a24");
  hair.addColorStop(1, "#130f18");
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(-turn * 3, -7, 29.5, 27.5, 0, 0, TAU);
  ctx.fill();
  skull(ctx, turn);
  for (const side of [-1, 1]) {
    if (side * turn > 0.35) continue;
    ctx.fillStyle = SKIN.mid;
    ctx.beginPath(); ctx.ellipse(side * 25.4 - turn * 6, 5, 4.6, 6.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(160,84,66,.5)";
    ctx.beginPath(); ctx.ellipse(side * 25.4 - turn * 6, 5.4, 2.2, 3.8, 0, 0, TAU); ctx.fill();
  }
  features(ctx, face, false);
  // A soft side-swept fringe, short above the ears.
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.moveTo(-28 - turn * 2, 3);
  ctx.bezierCurveTo(-34 - turn * 2, -22, -20, -41, 4, -39);
  ctx.bezierCurveTo(26, -39, 34 - turn, -20, 28 - turn * 2, 2);
  ctx.bezierCurveTo(26 + turn * 2, -4, 24 + turn * 3, -9, 21 + turn * 4, -13);
  ctx.bezierCurveTo(16 + turn * 4, -9, 9 + turn * 4, -9, 4 + turn * 4, -13);
  ctx.bezierCurveTo(-1 + turn * 4, -7, -9 + turn * 4, -6, -14 + turn * 4, -11);
  ctx.bezierCurveTo(-19 + turn * 3, -8, -23 + turn * 2, -3, -28 - turn * 2, 3);
  ctx.fill();
  ctx.strokeStyle = "rgba(150,140,176,.34)";
  ctx.lineWidth = 1.8;
  for (const strand of [0, 1, 2]) { ctx.beginPath(); ctx.moveTo(-13 + strand * 9, -35 + strand); ctx.quadraticCurveTo(-23 + strand * 11, -26, -20 + strand * 11 + turn * 3, -15); ctx.stroke(); }
  ctx.restore();
}

function drawHerHair(ctx: Ctx, x: number, y: number, face: Face, sway: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(face.tilt * 0.5);
  const hair = ctx.createLinearGradient(-32, 0, 32, 0);
  hair.addColorStop(0, "#5d3a34");
  hair.addColorStop(0.5, "#33201f");
  hair.addColorStop(1, "#20141a");
  ctx.fillStyle = hair;
  const back = -face.turn * 6;
  ctx.beginPath();
  ctx.moveTo(-26 + back, -14);
  ctx.bezierCurveTo(-39 + back, 14, -35 + back + sway, 42, -33 + back + sway, 66);
  ctx.bezierCurveTo(-24 + back + sway, 75, -14 + back, 70, back, 71);
  ctx.bezierCurveTo(14 + back, 70, 24 + back + sway, 75, 33 + back + sway, 66);
  ctx.bezierCurveTo(35 + back + sway, 42, 39 + back, 14, 26 + back, -14);
  ctx.fill();
  ctx.restore();
}

function drawHerHead(ctx: Ctx, x: number, y: number, face: Face) {
  const { turn } = face;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(face.tilt);
  skull(ctx, turn);
  features(ctx, face, true);
  const hair = ctx.createLinearGradient(-30, -20, 30, 20);
  hair.addColorStop(0, "#6b443b");
  hair.addColorStop(0.55, "#372221");
  hair.addColorStop(1, "#20141a");
  ctx.fillStyle = hair;
  // Two locks frame the face, with thin bangs under the hat.
  for (const side of [-1, 1]) {
    const edge = side * 27 - turn * 2;
    ctx.beginPath();
    ctx.moveTo(edge - side * 11, -17);
    ctx.bezierCurveTo(edge - side * 7 + turn * 3, -4, edge - side * 6, 12, edge - side * 1, 32);
    ctx.bezierCurveTo(edge + side * 8, 24, edge + side * 7, 0, edge + side * 2, -19);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-25 + turn * 3, -19);
  for (let lock = 0; lock < 6; lock += 1) {
    const from = -23 + lock * 7.8 + turn * 4;
    ctx.quadraticCurveTo(from + 1, -8 + Math.abs(lock - 2.5) * -0.6, from + 4, -6.5 - (lock % 2) * 1.6);
    ctx.quadraticCurveTo(from + 7, -11, from + 7.6, -17);
  }
  ctx.fill();
  const wool = ctx.createLinearGradient(-28, -46, 28, -12);
  wool.addColorStop(0, "#fffaf0");
  wool.addColorStop(0.6, "#eadccb");
  wool.addColorStop(1, "#b7a4ab");
  ctx.fillStyle = wool;
  ctx.beginPath();
  ctx.moveTo(-28, -17);
  ctx.bezierCurveTo(-31, -50, 31, -50, 28, -17);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(150,122,120,.36)";
  ctx.lineWidth = 1.5;
  for (let rib = -3; rib <= 3; rib += 1) { ctx.beginPath(); ctx.moveTo(rib * 7.4, -18); ctx.quadraticCurveTo(rib * 6.6, -34, rib * 2.4, -41); ctx.stroke(); }
  ctx.fillStyle = wool;
  ctx.beginPath(); ctx.roundRect(-30.5, -25, 61, 12.5, 6); ctx.fill();
  for (let rib = -6; rib <= 6; rib += 1) { ctx.beginPath(); ctx.moveTo(rib * 4.5, -23); ctx.lineTo(rib * 4.5, -14.5); ctx.stroke(); }
  for (let puff = 0; puff < 11; puff += 1) {
    const turnBy = (puff / 11) * TAU;
    ctx.fillStyle = puff % 2 ? "#fffdf8" : "#e8dccf";
    ctx.beginPath(); ctx.arc(Math.cos(turnBy) * 5.4, -47 + Math.sin(turnBy) * 5, 5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawHisBody(ctx: Ctx, x: number, turn: number, stride: number, breath: number) {
  const left = Math.max(0, Math.sin(stride));
  const right = Math.max(0, -Math.sin(stride));
  boot(ctx, x - 12, left * 9, turn, -62, "#4a3028", "#6a473a");
  boot(ctx, x + 12, right * 9, turn, -62, "#4a3028", "#6a473a");
  const shoulders = 31 * (1 - Math.abs(turn) * 0.1) + breath;
  const coat = ctx.createLinearGradient(x - 34, 0, x + 34, 0);
  coat.addColorStop(0, "#c69a68");
  coat.addColorStop(0.45, "#a9773f");
  coat.addColorStop(1, "#6d4428");
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 13, -157);
  ctx.bezierCurveTo(x - 27, -155, x - shoulders, -147, x - shoulders - 1, -132);
  ctx.bezierCurveTo(x - shoulders + 1, -100, x - 31, -78, x - 34, -48);
  ctx.quadraticCurveTo(x, -39, x + 34, -48);
  ctx.bezierCurveTo(x + 31, -78, x + shoulders - 1, -100, x + shoulders + 1, -132);
  ctx.bezierCurveTo(x + shoulders, -147, x + 27, -155, x + 13, -157);
  ctx.fill();
  const seam = x + turn * 15;
  ctx.strokeStyle = "rgba(72,40,24,.58)";
  ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.moveTo(seam, -146); ctx.quadraticCurveTo(seam + turn * 3, -95, seam + turn, -45); ctx.stroke();
  ctx.fillStyle = "#4e2f22";
  for (const y of [-118, -100, -82]) { ctx.beginPath(); ctx.arc(seam + 6, y, 2.5, 0, TAU); ctx.fill(); }
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + side * 14 + turn * 9, -84); ctx.lineTo(x + side * 24 + turn * 5, -87); ctx.stroke(); }
}

function drawHisScarf(ctx: Ctx, x: number, turn: number, sway: number) {
  const red = ctx.createLinearGradient(x - 22, 0, x + 22, 0);
  red.addColorStop(0, "#df4353");
  red.addColorStop(1, "#8c1228");
  ctx.fillStyle = red;
  ctx.beginPath(); ctx.roundRect(x + turn * 9 - 12, -152, 12.5, 45 + sway, 4); ctx.fill();
  ctx.strokeStyle = "#8c1228";
  ctx.lineWidth = 1.6;
  for (let thread = 0; thread < 4; thread += 1) { ctx.beginPath(); ctx.moveTo(x + turn * 9 - 10 + thread * 3, -107 + sway); ctx.lineTo(x + turn * 9 - 10 + thread * 3, -101 + sway); ctx.stroke(); }
  ctx.fillStyle = red;
  ctx.beginPath(); ctx.roundRect(x - 22, -165, 44, 18, 9); ctx.fill();
  ctx.strokeStyle = "rgba(255,190,180,.3)";
  ctx.beginPath(); ctx.moveTo(x - 17, -158); ctx.quadraticCurveTo(x, -151, x + 17, -158); ctx.stroke();
}

function drawHerBody(ctx: Ctx, x: number, turn: number, stride: number, breath: number, sway: number) {
  const left = Math.max(0, -Math.sin(stride));
  const right = Math.max(0, Math.sin(stride));
  boot(ctx, x - 10.5, left * 8, turn, -54, "#8a5a44", "#f3e8dc");
  boot(ctx, x + 10.5, right * 8, turn, -54, "#8a5a44", "#f3e8dc");
  const coat = ctx.createLinearGradient(x - 36, 0, x + 38, 0);
  coat.addColorStop(0, "#ef5664");
  coat.addColorStop(0.45, "#cb2238");
  coat.addColorStop(1, "#7e0f28");
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 11, -137);
  ctx.bezierCurveTo(x - 24 - breath, -135, x - 27 - breath, -124, x - 25 - breath, -108);
  ctx.bezierCurveTo(x - 23, -94, x - 34, -72, x - 40 + sway, -44);
  ctx.quadraticCurveTo(x, -34, x + 40 + sway, -44);
  ctx.bezierCurveTo(x + 34, -72, x + 23, -94, x + 25 + breath, -108);
  ctx.bezierCurveTo(x + 27 + breath, -124, x + 24 + breath, -135, x + 11, -137);
  ctx.fill();
  ctx.strokeStyle = "rgba(96,8,28,.42)";
  ctx.lineWidth = 1.6;
  for (const fold of [-0.55, 0.1, 0.62]) { ctx.beginPath(); ctx.moveTo(x + fold * 20, -92); ctx.quadraticCurveTo(x + fold * 27, -70, x + fold * 34 + sway, -46); ctx.stroke(); }
  ctx.fillStyle = "#6d0f24";
  ctx.beginPath(); ctx.roundRect(x - 24, -99, 48, 6.5, 3); ctx.fill();
  ctx.fillStyle = "#f0cd86";
  ctx.beginPath(); ctx.roundRect(x + turn * 12 - 4.5, -100.5, 9, 9.5, 2.5); ctx.fill();
  ctx.fillStyle = "#f8efe4";
  for (let tuft = -7; tuft <= 7; tuft += 1) { ctx.beginPath(); ctx.arc(x + tuft * 5.7 + sway, -41.5 + (1 - (tuft / 7) ** 2) * 4.6, 5.6, 0, TAU); ctx.fill(); }
  for (const y of [-120, -110]) { ctx.fillStyle = "#f0cd86"; ctx.beginPath(); ctx.arc(x + turn * 12, y, 2.3, 0, TAU); ctx.fill(); }
}

function drawHerCollar(ctx: Ctx, x: number) {
  for (let tuft = -6; tuft <= 6; tuft += 1) {
    ctx.fillStyle = tuft % 2 ? "#fffaf2" : "#e9dccf";
    ctx.beginPath(); ctx.arc(x + tuft * 3.7, -134 + (1 - (tuft / 6) ** 2) * 7, 6.2, 0, TAU); ctx.fill();
  }
}

/** Two people, drawn afresh each frame so that they breathe, blink, walk, look and hold each other. */
export function createRomanticCouple(scene: Composition, scale: number) {
  const size = scale * 1.62;
  const body = sheet(BOX.width * size, BOX.height * size);
  const shadow = glow(12, 17, 58);
  const edge = sheet(BOX.width * size, BOX.height * size);

  function paint(ctx: Ctx, time: number, still: boolean) {
    const walk = sample(WALK, time);
    const walking = still ? 0 : ease(3.4, 4.4, time) * (1 - ease(10.7, 11.7, time));
    const stride = time * 6.1;
    const hold = sample(HOLD, time);
    const watch = sample(WATCH, time);
    const gaze = sample(GAZE, time);
    const hug = sample(HUG, time);
    const close = Math.max(watch * 0.5, hug);
    const breath = Math.sin(time * 1.7) * 0.7;
    const rock = Math.sin(time * 0.72) * hug;
    const wind = Math.sin(time * 1.15) * 2.2;
    const shy = ease(9.2, 10.4, time) * (1 - ease(12.2, 13.2, time));

    const hisX = lerp(-39, -27, close);
    const herX = lerp(37, 24, close);
    const hisTurn = lerp(lerp(lerp(shy * 0.45, 0.74, watch), 0.8, gaze), 0.5, hug);
    const herTurn = lerp(lerp(-shy * 0.5, 0.66, watch), lerp(-0.82, -0.62, hug), gaze);
    const smile = 0.45 + 0.4 * Math.max(shy, watch, gaze);
    const his: Face = { turn: hisTurn, tilt: shy * 0.05 + watch * 0.05 + gaze * (1 - hug) * 0.07 + hug * 0.13, blink: Math.max(blinkAt(time, 0), ease(0.72, 1, hug)), smile, look: hisTurn * 1.2 };
    const her: Face = { turn: herTurn, tilt: -shy * 0.07 - watch * 0.22 - gaze * (1 - hug) * 0.03 - hug * 0.13, blink: Math.max(blinkAt(time, 1.9), ease(0.62, 0.95, hug)), smile, look: herTurn * 1.2 };

    const hisBob = Math.abs(Math.sin(stride)) * 3.2 * walking;
    const herBob = Math.abs(Math.sin(stride + 0.4)) * 2.8 * walking;
    const swing = Math.sin(stride) * 8 * walking;

    const hisHead = { x: hisX - watch * 3 - hug * 5, y: -184 - hisBob + breath * 0.5 - hug * 3 };
    const herHead = { x: herX - watch * 5 - hug * 9, y: -160 - herBob + breath * 0.5 + watch * 3 + hug * 11 };

    const meet = { x: 0, y: -66 };
    const hisOuter = at({ x: hisX - 37, y: -77 + swing * 0.3 }, { x: hisX - 30, y: -84 }, Math.max(watch, gaze));
    const herOuter = at(at({ x: herX + 33, y: -70 - swing * 0.3 }, { x: herX + 6, y: -98 }, Math.max(watch, gaze * 0.6)), { x: hisX + 13, y: -88 }, hug);
    const hisInner = at(at(at({ x: hisX + 34, y: -76 - swing * 0.3 }, meet, hold), { x: herX + 20, y: -101 }, watch), at({ x: herX - 8, y: -92 }, { x: herX + 17, y: -97 }, hug), gaze);
    const herInner = at(at({ x: herX - 31, y: -70 + swing * 0.3 }, meet, hold), at({ x: hisX + 14, y: -100 }, { x: hisX - 17, y: -99 }, hug), Math.max(gaze, watch * 0.4));

    const camel = ["#bb8c58", "#8a5b32"] as const;
    const crimson = ["#d83a4c", "#981730"] as const;
    ctx.save();
    ctx.rotate(rock * 0.012);

    ctx.save();
    ctx.translate(0, -hisBob);
    if (hug <= 0.02) sleeve(ctx, { x: hisX - 25, y: -139 }, hisOuter, 7, 18, camel, "#7a4e2c", "#3b3350");
    ctx.restore();
    ctx.save();
    ctx.translate(0, -hisBob * 0.4);
    drawHisBody(ctx, hisX, his.turn, stride * (walking > 0 ? 1 : 0), breath * 0.6);
    ctx.restore();
    // His far arm reaches round her waist and disappears behind her coat.
    if (hug > 0.02) sleeve(ctx, { x: hisX - 25, y: -139 }, at(hisOuter, { x: herX - 6, y: -86 }, hug), 11, 18, camel, "#7a4e2c", "#3b3350");
    // Her far arm goes round him, so it lies over his coat but under her own.
    if (gaze > 0.02) sleeve(ctx, { x: herX - 15, y: -122 }, herInner, -5, 15, crimson, "#fff6ea", "#fbf2e6");
    drawHerHair(ctx, herHead.x, herHead.y, her, wind);
    ctx.save();
    ctx.translate(0, -herBob * 0.4);
    drawHerBody(ctx, herX, her.turn, stride * (walking > 0 ? 1 : 0), breath * 0.5, wind * 0.7);
    ctx.restore();
    if (gaze <= 0.02) sleeve(ctx, { x: herX - 18, y: -121 }, herInner, -5, 15, crimson, "#fff6ea", "#fbf2e6");
    drawHisScarf(ctx, hisX, his.turn, wind * 0.6);
    drawHerCollar(ctx, herX - hug * 4);

    const hisArm = () => sleeve(ctx, { x: hisX + 23, y: -138 }, hisInner, lerp(-6, 9, Math.max(watch, gaze)), 18, camel, "#7a4e2c", "#3b3350");
    if (watch > 0.02 && gaze < 0.02) {
      // While they watch the tree only his hand shows, resting on her far arm.
      sleeve(ctx, { x: lerp(hisX + 23, herX + 15, watch), y: lerp(-138, -112, watch) }, hisInner, 3, 18, camel, "#7a4e2c", "#3b3350");
      drawHerCollar(ctx, herX);
    } else if (gaze < 0.02) hisArm();
    sleeve(ctx, { x: herX + 19, y: -121 }, herOuter, lerp(-5, 9, Math.max(watch, gaze)), 15, crimson, "#fff6ea", "#fbf2e6");
    // His near arm lies over hers but under her cheek.
    if (gaze >= 0.02) { hisArm(); drawHerCollar(ctx, herX - hug * 5); }
    drawHisHead(ctx, hisHead.x, hisHead.y, his);
    if (hug > 0.3) drawHisScarf(ctx, hisX, his.turn, wind * 0.6);
    drawHerHead(ctx, herHead.x, herHead.y, her);
    ctx.restore();
    return { walk, walking };
  }

  return {
    /** Where they are and how large, so light and snow can gather round them. */
    place(time: number) {
      const near = sample(WALK, time);
      return { x: pathX(near, scene), y: lerp(112, 338, near ** 1.25), size: lerp(0.24, 1, near ** 1.1) };
    },
    draw(ctx: Ctx, time: number, warmth: number, still: boolean) {
      const spot = this.place(time);
      const { ctx: art, canvas } = body;
      art.setTransform(1, 0, 0, 1, 0, 0);
      art.globalCompositeOperation = "source-over";
      art.clearRect(0, 0, canvas.width, canvas.height);
      art.setTransform(size, 0, 0, size, -BOX.left * size, -BOX.top * size);
      paint(art, time, still);

      // Moonlight on the left and the tree's gold on the right tie them to the scene.
      art.globalCompositeOperation = "source-atop";
      const night = art.createLinearGradient(-70, 0, 75, 0);
      night.addColorStop(0, "rgba(46,66,150,.34)");
      night.addColorStop(0.42, "rgba(24,26,76,.16)");
      night.addColorStop(1, `rgba(255,150,60,${0.05 + warmth * 0.17})`);
      art.fillStyle = night;
      art.fillRect(BOX.left, BOX.top, BOX.width, BOX.height);
      const foot = art.createLinearGradient(0, -110, 0, 0);
      foot.addColorStop(0, "rgba(18,22,66,0)");
      foot.addColorStop(1, "rgba(18,22,66,.38)");
      art.fillStyle = foot;
      art.fillRect(BOX.left, BOX.top, BOX.width, BOX.height);

      // A thin rim: their own outline, minus itself moved a little.
      const rim = edge.ctx;
      const shift = size * 1.5;
      for (const [side, color, alpha] of [[1, "#ffc977", 0.3 + warmth * 0.6], [-1, "#a9c2ff", 0.55]] as const) {
        rim.globalCompositeOperation = "source-over";
        rim.clearRect(0, 0, canvas.width, canvas.height);
        rim.drawImage(canvas, 0, 0);
        rim.globalCompositeOperation = "destination-out";
        rim.drawImage(canvas, -side * shift, shift * 0.7);
        rim.globalCompositeOperation = "source-in";
        rim.fillStyle = color;
        rim.fillRect(0, 0, canvas.width, canvas.height);
        art.save();
        art.setTransform(1, 0, 0, 1, 0, 0);
        art.globalAlpha = alpha;
        art.drawImage(edge.canvas, 0, 0);
        art.restore();
      }

      ctx.save();
      ctx.translate(spot.x, spot.y);
      ctx.scale(spot.size, spot.size);
      stamp(ctx, shadow, -8, 2, 250, 46);
      stamp(ctx, shadow, 0, 1, 190, 26);
      ctx.drawImage(canvas, BOX.left, BOX.top, BOX.width, BOX.height);
      ctx.restore();
    },
    dispose() { body.canvas.width = body.canvas.height = edge.canvas.width = edge.canvas.height = 0; },
  };
}

export type RomanticCouple = ReturnType<typeof createRomanticCouple>;
