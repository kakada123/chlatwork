import { OUTFITS, type OutfitName } from "./outfits";
import { finish } from "./finish";

/** Numbers a timeline moves. Drawing reads only this, so any moment of an animation can be shown on its own. */
export type PropPose = { x: number; y: number; r: number; sx: number; sy: number; o: number };
export type Pose = {
  /** The whole character with everything it holds: jumps and landings never separate hands from props. */
  all: { x: number; y: number; sx: number; sy: number };
  body: { x: number; y: number; r: number; sx: number; sy: number };
  head: { x: number; y: number; r: number };
  eye: { x: number; y: number; open: number; happy: number };
  brow: { o: number; y: number; tilt: number };
  mouth: { smile: number; open: number };
  /** Follows the pointer, on top of whatever the story does with the eyes. */
  gaze: { x: number; y: number };
  lh: { x: number; y: number };
  rh: { x: number; y: number };
  lf: { x: number; y: number };
  rf: { x: number; y: number };
  p: Record<string, PropPose>;
};

export type PropDef = {
  /** SVG drawn around its own 0,0. */
  art: string;
  at: [x: number, y: number];
  layer?: "back" | "front" | "top";
  r?: number;
  s?: number;
  hidden?: boolean;
  /** Stands on the floor by itself, so it stays put when the character jumps. */
  ground?: boolean;
};
export type RestPose = {
  l?: [number, number];
  r?: [number, number];
  look?: [number, number];
  head?: number;
};

const FLOOR = 138;
const SHOULDER = { l: { x: 63, y: 94 }, r: { x: 97, y: 94 } };
const ARM = 24;
/** Out to the sides, clear of the face. */
const SPARKS = [[-42, -8], [-37, -34], [37, -34], [42, -8], [46, 16]] as const;

/** Shared paint, added to the page once: dozens of characters would otherwise each repeat the gradients. */
export const DEFS = `<defs>
<linearGradient id="chlat-shell" x1=".2" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#f4f6fd"/><stop offset=".86" stop-color="#c3cfec"/><stop offset="1" stop-color="#d9e2f7"/></linearGradient>
<radialGradient id="chlat-hand" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#eef2fd"/><stop offset="1" stop-color="#adbde6"/></radialGradient>
<linearGradient id="chlat-royal" x1=".1" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#6a8df0"/><stop offset=".4" stop-color="#2f55cc"/><stop offset="1" stop-color="#17307f"/></linearGradient>
<linearGradient id="chlat-visor" x1=".2" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#20336f"/><stop offset=".5" stop-color="#0d1842"/><stop offset="1" stop-color="#070d28"/></linearGradient>
<linearGradient id="chlat-eye" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c4f6ff"/><stop offset=".5" stop-color="#45d3fb"/><stop offset="1" stop-color="#1f9df2"/></linearGradient>
<radialGradient id="chlat-orb" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#dbf8ff"/><stop offset=".45" stop-color="#4ccdf7"/><stop offset="1" stop-color="#1f74e0"/></radialGradient>
<radialGradient id="chlat-gold" cx=".35" cy=".28" r=".85"><stop offset="0" stop-color="#ffeeb4"/><stop offset=".5" stop-color="#f8c344"/><stop offset="1" stop-color="#d58a17"/></radialGradient>
<linearGradient id="chlat-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".36"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#081236" stop-opacity=".22"/></linearGradient>
<radialGradient id="chlat-ground"><stop offset="0" stop-color="#0a1538" stop-opacity=".34"/><stop offset=".6" stop-color="#0a1538" stop-opacity=".13"/><stop offset="1" stop-color="#0a1538" stop-opacity="0"/></radialGradient>
</defs>`;

const RIM = 'stroke="var(--chlat-rim)" stroke-width="1.4"';

