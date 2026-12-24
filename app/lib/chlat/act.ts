import { SPARK_OFFSETS, type Pose, type PropDef, type PropPose, type RestPose } from "./rig";
import type { OutfitName } from "./outfits";

export type Mood = "calm" | "happy" | "focus" | "effort" | "wow" | "worry" | "think";
type Timeline = gsap.core.Timeline;
type Side = "l" | "r";
type Point = [x: number, y: number];

export type Scene = {
  accent: string;
  wear: OutfitName[];
  props: Record<string, PropDef>;
  rest?: RestPose;
  /** The one short story that says what the tool does. Times are seconds from its start. */
  act: (a: Act) => void;
};

const MOODS: Record<Mood, { open: number; happy: number; brow: number; browY: number; tilt: number; smile: number; mouth: number }> = {
  calm: { open: 1, happy: 0, brow: 0, browY: 0, tilt: 0, smile: 1, mouth: 0 },
  happy: { open: 1, happy: 1, brow: 0, browY: -2, tilt: 0, smile: 1.4, mouth: 0.75 },
  focus: { open: 0.72, happy: 0, brow: 1, browY: 2, tilt: 10, smile: 0.3, mouth: 0 },
  effort: { open: 0.42, happy: 0, brow: 1, browY: 3.5, tilt: 20, smile: -1, mouth: 0.15 },
  wow: { open: 1.18, happy: 0, brow: 1, browY: -2.5, tilt: -6, smile: 1, mouth: 0.9 },
  worry: { open: 0.95, happy: 0, brow: 1, browY: -1, tilt: -20, smile: -1.1, mouth: 0 },
  think: { open: 0.85, happy: 0, brow: 1, browY: -1.5, tilt: -8, smile: 0.1, mouth: 0 },
};

/** Small vocabulary for writing scenes. Every verb adds independent parts to one timeline. */
export class Act {
  constructor(readonly tl: Timeline, readonly pose: Pose, private readonly rest: Pose) {}

