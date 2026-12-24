import { defineScenes } from "../act";
import { INK, at, badge, box, lines, magnifier, sheet, solid, stroke, text, tile, shape, photo, gauge, pointer, EDGE } from "../art";

const row = (w: number, color: string) => solid(w, 7, 3.5, color);
const face = (value: string) => `${box(15, 20, 3, "#fff", EDGE)}${text(value, 13, INK.navy)}`;

export default defineScenes({
  "json-formatter": {
    accent: INK.yellow, wear: ["headphones", "glasses"],
    props: {
      screen: { art: `${solid(74, 52, 6, "#1d2a63")}${at(-30, -17, text("{", 13, INK.yellow))}${at(-30, 18, text("}", 13, INK.yellow))}`, at: [80, 110] },
      a: { art: row(26, INK.sky), at: [70, 102], r: 24 }, b: { art: row(32, INK.green), at: [94, 104], r: -30 }, c: { art: row(20, INK.pink), at: [74, 120], r: -14 }, d: { art: row(28, INK.orange), at: [98, 122], r: 16 },
    },
    rest: { l: [43, 122], r: [117, 122], look: [0, 4] },
    act(a) {
      a.mood(0, "worry").look(0, 0, 5).head(0, { r: 8 }).mood(0.35, "focus").head(0.35, { r: 0 });
      ([["a", 68, 95], ["b", 78, 104], ["c", 72, 113], ["d", 76, 122]] as const).forEach(([id, x, y], i) => {
        const t = 0.4 + i * 0.27;
        a.hand(t, "r", [112, y], 0.13).hand(t + 0.13, "r", [x + 19, y], 0.17, "power2.out").prop(t + 0.1, id, { x, y, r: 0 }, 0.24, "back.out(2)").look(t, 3, 3 + i, 0.1).look(t + 0.14, -2, 3 + i, 0.14);
      });
      a.hand(1.55, "r", [117, 122], 0.25).squish(1.6, "screen", 0.05).mood(1.6, "wow").joy(1.75, 80, 84).home(2.85);
    },
  },
  "jwt-decoder": {
    accent: INK.pink, wear: ["detective"],
    props: {
      a: { art: solid(24, 22, 6, INK.red) + text("A", 11, "#fff"), at: [58, 112] }, b: { art: solid(24, 22, 6, INK.violet) + text("B", 11, "#fff"), at: [80, 112] }, c: { art: solid(24, 22, 6, INK.sky) + text("C", 11, "#fff"), at: [102, 112] },
      info: { art: sheet(36, 28, `${stroke("M-12-7h8M-12 0h8M-12 7h8", INK.violet, 3)}${stroke("M0-7h12M0 0h9M0 7h12", INK.line, 3)}`), at: [80, 114], hidden: true },
    },
    rest: { l: [44, 118], r: [116, 118], look: [0, 4] },
    act(a) {
      a.mood(0, "think").look(0, -4, 4, 0.2).look(0.25, 4, 4, 0.3).mood(0.55, "effort").look(0.55, 0, 5)
        .hands(0.5, [48, 118], [112, 118], 0.14).hands(0.66, [22, 118], [138, 118], 0.24, "power3.in").prop(0.66, "a", { x: 34, r: -8 }, 0.24, "power3.in").prop(0.66, "c", { x: 126, r: 8 }, 0.24, "power3.in").body(0.66, { sy: 0.96 })
        .sparks(0.88, 80, 108).mood(0.92, "wow").swap(0.92, "b", "info", 0.06).pop(0.92, "info", 1.25).body(0.92, { sy: 1 }, 0.4, "elastic.out(1,.5)").head(1.1, { y: 3 }).look(1.15, -3, 5, 0.2).look(1.4, 3, 5, 0.3).joy(1.8, 80, 86).home(2.9);
    },
  },
  base64: {
    accent: INK.violet, wear: ["hardHatBlue", "apronPink"],
    props: {
      pic: { art: photo(26, 20, 2), at: [54, 82], r: -6 },
      o1: { art: tile("a", INK.orange, 17), at: [40, 128], hidden: true }, o2: { art: tile("G", INK.green, 17), at: [40, 128], hidden: true }, o3: { art: tile("k", INK.blue, 17), at: [40, 128], hidden: true },
      mill: { art: `<path d="M-20-24h40l-8 14h-24z" fill="#8b9fe0"/>${solid(40, 28, 8, "#4a68c9").replace('y="-14"', 'y="-12"')}${text("64", 14, "#fff", 7)}<path d="M-20 2h-12v9h12z" fill="#33479f"/>`, at: [74, 118] },
      crank: { art: `${stroke("M0 0V-15", "#8794b4", 5)}<circle r="4.500" fill="#33479f"/><circle cy="-16" r="5" fill="${INK.red}"/>`, at: [99, 118] },
    },
    rest: { l: [46, 92], r: [99, 101], look: [-1, 3] },
    act(a) {
      a.mood(0, "focus").look(0, -2, 1).carry(0, "l", ["pic"], [16, -4], 0.22).prop(0.24, "pic", { y: 104, sx: 0.6, sy: 0.6, o: 0 }, 0.24, "power2.in").hand(0.3, "l", [46, 112], 0.25).look(0.4, 4, 3);
      // The hand follows the crank round its own circle.
      const turn = { angle: 0 };
      a.tl.to(turn, { angle: 1080, duration: 1.15, ease: "power1.inOut", onUpdate: () => { const r = (turn.angle - 90) * Math.PI / 180; a.pose.p.crank!.r = turn.angle; a.pose.rh.x = 99 + Math.cos(r) * 17; a.pose.rh.y = 118 + Math.sin(r) * 17; } }, 0.45);
      a.body(0.45, { r: 3 }).squish(0.6, "mill", 0.05).squish(0.95, "mill", 0.05).squish(1.3, "mill", 0.05).look(1, -4, 4);
      [["o1", 0.75, 16], ["o2", 1.05, 30], ["o3", 1.35, 23]].forEach(([id, t, x], i) => a.put(t as number, id as string, { o: 1, sx: 0.5, sy: 0.5 }).prop(t as number, id as string, { x: x as number, y: i === 2 ? 112 : 131, sx: 1, sy: 1, r: 360 }, 0.32, "power2.out"));
      a.body(1.6, { r: 0 }).mood(1.65, "wow").joy(1.75, 34, 104);
      ["o1", "o2", "o3"].forEach((id) => a.prop(2.7, id, { o: 0 }, 0.12));
      a.put(2.84, "crank", { r: 0 }).home(2.85);
    },
  },
  "url-encoder": {
    accent: INK.sky, wear: ["capViolet"],
    props: {
      l: { art: `${solid(36, 22, 7, INK.sky)}${text("my", 13, "#fff")}`, at: [44, 122] }, r: { art: `${solid(36, 22, 7, INK.sky)}${text("url", 13, "#fff")}`, at: [116, 122] },
      gap: { art: box(24, 20, 5, "none", `stroke="${INK.red}" stroke-width="2" stroke-dasharray="3 3"`), at: [80, 122] },
      plug: { art: `${solid(34, 22, 7, INK.orange)}${text("%20", 13, "#fff")}`, at: [120, 84], s: 0.9 },
      hammer: { art: `<path d="M0 18V-6" stroke="${INK.wood}" stroke-width="5" stroke-linecap="round"/>${at(0, -11, solid(24, 13, 4, "#6b7fc4"))}`, at: [36, 92], r: -20 },
    },
    rest: { l: [42, 107], r: [116, 94], look: [0, 4] },
    act(a) {
      a.mood(0, "worry").look(0, 0, 5).head(0, { r: -6 }).mood(0.35, "focus").carry(0.3, "r", ["plug"], [-40, -2], 0.28).look(0.35, 1, 2).head(0.35, { r: 0 }).carry(0.6, "r", ["plug"], [0, 22], 0.2, "power2.in")
        .hand(0.84, "r", [110, 104], 0.2).hand(0.7, "l", [50, 82], 0.25, "power2.out").prop(0.7, "hammer", { x: 56, y: 66, r: 6 }, 0.25, "power2.out").body(0.7, { sy: 1.04 });
      [0, 1].forEach((i) => { const t = 1 + i * 0.4; a.hand(t, "l", [58, 96], 0.1, "power4.in").prop(t, "hammer", { x: 74, y: 88 + i * 6, r: 72 }, 0.1, "power4.in").prop(t + 0.1, "plug", { y: i ? 122 : 114, sx: 1.05 }, 0.06).squish(t + 0.1, "l", 0.08).squish(t + 0.1, "r", 0.08).body(t, { sy: 0.95 }, 0.1); if (!i) a.hand(t + 0.18, "l", [50, 82], 0.18).prop(t + 0.18, "hammer", { x: 56, y: 66, r: 6 }, 0.18).body(t + 0.18, { sy: 1.03 }, 0.18); });
      a.put(1.5, "gap", { o: 0 }).mood(1.55, "wow").body(1.55, { sy: 1 }).hand(1.65, "l", [42, 104], 0.28).prop(1.65, "hammer", { x: 34, y: 90, r: -20 }, 0.28).joy(1.8, 80, 102).home(2.95);
    },
  },
  "regex-tester": {
    accent: INK.green, wear: ["detective", "bowGreen"],
    props: {
      strip: { art: `${sheet(104, 28)}${["a", "b", "7", "c", "4"].map((v, i) => at(-40 + i * 20, 0, text(v, 15, INK.grey))).join("")}`, at: [80, 122] },
      h1: { art: `${solid(18, 21, 5, INK.green)}${text("7", 15, "#fff")}`, at: [80, 122], hidden: true }, h2: { art: `${solid(18, 21, 5, INK.green)}${text("4", 15, "#fff")}`, at: [120, 122], hidden: true },
      glass: { art: magnifier(14), at: [38, 116] },
    },
    rest: { l: [36, 131], r: [60, 137], look: [-3, 5] },
    act(a) {
      a.mood(0, "focus").head(0, { r: -6 }).look(0, -5, 5).carry(0.15, "r", ["glass"], [42, 0], 0.55, "sine.inOut").look(0.15, 0, 5, 0.55).head(0.15, { r: 0 }, 0.5)
        .pop(0.72, "h1").mood(0.72, "wow").squish(0.72, "glass", 0.1).mood(1, "focus").carry(1.02, "r", ["glass"], [40, 0], 0.45, "sine.inOut").look(1.02, 5, 5, 0.45).head(1.02, { r: 6 }, 0.4).body(1.02, { r: 4 })
        .pop(1.48, "h2").mood(1.48, "wow").carry(1.7, "r", ["glass"], [-6, -30], 0.3).body(1.7, { r: 0 }).prop(1.7, "h1", { y: 115 }, 0.2, "back.out(3)").prop(1.78, "h2", { y: 115 }, 0.2, "back.out(3)").joy(1.9, 98, 100).home(3);
    },
  },
  "uuid-generator": {
    accent: INK.yellow, wear: ["crown"],
    props: {
      s: { art: `${solid(66, 44, 9, INK.red)}${box(56, 26, 4, "#3b0f1b")}${at(0, -20, solid(30, 7, 3.5, INK.yellow))}`, at: [70, 114] },
      ...Object.fromEntries([52, 70, 88].flatMap((x, i) => [[`a${i}`, { art: face("7af"[i]!), at: [x, 114] as [number, number] }], [`z${i}`, { art: face("e2b"[i]!), at: [x, 114] as [number, number], hidden: true }]])),
      lever: { art: `${stroke("M0 0V-26", "#8794b4", 5)}<circle cy="-28" r="6.500" fill="${INK.yellow}"/><circle r="5" fill="#33479f"/>`, at: [110, 118], r: 12 },
    },
    rest: { l: [38, 124], r: [117, 91], look: [1, 4] },
    act(a) {
      a.mood(0, "happy").look(0, 4, 0).carry(0.05, "r", [], [-3, -3], 0.16).prop(0.05, "lever", { r: 4 }, 0.16).mood(0.25, "effort").hand(0.25, "r", [128, 128], 0.24, "power3.in").prop(0.25, "lever", { r: 118 }, 0.24, "power3.in").body(0.25, { r: 5, sy: 0.96 }, 0.24)
        .hand(0.55, "r", [117, 93], 0.4, "back.out(1.6)").prop(0.55, "lever", { r: 12 }, 0.5, "elastic.out(1,.5)").body(0.55, { r: 0, sy: 1 }).mood(0.6, "wow").look(0.6, -2, 5).shake(0.55, ["s"], "", 2.4, 10, 0.07);
      // Each reel flips edge-on between faces, and they stop one after another.
      [0, 1, 2].forEach((i) => { const flips = 4 + i * 2; for (let f = 0; f < flips; f++) { const t = 0.5 + f * 0.13; const show = f % 2 ? `z${i}` : `a${i}`; const next = f % 2 ? `a${i}` : `z${i}`; a.prop(t, show, { sy: 0.08 }, 0.06, "none").put(t + 0.06, show, { o: 0 }).put(t + 0.06, next, { o: 1, sy: 0.08 }).prop(t + 0.065, next, { sy: 1 }, 0.06, "none"); } a.squish(0.5 + flips * 0.13, `a${i}`, 0.18); });
      a.joy(1.85, 70, 92).home(2.95);
    },
  },
  "unix-timestamp": {
    accent: INK.orange, wear: ["beretNavy", "tieBlue"],
    props: {
      glass: { art: `${at(0, -26, solid(36, 7, 3, INK.wood))}${at(0, 26, solid(36, 7, 3, INK.wood))}<path d="M-13-22h26c0 12-10 16-10 22s10 10 10 22h-26C-13 10-3 6-3 0s-10-10-10-22z" fill="#d5f0ff" fill-opacity=".85" stroke="#7fb9dc" stroke-width="2"/><path d="M-9 20c1-8 5-10 9-11 4 1 8 3 9 11z" fill="${INK.yellow}"/>`, at: [62, 112] },
      sand: { art: stroke("M0-2V12", INK.yellow, 3), at: [62, 112], hidden: true },
      num: { art: `${solid(46, 18, 6, "#1d2a63")}${text("1767…", 12, "#7ee0ff")}`, at: [124, 104], hidden: true },
    },
    rest: { l: [41, 114], r: [83, 114], look: [-1, 4] },
    act(a) {
      const spin = { angle: 0 };
      a.mood(0, "focus").look(0, -2, 5).carry(0, "lr", ["glass"], [4, -8], 0.22);
      a.tl.to(spin, { angle: 180, duration: 0.5, ease: "power2.inOut", onUpdate: () => { const r = (180 + spin.angle) * Math.PI / 180; const { x, y } = a.pose.p.glass!; a.pose.p.glass!.r = spin.angle; a.pose.lh.x = x + Math.cos(r) * 20; a.pose.lh.y = y + Math.sin(r) * 20 + 2; a.pose.rh.x = x - Math.cos(r) * 20; a.pose.rh.y = y - Math.sin(r) * 20 + 2; } }, 0.25);
      a.head(0.25, { r: 14 }, 0.5).head(0.8, { r: 0 }).prop(0.78, "glass", { y: 112, x: 62 }, 0.16, "power2.in").hands(0.78, [83, 114], [41, 114], 0.16, "power2.in").squish(0.96, "glass", 0.06)
        .hands(1, [41, 116], [83, 116], 0.25).put(1, "sand", { o: 1 }).mood(1.1, "wow").pop(1.15, "num").look(1.2, 5, 1).hand(1.2, "r", [112, 114], 0.3).squish(1.6, "num", 0.12).squish(1.85, "num", 0.12).prop(2, "sand", { o: 0 }, 0.1).joy(2, 118, 86).prop(3, "glass", { o: 0 }, 0.1).put(3.12, "glass", { r: 0 }).prop(3.13, "glass", { o: 1 }, 0.12).home(3.13);
    },
  },
  "cron-explainer": {
    accent: INK.red, wear: ["headbandTeal", "scarfBlue"],
    props: {
      clock: { art: `${at(-15, -21, solid(17, 12, 6, INK.red), -34)}${at(15, -21, solid(17, 12, 6, INK.red), 34)}${stroke("M-13 18l-5 7M13 18l5 7", "#5670c9", 4)}${gauge()}`, at: [74, 114] },
      h: { art: pointer(10, INK.navy), at: [74, 114], r: 90 }, m: { art: pointer(14), at: [74, 114], r: -20 },
      z1: { art: stroke("M-3-8q6 8 0 16", INK.yellow, 3.500), at: [108, 96], hidden: true }, z2: { art: stroke("M3-8q-6 8 0 16", INK.yellow, 3.500), at: [40, 96], hidden: true },
      say: { art: `${solid(42, 22, 8, INK.green)}${text("9:00", 13, "#fff")}`, at: [126, 74], hidden: true },
    },
    rest: { l: [51, 122], r: [99, 122], look: [-1, 4] },
    act(a) {
      a.mood(0, "focus").look(0, -1, 5).hand(0.05, "r", [83, 105], 0.2).prop(0.28, "m", { r: 360 }, 0.55, "power1.inOut").prop(0.28, "h", { r: 270 }, 0.55, "power1.inOut")
        .hand(0.28, "r", [84, 122], 0.18, "none").hand(0.46, "r", [66, 122], 0.18, "none").hand(0.64, "r", [70, 101], 0.18, "none").hand(0.86, "r", [106, 116], 0.2)
        // It rings: the clock shakes, the ears hear it, then one tap quiets it.
        .shake(0.95, ["clock", "h", "m"], "", 6, 9, 0.055).put(0.95, "z1", { o: 1 }).put(0.95, "z2", { o: 1 }).squish(1.05, "z1", 0.3).squish(1.05, "z2", 0.3).mood(0.95, "wow").body(0.95, { sy: 1.05 }, 0.12).hand(1.15, "r", [78, 72], 0.2)
        .hand(1.45, "r", [75, 84], 0.08, "power4.in").put(1.52, "z1", { o: 0 }).put(1.52, "z2", { o: 0 }).squish(1.52, "clock", 0.14).body(1.5, { sy: 1 }).pop(1.62, "say").look(1.65, 5, -2).hand(1.75, "r", [110, 100], 0.25).joy(1.9, 116, 70).home(3);
    },
  },
  "hash-generator": {
    accent: INK.teal, wear: ["goggles", "apronTeal"],
    props: {
      doc: { art: sheet(26, 32, lines(16, [-9, -3, 3, 9])), at: [38, 98], r: -8 },
      mix: { art: `<path d="M-20-24h40l-5 38h-30z" fill="#d5f0ff" fill-opacity=".75" stroke="#7fb9dc" stroke-width="2.500"/>${at(0, 21, solid(38, 14, 5, "#4a68c9"))}<circle cy="21" r="3.500" fill="${INK.red}"/>`, at: [88, 113] },
      swirl: { art: `${stroke("M-10 6C-12-6 12-6 10 4 8 12-6 10-4 3-2-1 5 0 4 3", INK.teal, 4)}`, at: [88, 111], hidden: true },
      id: { art: `<circle r="17" fill="${INK.teal}"/><circle r="17" fill="url(#chlat-shade)"/>${stroke("M-9 6C-11-8 11-10 9 5M-4.500 9C-7-4 6-5 4.500 5M0 10V2", "#fff", 2.600)}`, at: [88, 106], hidden: true, layer: "top" },
    },
    rest: { l: [44, 112], r: [110, 118], look: [-2, 3] },
    act(a) {
      a.mood(0, "calm").look(0, -4, 2).carry(0.05, "l", ["doc"], [44, -26], 0.36, "power2.out").look(0.2, 1, 0).prop(0.44, "doc", { y: 104, r: 30, sx: 0.7, sy: 0.7 }, 0.2, "power2.in").prop(0.62, "doc", { o: 0 }, 0.05).hand(0.48, "l", [82, 86], 0.18).mood(0.66, "effort")
        .put(0.66, "swirl", { o: 1 }).prop(0.66, "swirl", { r: 1080 }, 0.9, "power1.inOut").shake(0.66, ["mix", "swirl"], "l", 4, 11, 0.075).shake(0.7, [], "r", 3, 9, 0.075).look(0.7, 1, 5)
        .prop(1.56, "swirl", { o: 0 }, 0.08).mood(1.58, "wow").pop(1.58, "id").hand(1.6, "l", [56, 110], 0.25).prop(1.62, "id", { x: 128, y: 82 }, 0.38, "back.out(1.7)").hand(1.62, "r", [122, 100], 0.3).look(1.65, 5, -1).joy(1.95, 126, 78).prop(2.9, "id", { o: 0 }, 0.12).put(3.03, "swirl", { r: 0 }).home(3.04);
    },
  },
  "password-generator": {
    accent: INK.yellow, wear: ["capBlue", "vestGreen"],
    props: {
      shackle: { art: stroke("M-13 8V-4a13 13 0 0 1 26 0V8", "#8b9bc9", 7), at: [72, 92], r: 0 },
      lock: { art: `${solid(48, 38, 9, INK.yellow)}<circle cy="-3" r="5" fill="#7c4a03"/><path d="M-2.500-2h5L4 9h-8z" fill="#7c4a03"/>`, at: [72, 119] },
      key: { art: `<circle cx="9" r="8" fill="none" stroke="${INK.orange}" stroke-width="5"/><path d="M1 0h-19M-17 0v7M-10 0v5" stroke="${INK.orange}" stroke-width="5" stroke-linecap="round"/>`, at: [124, 108] },
      dots: { art: `${solid(48, 17, 8, "#1d2a63")}${[-14, -5, 5, 14].map((x) => `<circle cx="${x}" r="3" fill="#7ee0ff"/>`).join("")}`, at: [124, 72], hidden: true },
    },
    rest: { l: [46, 122], r: [131, 114], look: [-1, 4] },
    act(a) {
      a.mood(0, "think").look(0, 5, 4).head(0, { r: 6 }).put(0, "shackle", { y: 92 }).prop(0.05, "shackle", { y: 84, r: 0 }, 0.2).mood(0.3, "focus").carry(0.3, "r", ["key"], [-34, 9], 0.3).look(0.3, 0, 5).head(0.3, { r: 0 })
        .prop(0.66, "key", { sy: -0.35 }, 0.2).hand(0.66, "r", [97, 113], 0.2).body(0.66, { r: -3 }, 0.2).prop(0.86, "shackle", { y: 93 }, 0.1, "power4.in").squish(0.96, "lock", 0.12).sparks(0.96, 72, 104).mood(0.98, "wow").body(0.96, { r: 0 })
        .prop(1.2, "key", { sy: 1 }, 0.14).hand(1.2, "r", [99, 122], 0.14).carry(1.36, "r", ["key"], [36, -6], 0.3).hand(1.3, "l", [58, 98], 0.2).tap(1.52, "l", 0, 6).tap(1.74, "l", 0, 6).pop(1.45, "dots").look(1.5, 5, -2).joy(1.95, 112, 74).home(3.05);
    },
  },
});