function headArt(outfit: OutfitName[], accent: string) {
  const wear = (slot: "behindHead" | "head" | "face") => outfit.map((name) => finish(OUTFITS[name][slot] ?? "", accent)).join("");
  return `${wear("behindHead")}
<g data-antenna><path d="M0-25V-35" stroke="url(#chlat-royal)" stroke-width="3" stroke-linecap="round"/><path d="M0-25V-35" stroke="#3a5fd2" stroke-width="2.6" stroke-linecap="round"/><circle cy="-37" r="4.6" fill="url(#chlat-orb)"/></g>
<rect x="-42" y="-10" width="12" height="21" rx="6" fill="url(#chlat-royal)"/><rect x="30" y="-10" width="12" height="21" rx="6" fill="url(#chlat-royal)"/>
<rect x="-36" y="-27" width="72" height="54" rx="25" fill="url(#chlat-shell)" ${RIM}/>
<path d="M-26-10C-24-19-15-23-5-23" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>
<rect x="-28" y="-16" width="56" height="36" rx="16" fill="url(#chlat-visor)" stroke="#4767c9" stroke-opacity=".6"/>
<path d="M-20-12.500h17l-9 11h-13.500c-.5-5 1.500-9.500 5.500-11z" fill="#fff" opacity=".13"/><path d="M14 17.500c7-1 11-5.500 11.500-12" stroke="#5f86f5" stroke-width="1.600" stroke-linecap="round" fill="none" opacity=".55"/><path d="M-24 23.500c14 3.200 34 3.200 48 0" stroke="#fff" stroke-width="1.800" stroke-linecap="round" fill="none" opacity=".8"/>
<ellipse cx="-19" cy="10" rx="3.600" ry="2" fill="#ff9cc4" opacity=".4"/><ellipse cx="19" cy="10" rx="3.600" ry="2" fill="#ff9cc4" opacity=".4"/>
<g data-face>
<g data-eye><g data-open><rect x="-6.200" y="-8.200" width="12.400" height="16.400" rx="6.200" fill="#45d3fb" opacity=".26"/><rect x="-4.500" y="-6.500" width="9" height="13" rx="4.500" fill="url(#chlat-eye)"/><circle cx="-1.300" cy="-3" r="1.600" fill="#fff"/></g><path data-happy d="M-5 2.500C-3-3.500 3-3.500 5 2.500" stroke="#62dcfd" stroke-width="3.400" stroke-linecap="round" fill="none" opacity="0"/></g>
<g data-eye><g data-open><rect x="-6.200" y="-8.200" width="12.400" height="16.400" rx="6.200" fill="#45d3fb" opacity=".26"/><rect x="-4.500" y="-6.500" width="9" height="13" rx="4.500" fill="url(#chlat-eye)"/><circle cx="-1.300" cy="-3" r="1.600" fill="#fff"/></g><path data-happy d="M-5 2.500C-3-3.500 3-3.500 5 2.500" stroke="#62dcfd" stroke-width="3.400" stroke-linecap="round" fill="none" opacity="0"/></g>
<path data-brow d="M-4.500 0H4.500" stroke="#62dcfd" stroke-width="2.400" stroke-linecap="round" opacity="0"/><path data-brow d="M-4.500 0H4.500" stroke="#62dcfd" stroke-width="2.400" stroke-linecap="round" opacity="0"/>
<path data-mouth stroke="#62dcfd" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" fill="#1f9df2"/>
</g>${wear("face")}${wear("head")}`;
}

function torsoArt(outfit: OutfitName[], accent: string) {
  return `<rect x="73" y="74" width="14" height="10" rx="4" fill="url(#chlat-royal)"/>
<path d="M80 79c14 0 20 7 20.500 18 .5 13-6 23-20.500 23s-21-10-20.500-23C60 86 66 79 80 79z" fill="url(#chlat-shell)" ${RIM}/>
<path d="M60.200 105c2.300 9.500 8.800 15 19.800 15s17.500-5.500 19.800-15c-10 4.500-29.600 4.500-39.600 0z" fill="url(#chlat-royal)"/>
<path d="M84.500 90.500a6 6 0 1 0 0 7.600" stroke="${accent}" stroke-width="2.8" stroke-linecap="round" fill="none"/>
${outfit.map((name) => finish(OUTFITS[name].body ?? "", accent)).join("")}`;
}

const hand = (side: 1 | -1) => `<circle r="7" fill="url(#chlat-hand)" ${RIM}/><ellipse cx="${side * 4.600}" cy="-4.300" rx="2.500" ry="3.800" transform="rotate(${side * 38} ${side * 4.600} -4.300)" fill="url(#chlat-hand)" ${RIM}/><path d="M${side * -2.500} 2.800q${side * 2.500} 1.800 ${side * 5} .2" stroke="#a3b3dc" stroke-width="1.100" stroke-linecap="round" fill="none"/>`;

function propArt(props: Record<string, PropDef>, layer: NonNullable<PropDef["layer"]>) {
  return Object.entries(props)
    .filter(([, def]) => (def.layer ?? "front") === layer)
    .map(([id, def]) => `<g data-prop="${id}">${def.art}</g>`).join("");
}

