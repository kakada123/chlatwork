import { defineScenes } from "../act";
import { INK, at, badge, box, bubble, bulb, gauge, heart, lines, note, openBox, pencil, photo, play, pointer, sheet, solid, stroke, text, tile, video, wave, shape, EDGE } from "../art";

const calendarPage = (day: string, color: string) => `${sheet(46, 44)}<path d="M-23-18a4 4 0 0 1 4-4h38a4 4 0 0 1 4 4v7h-46z" fill="${color}"/>${stroke("M-10-25v6M10-25v6", "#5670c9", 3)}${text(day, 21, INK.dark, 14)}`;
const die = (color: string, mark: string) => `${solid(17, 17, 4, "#fff")}${box(17, 17, 4, "none", EDGE)}${mark ? text(mark, 11, color) : `<circle r="3" fill="${color}"/>`}`;
const confetti = (color: string) => box(6, 4, 1, color);

export default defineScenes({
  "room-13": {
    accent: "#5450b8", wear: [],
    props: {
      frame: { ground: true, at: [131, 98], art: box(48, 88, 4, "#101229", EDGE) },
      eyes: { ground: true, hidden: true, at: [127, 91], art: stroke("M-8-2l5 3M8-2L3 1", "#ff625b", 4) },
      // Draw left of the right hinge so scaling the panel keeps its far edge fixed.
      door: {
        ground: true, at: [152, 98],
        art: at(-21, 0, solid(42, 82, 2, "#414278") + at(0, -18, box(32, 23, 4, "#ffe39a") + text("13", 19, INK.dark))
          + at(-14, 6, solid(8, 8, 4, "#ffc54d"))),
      },
      torch: {
        at: [65, 116], r: -12, layer: "top",
        art: '<path d="M16-5L80-24V24L16 5Z" fill="#ffe889" opacity=".38"/>'
          + solid(24, 11, 4, INK.dark) + shape("M6-5L17-10V10L6 5Z", "#efa531") + stroke("M17-8V8", "#fff6bb", 4),
      },
    },
    rest: { l: [65, 116], r: [99, 120], look: [4, 1] },
    act(a) {
      a.mood(0, "focus").look(0, 5, -2).prop(0, "torch", { r: -30 }, 0.45)
        .hand(0.35, "r", [117, 104], 0.35).mood(0.65, "worry")
        .prop(0.75, "door", { sx: 0.2 }, 0.65).hand(0.75, "r", [145, 104], 0.65)
        .prop(0.75, "torch", { r: -21 }, 0.65).look(1.1, 6, 1)
        .prop(1.45, "eyes", { o: 1 }, 0.08).mood(1.55, "wow", 0.08).hop(1.55, 13)
        .hand(1.55, "r", [97, 95], 0.16).head(1.55, { r: -9 }, 0.15)
        .prop(1.55, "torch", { r: -51 }, 0.15).prop(1.9, "torch", { r: -22 }, 0.3)
        .prop(2.3, "eyes", { o: 0 }, 0.1).prop(2.4, "door", { sx: 1 }, 0.24, "power2.in")
        .home(2.7);
    },
  },
  "khmer-calendar": {
    accent: INK.red, wear: ["krama", "flower"],
    props: {
      moon: { ground: true, art: `<circle r="11" fill="url(#chlat-gold)"/><circle cx="-3" cy="-3" r="2" fill="#e09a1e" opacity=".6"/><circle cx="4" cy="3" r="2.600" fill="#e09a1e" opacity=".5"/>`, at: [134, 72], hidden: true, layer: "back" },
      next: { art: calendarPage("២", INK.red), at: [80, 110] }, page: { art: calendarPage("១", INK.red), at: [80, 110] },
    },
    rest: { l: [55, 120], r: [105, 120], look: [0, 4] },
    act(a) {
      a.look(0, 0, 5).mood(0.1, "think").hand(0.1, "r", [102, 96], 0.22).mood(0.35, "focus")
        .prop(0.36, "page", { r: -4 }, 0.14).hand(0.36, "r", [99, 92], 0.14)
        // The torn page keeps drifting after the hand lets go.
        .hand(0.52, "r", [120, 74], 0.26, "power2.in").prop(0.52, "page", { x: 104, y: 86, r: 22 }, 0.26, "power2.in").look(0.6, 5, -1).head(0.55, { r: 6 }).squish(0.78, "next", 0.08)
        .prop(0.78, "page", { x: 142, y: 98, r: 58, sx: 0.7, sy: 0.7 }, 0.5, "sine.out").prop(1.28, "page", { x: 132, y: 134, r: 20, o: 0 }, 0.45, "sine.in")
        .mood(0.85, "wow").hand(1, "r", [105, 118], 0.3).look(1.1, 0, 5).head(1.1, { r: 0 }).put(1.3, "moon", { o: 1, y: 88, sx: 0.3, sy: 0.3 }).prop(1.3, "moon", { y: 60, sx: 1, sy: 1 }, 0.6, "back.out(1.6)").look(1.4, 5, -4).joy(1.7, 100, 78).prop(2.7, "moon", { o: 0 }, 0.2).put(2.9, "page", { x: 80, y: 110, r: 0, sx: 1, sy: 1 }).home(2.95);
    },
  },
  "youtube-downloader": {
    accent: INK.red, wear: ["capRed"],
    props: {
      cloud: { ground: true, art: `<path d="M-24 8a10 10 0 0 1 1-20A15 15 0 0 1 6-19 13 13 0 0 1 25-7a8 8 0 0 1-2 15z" fill="#cfe8ff"/><path d="M-24 8a10 10 0 0 1 1-20A15 15 0 0 1 6-19 13 13 0 0 1 25-7a8 8 0 0 1-2 15z" fill="url(#chlat-shade)"/>`, at: [128, 34], layer: "back", s: 0.95 },
      clip: { art: video(38, 27), at: [128, 40], hidden: true },
      crate: { art: openBox(50, 26, "#4a8dff") + stroke("M0-5v9M-5 1l5 5 5-5", "#fff", 3), at: [80, 122] },
    },
    rest: { l: [55, 120], r: [105, 120], look: [3, -2], head: 5 },
    act(a) {
      a.mood(0, "wow").look(0, 5, -5).head(0, { r: 10 }).squish(0.05, "cloud", 0.12).put(0.25, "clip", { o: 1, sx: 0.6, sy: 0.6 })
        .prop(0.25, "clip", { y: 78, sx: 1, sy: 1, r: 14 }, 0.4, "power1.in").mood(0.5, "focus")
        .carry(0.3, "lr", ["crate"], [43, 0], 0.34, "power2.out").body(0.3, { r: 10, x: 8 }, 0.34).look(0.5, 5, 1).prop(0.65, "clip", { y: 112, r: 0, o: 1 }, 0.16, "power1.in").prop(0.79, "clip", { o: 0 }, 0.04)
        .squish(0.8, "crate", 0.24).carry(0.8, "lr", ["crate"], [0, 6], 0.09).carry(0.89, "lr", ["crate"], [0, -6], 0.25, "back.out(3)").body(0.8, { sy: 0.92 }, 0.09).body(0.9, { sy: 1 }, 0.4, "elastic.out(1,.5)")
        .carry(1.25, "lr", ["crate"], [-43, 0], 0.4).body(1.25, { r: 0, x: 0 }, 0.4).head(1.25, { r: 0 }).look(1.3, 0, 5).put(1.6, "clip", { x: 80, y: 108, o: 1, sx: 0.8, sy: 0.8 }).prop(1.6, "clip", { y: 92, sx: 1, sy: 1 }, 0.35, "back.out(2)").joy(1.75, 80, 84).prop(2.7, "clip", { y: 114, sx: 0.7, sy: 0.7 }, 0.2, "power2.in").prop(2.85, "clip", { o: 0 }, 0.06).home(2.95);
    },
  },
  "chlatwork-link": {
    accent: INK.blue, wear: ["scarfViolet"],
    props: {
      a: { art: `<g transform="rotate(-20)">${box(40, 21, 10.500, "none", `stroke="${INK.blue}" stroke-width="8"`)}${stroke("M-12-10.500H8", "#a8cbff", 2)}</g>`, at: [42, 106] },
      b: { art: `<g transform="rotate(-20)">${box(40, 21, 10.500, "none", `stroke="${INK.violet}" stroke-width="8"`)}${stroke("M-12-10.500H8", "#dccdff", 2)}</g>`, at: [118, 106] },
    },
    rest: { l: [31, 118], r: [130, 112], look: [0, 3] },
    act(a) {
      a.look(0, -5, 3, 0.15).look(0.2, 5, 3, 0.2).mood(0.35, "focus").look(0.4, 0, 4).carry(0.4, "l", ["a"], [-8, 2], 0.2).carry(0.4, "r", ["b"], [8, -2], 0.2).body(0.4, { sy: 1.04 })
        .carry(0.66, "l", ["a"], [30, 1], 0.2, "power4.in").carry(0.66, "r", ["b"], [-30, -1], 0.2, "power4.in").body(0.66, { sy: 0.95 }, 0.2).sparks(0.86, 80, 104).squish(0.86, "a", 0.14).squish(0.86, "b", 0.14).mood(0.88, "wow").body(0.87, { sy: 1 }, 0.4, "elastic.out(1,.5)")
        // Two tugs prove the links hold.
        .mood(1.2, "effort").shake(1.2, ["a", "b"], "lr", 3, 4, 0.08).carry(1.62, "lr", ["a", "b"], [0, -12], 0.28, "back.out(2)").joy(1.75, 80, 78).home(2.85);
    },
  },
  "text-to-voice": {
    accent: INK.cyan, wear: ["headphones"],
    props: {
      script: { art: sheet(32, 38, `${text("ក ខ", 12, INK.dark, -6)}${lines(20, [2, 8, 13])}`), at: [38, 108], r: -6 },
      mic: { ground: true, art: `${stroke("M0 4v26M-9 31h18", "#5670c9", 4)}<rect x="-7.500" y="-15" width="15" height="23" rx="7.500" fill="${INK.cyan}"/><rect x="-7.500" y="-15" width="15" height="23" rx="7.500" fill="url(#chlat-shade)"/>${stroke("M-4-8h8M-4-3h8", "#fff", 1.600)}`, at: [110, 102] },
      v1: { ground: true, art: wave([8, 16, 10]), at: [138, 92], hidden: true }, v2: { ground: true, art: wave([14, 24, 18], INK.cyan), at: [140, 92], hidden: true },
    },
    rest: { l: [48, 118], r: [108, 116], look: [-3, 2] },
    act(a) {
      a.mood(0, "wow").look(0, -4, 3).head(0, { r: -4 }).body(0, { sy: 1.05 }, 0.25).hand(0.05, "r", [104, 112], 0.2).body(0.3, { sy: 1 }, 0.2).head(0.3, { r: 6, x: 3 }, 0.2);
      a.talk(0.35, 10, 0.15);
      [0.35, 0.65, 0.95, 1.25, 1.55].forEach((t, i) => { const id = i % 2 ? "v2" : "v1"; const other = i % 2 ? "v1" : "v2"; a.put(t, other, { o: 0 }).put(t, id, { o: 1, sy: 0.4, sx: 1 }).prop(t, id, { sy: 1.2 }, 0.14, "power2.out").prop(t + 0.15, id, { sy: 0.6 }, 0.13); });
      a.look(0.35, -4, 1, 0.2).look(0.75, -3, 4, 0.3).look(1.2, -4, 2, 0.2).carry(0.7, "l", ["script"], [1, -4], 0.4).prop(1.85, "v1", { o: 0 }, 0.12).prop(1.85, "v2", { o: 0 }, 0.12).joy(1.9, 110, 82).home(3);
    },
  },
  "khmer-unicode-fixer": {
    accent: INK.orange, wear: ["hardHatOrange", "vestViolet"],
    props: {
      bad: { art: tile("ក", INK.red, 38), at: [66, 114], r: -20 }, good: { art: tile("ក", INK.green, 38), at: [66, 114], hidden: true },
      wrench: { art: `<path d="M-3 24V-4a9 9 0 0 1-4-13l6 6h3l5-6a9 9 0 0 1-4 13V24a3 3 0 0 1-6 0z" fill="#aebbe0"/><path d="M-3 24V-4a9 9 0 0 1-4-13l6 6h3l5-6a9 9 0 0 1-4 13V24a3 3 0 0 1-6 0z" fill="url(#chlat-shade)"/>`, at: [116, 106], r: 20 },
      ok: { art: badge(9), at: [86, 96], hidden: true, layer: "top" },
    },
    rest: { l: [44, 120], r: [110, 122], look: [-1, 4] },
    act(a) {
      a.mood(0, "worry").look(0, -2, 5).head(0, { r: -13 }).mood(0.4, "focus").head(0.4, { r: 0 })
        .hand(0.35, "r", [104, 118], 0.26).prop(0.35, "wrench", { x: 94, y: 104, r: -34 }, 0.26)
        .hand(0.66, "r", [110, 108], 0.2, "power2.in").prop(0.66, "wrench", { x: 97, y: 99, r: -54 }, 0.2, "power2.in").prop(0.66, "bad", { r: -10 }, 0.2, "power2.in").mood(0.66, "effort").body(0.66, { r: 3 })
        .hand(0.92, "r", [104, 118], 0.14).prop(0.92, "wrench", { x: 94, y: 104, r: -34 }, 0.14).hand(1.1, "r", [111, 106], 0.2, "power3.in").prop(1.1, "wrench", { x: 98, y: 98, r: -58 }, 0.2, "power3.in").prop(1.1, "bad", { r: 0 }, 0.2, "power3.in")
        .swap(1.3, "bad", "good", 0.08).pop(1.3, "good").mood(1.34, "wow").pop(1.45, "ok").body(1.35, { r: 0 }).hand(1.45, "r", [112, 116], 0.25).prop(1.45, "wrench", { x: 118, y: 100, r: 20 }, 0.25).joy(1.75, 74, 92).home(2.85);
    },
  },
  calculator: {
    accent: INK.teal, wear: ["glasses", "tieBlue"],
    props: {
      calc: { art: `${solid(42, 54, 7, "#3b55b0")}${at(0, -17, box(33, 13, 3, "#c6f3de"))}${[0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => `<rect x="${-16 + x * 11.500}" y="${-6 + y * 10.500}" width="9" height="8" rx="2.500" fill="${x === 2 && y === 2 ? INK.orange : "#fff"}"/>`)).join("")}`, at: [66, 110] },
      sum: { art: text("+30", 10, "#0d5b43"), at: [66, 93], hidden: true }, sum0: { art: text("0", 10, "#0d5b43"), at: [75, 93] },
      day: { art: `${sheet(34, 34)}<path d="M-17-13a4 4 0 0 1 4-4h26a4 4 0 0 1 4 4v5h-34z" fill="${INK.teal}"/>${text("30", 15, INK.dark, 11)}`, at: [122, 98], hidden: true, layer: "back" },
    },
    rest: { l: [46, 122], r: [92, 122], look: [-1, 4] },
    act(a) {
      a.mood(0, "focus").look(0, -2, 5).head(0, { r: -4 });
      const keys: [number, number][] = [[56, 108], [66, 118], [78, 108], [56, 128], [66, 108], [78, 118]];
      keys.forEach(([x, y], i) => { const t = 0.12 + i * 0.17; a.hand(t, "r", [x + 4, y - 3], 0.09).hand(t + 0.09, "r", [x + 3, y + 2], 0.04).look(t, x / 12 - 7, 4 + i % 2, 0.08).squish(t + 0.12, "calc", 0.02); });
      a.put(0.35, "sum0", { o: 0 }).put(0.35, "sum", { o: 1 }).hand(1.2, "r", [82, 112], 0.14, "power2.out").hand(1.36, "r", [82, 129], 0.09, "power4.in").squish(1.45, "calc", 0.09).mood(1.48, "wow")
        .pop(1.55, "day").prop(1.55, "day", { y: 86 }, 0.4, "back.out(2)").look(1.6, 5, 0).head(1.6, { r: 6 }).hand(1.6, "r", [118, 106], 0.3).joy(1.9, 114, 82).home(3);
    },
  },
  stopwatch: {
    accent: INK.teal, wear: ["headbandRed"],
    props: {
      watch: { art: `${at(0, -27, solid(9, 9, 3, INK.red))}${at(17, -19, solid(7, 8, 2, "#5670c9"), 42)}${gauge()}`, at: [80, 111] },
      hand: { art: pointer(14), at: [80, 111] },
    },
    rest: { l: [56, 119], r: [104, 119], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, 0, 2).hand(0.05, "r", [83, 74], 0.24, "power2.out").hand(0.32, "r", [81, 81], 0.07, "power4.in").squish(0.39, "watch", 0.08).look(0.42, 0, 5)
        .prop(0.4, "hand", { r: 720 }, 1.3, "power1.inOut").hand(0.55, "r", [104, 119], 0.25)
        // Running on the spot while the time runs.
        ;[0, 1, 2, 3, 4, 5].forEach((i) => a.tl.to(a.pose.all, { y: i % 2 ? 0 : -4, duration: 0.17, ease: "sine.inOut" }, 0.6 + i * 0.17).to(a.pose.body, { r: i % 2 ? 4 : -4, duration: 0.17, ease: "sine.inOut" }, 0.6 + i * 0.17));
      a.hand(1.5, "r", [83, 74], 0.16).hand(1.67, "r", [81, 81], 0.06, "power4.in").squish(1.73, "watch", 0.1).body(1.7, { r: 0 }, 0.2).mood(1.75, "wow").hand(1.9, "r", [104, 119], 0.25).joy(1.95, 80, 84).put(3.05, "hand", { r: 0 }).home(3.06);
    },
  },
  "lucky-draw": {
    accent: INK.violet, wear: ["party"],
    props: {
      ticket: { art: `${solid(32, 18, 4, INK.violet)}${at(0, 0, `<path d="M0-6l1.800 3.700 4 .6-2.900 2.800.7 4L0 3.200-3.600 5.100l.7-4L-5.800-1.700l4-.6z" fill="#fff"/>`)}<circle cx="-16" r="3" fill="#fff" opacity=".6"/><circle cx="16" r="3" fill="#fff" opacity=".6"/>`, at: [80, 106], hidden: true },
      drum: { art: `${solid(56, 38, 8, INK.violet)}${at(0, -17, solid(26, 7, 3.500, "#4c1d95"))}${text("?", 23, "#fff", 13)}`, at: [80, 116] },
      ...Object.fromEntries([INK.red, INK.blue, INK.green, INK.pink, INK.orange, INK.teal].map((c, i) => [`k${i}`, { art: confetti(c), at: [80, 76] as [number, number], hidden: true, layer: "top" as const }])),
    },
    rest: { l: [50, 118], r: [110, 118], look: [0, 4] },
    act(a) {
      a.mood(0, "happy").shake(0.05, ["drum"], "lr", 9, 7, 0.09).tl.to(a.pose.body, { r: 3, duration: 0.09, yoyo: true, repeat: 6 }, 0.05);
      a.mood(0.75, "think").look(0.8, 3, -5).hand(0.8, "r", [84, 88], 0.2).hand(1, "r", [81, 100], 0.16).shake(1.2, [], "r", 6, 4, 0.08).body(1, { r: 0 }).head(1, { r: 8 })
        .put(1.58, "ticket", { o: 1, y: 100 }).mood(1.62, "wow").hand(1.62, "r", [96, 68], 0.26, "back.out(2)").prop(1.62, "ticket", { x: 88, y: 60, r: -8 }, 0.26, "back.out(2)").look(1.65, 2, -2).head(1.62, { r: 0 });
      // The ticket is held out beside the face, never across it.
      a.hand(1.95, "r", [124, 76], 0.22).prop(1.95, "ticket", { x: 128, y: 64, r: 10, sx: 1.15, sy: 1.15 }, 0.22).look(1.95, 5, -2);
      for (let i = 0; i < 6; i++) a.put(2.1, `k${i}`, { o: 1, x: 80, y: 78, r: 0 }).prop(2.1, `k${i}`, { x: 24 + i * 22, y: 20 + i % 3 * 9, r: 200 + i * 40 }, 0.4, "power3.out").prop(2.5, `k${i}`, { y: 92 + i % 2 * 14, r: 460 }, 0.75, "sine.in").prop(3.05, `k${i}`, { o: 0 }, 0.2);
      a.joy(2.1, 122, 62).prop(3.05, "ticket", { o: 0 }, 0.15).home(3.25);
    },
  },
  "kla-klok": {
    accent: INK.red, wear: ["krama", "beretRed"],
    props: {
      plate: { ground: true, art: `<ellipse rx="42" ry="10" fill="#f0cc82"/><ellipse rx="42" ry="10" fill="url(#chlat-shade)"/><ellipse cy="-2" rx="35" ry="6.500" fill="#fff" opacity=".55"/>`, at: [80, 132] },
      d1: { ground: true, art: die(INK.orange, "ខ"), at: [62, 122] }, d2: { ground: true, art: die(INK.green, "ឃ"), at: [80, 125] }, d3: { ground: true, art: die(INK.red, "ម"), at: [98, 122] },
      bowl: { art: `<path d="M-34 14C-34-14-18-22 0-22s34 8 34 36c-18 6-50 6-68 0z" fill="${INK.red}"/><path d="M-34 14C-34-14-18-22 0-22s34 8 34 36c-18 6-50 6-68 0z" fill="url(#chlat-shade)"/><circle cy="-22" r="5" fill="${INK.yellow}"/>${stroke("M-31 6C-12 12 12 12 31 6", INK.yellow, 3)}`, at: [80, 116] },
    },
    rest: { l: [49, 116], r: [111, 116], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, 0, 5).shake(0.08, ["bowl", "plate"], "lr", 9, 8, 0.085).body(0.08, { sy: 0.96 }).mood(0.85, "think").head(0.9, { r: 9 }).body(0.85, { sy: 1 })
        // Leaning in for a peek before the reveal.
        .carry(0.95, "lr", ["bowl"], [0, -4], 0.18).prop(0.95, "bowl", { r: 6 }, 0.18).look(1, 2, 6).carry(1.3, "lr", ["bowl"], [0, 4], 0.12).prop(1.3, "bowl", { r: 0 }, 0.12)
        .put(1.44, "d1", { r: -8 }).put(1.44, "d3", { r: 12 }).carry(1.45, "lr", ["bowl"], [0, -44], 0.28, "back.out(1.7)").mood(1.5, "wow").head(1.45, { r: 0, y: -2 })
        .prop(1.45, "d1", { y: 116 }, 0.14).prop(1.59, "d1", { y: 122 }, 0.25, "bounce.out").prop(1.52, "d3", { y: 115 }, 0.14).prop(1.66, "d3", { y: 122 }, 0.25, "bounce.out")
        .carry(1.95, "lr", ["bowl"], [0, 16], 0.22).prop(1.95, "bowl", { o: 0.0 }, 0.18).mood(2, "happy").hands(1.98, [46, 100], [114, 100], 0.25).sparks(2.05, 80, 112).hop(2.05).home(3.1);
    },
  },
  tasks: {
    accent: INK.green, wear: ["capGreen"],
    props: {
      board: { art: `${solid(48, 56, 6, INK.wood)}${sheet(40, 46)}${at(0, -26, solid(18, 7, 3, "#5670c9"))}${[-12, 2, 16].map((y) => `<rect x="-15" y="${y - 4.500}" width="9" height="9" rx="2.500" fill="#fff" stroke="${INK.line}" stroke-width="2"/>${stroke(`M-1 ${y}h14`, INK.line)}`).join("")}`, at: [66, 110] },
      ...Object.fromEntries([98, 112, 126].map((y, i) => [`c${i}`, { art: stroke("M-4 0l3 3.500 7-8", INK.green, 3.600), at: [56, y] as [number, number], hidden: true }])),
      pen: { art: pencil(), at: [106, 104] },
    },
    rest: { l: [42, 118], r: [111, 96], look: [-1, 4] },
    act(a) {
      a.mood(0, "focus").look(0, -2, 2);
      [98, 112, 126].forEach((y, i) => { const t = 0.1 + i * 0.52; a.hand(t, "r", [64, y - 11], 0.18).prop(t, "pen", { x: 57, y: y - 1 }, 0.18).look(t, -2, 2 + i * 2).carry(t + 0.2, "r", ["pen"], [2, 3], 0.07).carry(t + 0.27, "r", ["pen"], [8, -9], 0.12).pop(t + 0.24, `c${i}`, 1, 0.25).tl.to(a.pose.head, { y: 3, duration: 0.08, yoyo: true, repeat: 1 }, t + 0.38); });
      a.hand(1.66, "r", [118, 78], 0.28, "back.out(2)").prop(1.66, "pen", { x: 113, y: 86 }, 0.28, "back.out(2)").joy(1.75, 70, 88).home(2.85);
    },
  },
  prep: {
    accent: INK.violet, wear: ["glasses", "graduate"],
    props: {
      book: { art: `<path d="M-30-13C-18-19-6-17 0-12 6-17 18-19 30-13v28C18 9 6 11 0 16-6 11-18 9-30 15z" fill="#fff" ${EDGE}/><path d="M-30 15C-18 9-6 11 0 16 6 11 18 9 30 15v5C18 14 6 16 0 21-6 16-18 14-30 20z" fill="${INK.violet}"/>${stroke("M0-12v28", INK.line, 2)}${stroke("M-23-7c6-2 11-2 16 1M-23 0c6-2 11-2 16 1M7-6c5-3 10-3 16-1M7 1c5-3 10-3 16-1", INK.line, 2.400)}`, at: [80, 114] },
      leaf: { art: `<path d="M0-12C6-17 18-19 30-13v28C18 9 6 11 0 16z" fill="#f3efff" ${EDGE}/>`, at: [80, 114] },
      star: { art: solid(8, 22, 2, INK.yellow), at: [97, 95], hidden: true },
    },
    rest: { l: [51, 122], r: [109, 122], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, -5, 5, 0.15).look(0.2, 5, 5, 0.35);
      [0.45, 1.05].forEach((t) => a.hand(t, "r", [108, 105], 0.14).hand(t + 0.15, "r", [82, 95], 0.16, "power1.in").prop(t + 0.15, "leaf", { sx: 0.04, y: 110 }, 0.16, "power1.in").hand(t + 0.31, "r", [58, 106], 0.16, "power1.out").prop(t + 0.31, "leaf", { sx: -1, y: 114 }, 0.16, "power1.out").look(t + 0.1, 3, 4).look(t + 0.35, -4, 5).hand(t + 0.48, "r", [109, 120], 0.16).put(t + 0.5, "leaf", { sx: 1 }));
      a.mood(1.65, "think").look(1.65, 3, 4).put(1.8, "star", { o: 1, y: 78 }).hand(1.6, "r", [98, 80], 0.2).prop(1.82, "star", { y: 98 }, 0.18, "power3.in").hand(1.82, "r", [100, 92], 0.18, "power3.in").squish(2, "book", 0.06).joy(2.1, 80, 88).home(3.15);
    },
  },
  moment: {
    accent: INK.pink, wear: ["bowRed", "flower"],
    props: {
      snap: { art: photo(30, 28, 1), at: [74, 112], hidden: true, layer: "back" }, love: { art: heart(15), at: [92, 110], hidden: true, layer: "top" }, love2: { art: heart(9, INK.pink), at: [70, 110], hidden: true, layer: "top" },
      gift: { art: `${solid(48, 32, 5, INK.pink)}${box(9, 32, 0, INK.yellow)}`, at: [80, 122] },
      lid: { art: `${solid(56, 12, 4, "#e84f97")}${box(9, 12, 0, INK.yellow)}${stroke("M0-6c-4-9-14-9-13-3 0 3 7 4 13 3 6 1 13 0 13-3 1-6-9-6-13 3z", INK.yellow, 3.500)}`, at: [80, 102] },
    },
    rest: { l: [51, 108], r: [109, 108], look: [0, 4] },
    act(a) {
      a.mood(0, "wow").look(0, 0, 5).shake(0.05, ["gift", "lid"], "lr", 4, 4, 0.08).head(0.1, { r: 6 }, 0.2).body(0.42, { sy: 0.95 }, 0.15)
        .carry(0.6, "lr", ["lid"], [0, -20], 0.22, "power3.out").body(0.6, { sy: 1 }).carry(0.84, "r", ["lid"], [28, 14], 0.3).prop(0.84, "lid", { r: 32 }, 0.3).hand(0.84, "l", [54, 106], 0.3)
        .put(0.72, "love", { o: 1, sx: 0.3, sy: 0.3 }).prop(0.72, "love", { x: 136, y: 58, sx: 1, sy: 1, r: 12 }, 0.55, "back.out(1.5)").put(0.82, "love2", { o: 1, sx: 0.3, sy: 0.3 }).prop(0.82, "love2", { x: 38, y: 70, sx: 1, sy: 1, r: -14 }, 0.6, "back.out(1.5)")
        .put(0.9, "snap", { o: 1, y: 106 }).prop(0.9, "snap", { x: 32, y: 96, r: -12 }, 0.4, "back.out(1.4)").hand(1.15, "l", [40, 106], 0.2).look(1, -4, 1).look(1.35, 5, -3)
        .prop(1.3, "love", { y: 48 }, 0.8, "sine.inOut").prop(1.4, "love2", { y: 60 }, 0.8, "sine.inOut").joy(1.55, 80, 84).prop(2.5, "love", { o: 0 }, 0.18).prop(2.5, "love2", { o: 0 }, 0.18).prop(2.5, "snap", { o: 0 }, 0.18).home(2.7);
    },
  },
  food: {
    accent: INK.orange, wear: ["chef", "apronOrange"],
    props: {
      fire: { ground: true, art: shape("M0 8c-9 0-11-7-7-12 1 3 3 3 3 0 0-5 4-7 5-10 6 4 9 8 8 14-1 5-4 8-9 8z", INK.orange) + shape("M1 8c-4 0-5-4-2-7 3 0 3-2 3-4 3 3 4 11-1 11z", INK.yellow), at: [80, 136] },
      f1: { art: `<circle r="5.500" fill="${INK.green}"/><circle r="5.500" fill="url(#chlat-shade)"/>`, at: [70, 113] }, f2: { art: solid(12, 8, 3, INK.red), at: [82, 112] }, f3: { art: `<path d="M-6 3C-7-6 7-6 6 3z" fill="#ffb37a"/><path d="M-6 3C-7-6 7-6 6 3z" fill="url(#chlat-shade)"/>`, at: [92, 113] },
      wok: { art: `<path d="M-33-6h66C32 10 20 14 0 14S-32 10-33-6z" fill="#3a4a86"/><path d="M-33-6h66C32 10 20 14 0 14S-32 10-33-6z" fill="url(#chlat-shade)"/><path d="M33-5l15-6" stroke="${INK.wood}" stroke-width="6" stroke-linecap="round"/><path d="M-33-6h66" stroke="#8fa3e6" stroke-width="3" stroke-linecap="round"/>`, at: [80, 119] },
    },
    rest: { l: [51, 116], r: [122, 109], look: [0, 4] },
    act(a) {
      const all = ["wok", "f1", "f2", "f3"];
      a.mood(0, "focus").look(0, 0, 5).carry(0.05, "r", all, [-7, 2], 0.16).carry(0.21, "r", all, [12, -1], 0.16).carry(0.37, "r", all, [-9, 2], 0.16).squish(0.1, "fire", -0.35).squish(0.6, "fire", -0.5)
        .carry(0.56, "r", all, [4, 5], 0.14).body(0.56, { sy: 0.95 }, 0.14).carry(0.71, "r", ["wok"], [0, -13], 0.13, "power3.out").body(0.71, { sy: 1.04 }, 0.13).mood(0.75, "wow").look(0.78, 0, -4);
      // The toss passes in front of the chest, below the face.
      [["f1", 62, 66, -200], ["f2", 82, 80, 360], ["f3", 104, 66, 220]].forEach(([id, x, y, r], i) => a.prop(0.74 + i * 0.03, id as string, { x: (x as number) + (i - 1) * 24, y: y as number, r: (r as number) / 2 }, 0.33, "power2.out").prop(1.08 + i * 0.03, id as string, { x: 70 + i * 11, y: 113, r: r as number }, 0.3, "power2.in"));
      a.carry(0.95, "r", ["wok"], [0, 8], 0.3).squish(1.4, "wok", 0.08).look(1.2, 0, 5).body(1.4, { sy: 0.97 }, 0.08).body(1.48, { sy: 1 }, 0.3).hand(1.6, "l", [36, 90], 0.25, "back.out(2)").joy(1.65, 80, 98);
      ["f1", "f2", "f3"].forEach((id, i) => a.put(2.68, id, { r: 0, x: 70 + i * 11 }));
      a.home(2.7);
    },
  },
  creator: {
    accent: INK.violet, wear: ["wizard"],
    props: {
      card: { art: `${solid(44, 36, 6, "#fff")}${box(44, 36, 6, "none", EDGE)}${at(0, 0, `<rect x="-17" y="-13" width="34" height="26" rx="4" fill="none" stroke="${INK.line}" stroke-width="2" stroke-dasharray="4 4"/>`)}`, at: [48, 114] },
      made: { art: `${solid(44, 36, 6, INK.violet)}${at(-7, 0, play(15))}${at(13, -7, heart(5, "#ffd1e8"))}${stroke("M8 8h9M8 3h9", "#fff", 2.600)}`, at: [48, 114], hidden: true },
      wand: { art: `<path d="M-14 14L6-6" stroke="#33479f" stroke-width="4.500" stroke-linecap="round"/><path transform="translate(9 -9)" d="M0-9L2.600-2.900 9-2.500 4 1.700 5.700 8 0 4.600-5.700 8-4 1.700-9-2.500l6.400-.4z" fill="url(#chlat-gold)"/>`, at: [124, 94] },
    },
    rest: { l: [30, 126], r: [111, 107], look: [-2, 3] },
    act(a) {
      a.mood(0, "think").look(0, -3, 4).head(0, { r: -5 }).carry(0.1, "r", ["wand"], [2, -22], 0.28, "power2.out").body(0.1, { r: 5 }).look(0.2, 4, -3)
        .carry(0.45, "r", ["wand"], [-16, -4], 0.16).carry(0.61, "r", ["wand"], [14, 6], 0.16).carry(0.8, "r", ["wand"], [-34, 26], 0.18, "power3.in").prop(0.8, "wand", { r: -70 }, 0.18, "power3.in").body(0.8, { r: -5 }, 0.18).look(0.8, -4, 4)
        .sparks(0.98, 52, 104, 1.1).swap(1.02, "card", "made", 0.08).pop(1.02, "made").mood(1.05, "wow").body(1.15, { r: 0 }).carry(1.35, "r", ["wand"], [30, -10], 0.3).prop(1.35, "wand", { r: 0 }, 0.3).carry(1.5, "l", ["made"], [2, -10], 0.3, "back.out(2)").joy(1.7, 50, 88).home(2.85);
    },
  },
});