  hand(t: number, side: Side, [x, y]: Point, d = 0.3, ease = "power2.inOut") {
    this.tl.to(side === "l" ? this.pose.lh : this.pose.rh, { x, y, duration: d, ease }, t);
    return this;
  }
  hands(t: number, l: Point, r: Point, d = 0.3, ease = "power2.inOut") {
    return this.hand(t, "l", l, d, ease).hand(t, "r", r, d, ease);
  }
  prop(t: number, id: string, to: Partial<PropPose>, d = 0.3, ease = "power2.inOut") {
    this.tl.to(this.pose.p[id]!, { ...to, duration: d, ease }, t);
    return this;
  }
  put(t: number, id: string, to: Partial<PropPose>) {
    this.tl.set(this.pose.p[id]!, to, t);
    return this;
  }
  /** Hands and what they hold travel by the same amount, so they never part. */
  carry(t: number, sides: string, ids: string[], [dx, dy]: Point, d = 0.35, ease = "power2.inOut") {
    const by = { x: `${dx < 0 ? "-" : "+"}=${Math.abs(dx)}`, y: `${dy < 0 ? "-" : "+"}=${Math.abs(dy)}`, duration: d, ease };
    for (const side of sides) this.tl.to(side === "l" ? this.pose.lh : this.pose.rh, { ...by }, t);
    for (const id of ids) this.tl.to(this.pose.p[id]!, { ...by }, t);
    return this;
  }
  /** One thing becomes another without a jump in the drawing. */
  swap(t: number, from: string, to: string, d = 0.14) {
    this.tl.to(this.pose.p[from]!, { o: 0, duration: d }, t).to(this.pose.p[to]!, { o: 1, duration: d }, t);
    return this;
  }
  pop(t: number, id: string, s = 1, d = 0.38) {
    this.tl.set(this.pose.p[id]!, { sx: 0.2, sy: 0.2, o: 1 }, t).to(this.pose.p[id]!, { sx: s, sy: s, duration: d, ease: "back.out(1.3)" }, t);
    return this;
  }
  squish(t: number, id: string, amount = 0.2) {
    const { sx, sy } = this.rest.p[id]!;
    this.tl.to(this.pose.p[id]!, { sx: sx * (1 + amount * 0.5), sy: sy * (1 - amount * 0.5), duration: 0.09, ease: "power2.out" }, t)
      .to(this.pose.p[id]!, { sx, sy, duration: 0.35, ease: "power2.out" }, t + 0.09);
    return this;
  }
  feet(t: number, l: Point, r: Point, d = 0.3, ease = "power2.inOut") {
    this.tl.to(this.pose.lf, { x: l[0], y: l[1], duration: d, ease }, t).to(this.pose.rf, { x: r[0], y: r[1], duration: d, ease }, t);
    return this;
  }
  look(t: number, x: number, y: number, d = 0.18) {
    this.tl.to(this.pose.eye, { x, y, duration: d, ease: "power2.out" }, t);
    return this;
  }
  mood(t: number, mood: Mood, d = 0.16) {
    const m = MOODS[mood];
    this.tl.to(this.pose.eye, { open: m.open, happy: m.happy, duration: d }, t)
      .to(this.pose.brow, { o: m.brow, y: m.browY, tilt: m.tilt, duration: d }, t)
      .to(this.pose.mouth, { smile: m.smile, open: m.mouth, duration: d }, t);
    return this;
  }
  body(t: number, to: Partial<Pose["body"]>, d = 0.3, ease = "power2.inOut") {
    this.tl.to(this.pose.body, { ...to, duration: d, ease }, t);
    return this;
  }
  head(t: number, to: Partial<Pose["head"]>, d = 0.3, ease = "power2.inOut") {
    this.tl.to(this.pose.head, { ...to, duration: d, ease }, t);
    return this;
  }
  /** Crouch, jump, land and settle. */
  hop(t: number, height = 9) {
    this.tl.to(this.pose.all, { sx: 1.02, sy: 0.97, duration: 0.12, ease: "power2.out" }, t)
      .to(this.pose.all, { y: -height * 0.6, sx: 0.985, sy: 1.02, duration: 0.19, ease: "power2.out" }, t + 0.12)
      .to(this.pose.all, { y: 0, sx: 1, sy: 1, duration: 0.17, ease: "power2.in" }, t + 0.31)
      .to(this.pose.all, { sx: 1.02, sy: 0.975, duration: 0.07, ease: "power1.out" }, t + 0.48)
      .to(this.pose.all, { sx: 1, sy: 1, duration: 0.35, ease: "power2.out" }, t + 0.55);
    return this;
  }
  /** A quick press and return. */
  tap(t: number, side: Side, dx = 0, dy = 5, d = 0.08) {
    this.carry(t, side, [], [dx, dy], d, "power2.in").carry(t + d, side, [], [-dx, -dy], d * 1.4, "power2.out");
    return this;
  }
  shake(t: number, ids: string[], sides: string, amount = 4, times = 4, step = 0.075) {
    this.carry(t, sides, ids, [amount / 2, 0], step / 2, "sine.out");
    for (let i = 0; i < times; i++) this.carry(t + step / 2 + i * step, sides, ids, [i % 2 ? amount : -amount, 0], step, "sine.inOut");
    this.carry(t + step / 2 + times * step, sides, ids, [times % 2 ? amount / 2 : -amount / 2, 0], step / 2, "sine.in");
    return this;
  }
  talk(t: number, syllables = 5, step = 0.14) {
    for (let i = 0; i < syllables; i++) {
      this.tl.to(this.pose.mouth, { open: i % 2 ? 0.7 : 1, duration: step * 0.45 }, t + i * step)
        .to(this.pose.mouth, { open: 0.15, duration: step * 0.45 }, t + (i + 0.5) * step);
    }
    return this;
  }
  sparks(t: number, x = 80, y = 70, spread = 1) {
    SPARK_OFFSETS.forEach(([dx, dy], index) => {
      // Three small glints are enough to say "done".
      if (index % 2) return;
      const spark = this.pose.p[`_s${index}`]!;
      this.tl.set(spark, { x, y, sx: 0.2, sy: 0.2, r: 0, o: 1 }, t)
        .to(spark, { x: x + dx * spread, y: y + dy * spread, sx: 0.7, sy: 0.7, r: 30, duration: 0.45, ease: "power3.out" }, t + index * 0.02)
        .to(spark, { sx: 0, sy: 0, o: 0, duration: 0.3, ease: "power2.in" }, t + 0.42 + index * 0.03);
    });
    return this;
  }
  /** Smile, hop and sparkle: the end of most stories. */
  joy(t: number, x = 80, y = 70) {
    return this.mood(t, "happy").look(t, 0, 0).hop(t).sparks(t + 0.15, x, y);
  }
  /** Everything returns to where it started, so the next idle loop joins without a jump. */
  home(t: number, d = 0.45) {
    // Scroll stories stop here: the finished work is a better last picture than the way back.
    if (this.tl.labels.home === undefined) this.tl.addLabel("home", t);
    const back = (target: object, to: object) => { this.tl.to(target, { ...to, duration: d, ease: "power2.inOut", overwrite: false }, t); };
    back(this.pose.all, this.rest.all);
    back(this.pose.body, this.rest.body);
    back(this.pose.head, this.rest.head);
    back(this.pose.eye, this.rest.eye);
    back(this.pose.brow, this.rest.brow);
    back(this.pose.mouth, this.rest.mouth);
    back(this.pose.lh, this.rest.lh);
    back(this.pose.rh, this.rest.rh);
    back(this.pose.lf, this.rest.lf);
    back(this.pose.rf, this.rest.rf);
    for (const [id, prop] of Object.entries(this.rest.p)) if (!id.startsWith("_")) back(this.pose.p[id]!, prop);
    return this;
  }
}

/** Palms together at the chest, then a slow bow: the Khmer greeting. */
export const sampeah = (a: Act, t: number, hold = 1) => a.hands(t, [75.500, 96], [84.500, 96], 0.4).look(t, 0, 4).mood(t + 0.2, "happy")
  .head(t + 0.45, { y: 4, r: 0 }, 0.45).body(t + 0.45, { sy: 0.965 }, 0.45).head(t + 0.9 + hold, { y: 0 }, 0.4).body(t + 0.9 + hold, { sy: 1 }, 0.4);

export const defineScenes = <T extends Record<string, Scene>>(scenes: T) => scenes;