export function characterSvg(props: Record<string, PropDef>, outfit: OutfitName[], accent: string) {
  const spark = `<path d="M0-6C.8-1.600 1.600-.8 6 0 1.600.8.8 1.600 0 6-.8 1.600-1.600.8-6 0-1.600-.8-.8-1.600 0-6z"`;
  return `<ellipse data-shadow cx="80" cy="${FLOOR + 5}" rx="38" ry="7.500" fill="url(#chlat-ground)"/>
<g data-all>${finish(propArt(props, "back"))}
<g data-legs><path data-leg stroke="#2d51c4" stroke-width="9" stroke-linecap="round" fill="none"/><path data-leg stroke="#2d51c4" stroke-width="9" stroke-linecap="round" fill="none"/>
${[0, 1].map(() => `<g data-boot><path d="M-8.500 8C-10 1-6-2 0-2S10 1 8.500 8z" fill="url(#chlat-shell)" ${RIM}/><path d="M-8.500 8H8.500" stroke="#2d51c4" stroke-width="3" stroke-linecap="round"/></g>`).join("")}</g>
<g data-body>${torsoArt(outfit, accent)}<g data-head>${headArt(outfit, accent)}</g></g>
<g data-arms fill="none" stroke-linecap="round" stroke-linejoin="round"><path data-arm="l" stroke="#2b4dbd" stroke-width="8"/><path data-arm-light="l" stroke="#8facff" stroke-width="2.2" opacity=".85"/><path data-arm="r" stroke="#2b4dbd" stroke-width="8"/><path data-arm-light="r" stroke="#8facff" stroke-width="2.2" opacity=".85"/></g>
${finish(propArt(props, "front"))}<g data-hand="l">${hand(1)}</g><g data-hand="r">${hand(-1)}</g>${finish(propArt(props, "top"))}
<g data-fx>${SPARKS.map((_, index) => `<g data-prop="_s${index}">${spark} fill="${index % 2 ? "#f8c344" : accent}"/></g>`).join("")}<g data-prop="_q"><circle r="8" fill="#f5a623"/><path d="M-3-2.500C-3-6.500 3.500-6.500 3.300-2.300 3.200 0 0 0 0 2.300M0 5.200v.1" stroke="#fff" stroke-width="2.300" stroke-linecap="round" fill="none"/></g></g></g>`;
}

export function restPose(props: Record<string, PropDef>, rest: RestPose = {}): Pose {
  const [lx, ly] = rest.l ?? [49, 113];
  const [rx, ry] = rest.r ?? [111, 113];
  const p: Pose["p"] = {};
  for (const [id, def] of Object.entries(props)) {
    const s = def.s ?? 1;
    p[id] = { x: def.at[0], y: def.at[1], r: def.r ?? 0, sx: s, sy: s, o: def.hidden ? 0 : 1 };
  }
  SPARKS.forEach((_, index) => { p[`_s${index}`] = { x: 80, y: 60, r: 0, sx: 0, sy: 0, o: 0 }; });
  p._q = { x: 122, y: 24, r: 0, sx: 0, sy: 0, o: 0 };
  return {
    all: { x: 0, y: 0, sx: 1, sy: 1 },
    body: { x: 0, y: 0, r: 0, sx: 1, sy: 1 },
    head: { x: 0, y: 0, r: rest.head ?? 0 },
    eye: { x: rest.look?.[0] ?? 0, y: rest.look?.[1] ?? 0, open: 1, happy: 0 },
    brow: { o: 0, y: 0, tilt: 0 },
    mouth: { smile: 1, open: 0 },
    gaze: { x: 0, y: 0 },
    lh: { x: lx, y: ly },
    rh: { x: rx, y: ry },
    lf: { x: 68, y: FLOOR - 5 },
    rf: { x: 92, y: FLOOR - 5 },
    p,
  };
}

export const SPARK_OFFSETS = SPARKS;

const n = (value: number) => Math.round(value * 100) / 100;

/** Collects the parts once, then writes plain attributes: no component work happens while a character moves. */
export function createPainter(svg: SVGSVGElement, pose: Pose, defs: Record<string, PropDef> = {}) {
  const one = (selector: string) => svg.querySelector<SVGElement>(selector)!;
  const many = (selector: string) => [...svg.querySelectorAll<SVGElement>(selector)];
  const all = one("[data-all]");
  const shadow = one("[data-shadow]");
  const body = one("[data-body]");
  const head = one("[data-head]");
  const antenna = one("[data-antenna]");
  const eyes = many("[data-eye]").map((eye) => ({ eye, open: eye.querySelector("[data-open]")!, happy: eye.querySelector("[data-happy]")! }));
  const brows = many("[data-brow]");
  const mouth = one("[data-mouth]");
  const legs = many("[data-leg]");
  const boots = many("[data-boot]");
  const arms = { l: many('[data-arm="l"],[data-arm-light="l"]'), r: many('[data-arm="r"],[data-arm-light="r"]') };
  const hands = { l: one('[data-hand="l"]'), r: one('[data-hand="r"]') };
  const props = Object.keys(pose.p).map((id) => [one(`[data-prop="${id}"]`), pose.p[id]!, defs[id]?.ground ?? false] as const);

  /** Where a point fixed to the torso ends up after it leans, stretches or drops. */
  const onBody = (x: number, y: number) => {
    const angle = pose.body.r * Math.PI / 180;
    const dx = (x - 80) * pose.body.sx;
    const dy = (y - FLOOR) * pose.body.sy;
    return {
      x: 80 + pose.body.x + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: FLOOR + pose.body.y + dx * Math.sin(angle) + dy * Math.cos(angle),
    };
  };

  function paintArm(side: "l" | "r") {
    const target = side === "l" ? pose.lh : pose.rh;
    const from = onBody(SHOULDER[side].x, SHOULDER[side].y);
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const reach = Math.hypot(dx, dy) || 0.01;
    const lift = Math.sqrt(Math.max(0, ARM * ARM - reach * reach / 4)) * 1.35;
    // Elbows fall outwards and down, whichever way the hand goes.
    const out = side === "l" ? -1 : 1;
    let nx = -dy / reach;
    let ny = dx / reach;
    if (nx * out + ny * 0.6 < 0) { nx = -nx; ny = -ny; }
    const d = `M${n(from.x)} ${n(from.y)}Q${n(from.x + dx / 2 + nx * lift)} ${n(from.y + dy / 2 + ny * lift)} ${n(target.x)} ${n(target.y)}`;
    for (const path of arms[side]) path.setAttribute("d", d);
    hands[side].setAttribute("transform", `translate(${n(target.x)} ${n(target.y)})`);
  }

  return function paint() {
    const { all: whole, body: torso, head: skull, brow, mouth: lips, gaze } = pose;
    const eye = { ...pose.eye, x: Math.max(-6, Math.min(6, pose.eye.x + gaze.x)), y: Math.max(-6, Math.min(6, pose.eye.y + gaze.y)) };
    all.setAttribute("transform", `translate(${n(80 + whole.x)} ${n(FLOOR + whole.y)}) scale(${n(whole.sx)} ${n(whole.sy)}) translate(-80 ${-FLOOR})`);
    shadow.setAttribute("transform", `translate(${n(80 + whole.x)} ${FLOOR + 5}) scale(${n(Math.max(0.5, 1 + whole.y / 60) * whole.sx)} 1) translate(-80 ${-(FLOOR + 5)})`);
    body.setAttribute("transform", `translate(${n(80 + torso.x)} ${n(FLOOR + torso.y)}) rotate(${n(torso.r)}) scale(${n(torso.sx)} ${n(torso.sy)}) translate(-80 ${-FLOOR})`);
    head.setAttribute("transform", `translate(${n(80 + skull.x)} ${n(51 + skull.y)}) rotate(${n(skull.r + gaze.x * 0.8)})`);
    // The antenna lags behind the head, which gives every turn some follow-through.
    antenna.setAttribute("transform", `rotate(${n(-skull.r * 0.9 - torso.r * 0.8)} 0 -25)`);
    eyes.forEach(({ eye: element, open, happy }, index) => {
      element.setAttribute("transform", `translate(${n((index ? 10.500 : -10.500) + eye.x)} ${n(eye.y)})`);
      open.setAttribute("transform", `scale(1 ${n(Math.max(0.08, eye.open))})`);
      open.setAttribute("opacity", String(n(1 - eye.happy)));
      happy.setAttribute("opacity", String(n(eye.happy)));
    });
    brows.forEach((element, index) => {
      element.setAttribute("transform", `translate(${n((index ? 10.500 : -10.500) + eye.x * 0.6)} ${n(-11 + brow.y)}) rotate(${n(index ? brow.tilt : -brow.tilt)})`);
      element.setAttribute("opacity", String(n(brow.o)));
    });
    const width = 4.500 + lips.open * 0.5;
    const top = lips.smile * 3 * (1 - lips.open);
    const bottom = lips.smile * 3 + lips.open * 8;
    mouth.setAttribute("transform", `translate(${n(eye.x * 0.7)} ${n(11 + eye.y * 0.5)})`);
    mouth.setAttribute("d", `M${-width} 0Q0 ${n(top)} ${width} 0Q0 ${n(bottom)} ${-width} 0Z`);
    ([[70, pose.lf], [90, pose.rf]] as const).forEach(([hip, foot], index) => {
      const from = onBody(hip, 116);
      legs[index]!.setAttribute("d", `M${n(from.x)} ${n(from.y)}L${n(foot.x)} ${n(foot.y)}`);
      boots[index]!.setAttribute("transform", `translate(${n(foot.x)} ${n(foot.y)})`);
    });
    paintArm("l");
    paintArm("r");
    for (const [element, prop, ground] of props) {
      element.setAttribute("transform", `translate(${n(prop.x)} ${n(ground ? prop.y - whole.y : prop.y)}) rotate(${n(prop.r)}) scale(${n(prop.sx)} ${n(prop.sy)})`);
      element.setAttribute("opacity", String(n(prop.o)));
    }
  };
}
