import { defineScenes, sampeah, type Act } from "../act";
import { INK, at, box, coin, friend, heart, note, openBox, pdf, photo, play, qr, solid, stroke, tile, text, shape, EDGE } from "../art";

/** Two palms pressed together, fingers up. Round hands alone read as fists at this size. */
const PALMS = { palms: { art: `${shape("M0 10C-7 10-8 4-7-1-6-8-3-14-.6-17c.8-1 1.200 0 1.200 1V10z", "url(#chlat-hand)")}${shape("M0 10C7 10 8 4 7-1 6-8 3-14 .6-17c-.8-1-1.200 0-1.200 1V10z", "url(#chlat-hand)")}${stroke("M0-14V9", "#a3b3dc", 1.200)}`, at: [80, 94] as [number, number], layer: "top" as const, hidden: true } };
/** Chlat greets the Khmer way: sampeah and a bow, never a wave. */
function greet(a: Act, t: number, hold: number) {
  sampeah(a, t, hold);
  const end = t + 1.3 + hold;
  // Tuck the round hands behind the palms so only the wrists show.
  a.hands(t + 0.4, [78.500, 100], [81.500, 100], 0.14);
  a.put(t, "palms", { sx: 0.7, sy: 0.7 }).prop(t + 0.26, "palms", { o: 1, sx: 1, sy: 1 }, 0.16, "power2.out")
    .prop(t + 0.45, "palms", { y: 97 }, 0.45).prop(t + 0.9 + hold, "palms", { y: 94 }, 0.4).prop(end, "palms", { o: 0 }, 0.12);
  return end;
}
const mini = (art: string, scale: number) => `<g transform="scale(${scale})">${art}</g>`;

export default defineScenes({
  arrive: {
    accent: INK.red, wear: ["krama"], props: PALMS, rest: { l: [49, 113], r: [111, 113] },
    act(a) {
      a.tl.set(a.pose.all, { x: 190 }, 0).to(a.pose.all, { x: -6, duration: 0.85, ease: "power1.out" }, 0);
      // Each stride: one foot lifts while the other pushes, and the arms swing against them.
      for (let i = 0; i < 6; i++) {
        const t = i * 0.14;
        const up = i % 2 === 0;
        a.feet(t, up ? [58, 124] : [82, 133], up ? [100, 133] : [78, 124], 0.14, "sine.inOut")
          .hands(t, up ? [66, 100] : [46, 108], up ? [114, 108] : [94, 100], 0.14, "sine.inOut");
        a.tl.to(a.pose.all, { y: up ? -7 : 0, duration: 0.14, ease: "sine.inOut" }, t);
      }
      a.tl.set(a.pose.body, { r: -9 }, 0);
      a.mood(0, "wow").look(0, -5, 0).feet(0.84, [68, 133], [92, 133], 0.12).body(0.84, { r: 9 }, 0.14, "power2.out").body(1, { r: 0 }, 0.6, "elastic.out(1,.4)").hands(0.84, [44, 100], [112, 100], 0.16).hand(1.05, "l", [49, 113], 0.3);
      a.tl.to(a.pose.all, { x: 0, sy: 1, duration: 0.25 }, 0.98);
      // "Chumreap suor", spoken as the palms meet.
      const end = greet(a, 1.15, 0.8);
      a.talk(1.6, 4).home(end + 0.05, 0.5);
    },
  },
  welcome: {
    accent: INK.red, wear: ["krama"], props: PALMS, rest: { l: [49, 113], r: [111, 113] },
    act(a) { const end = greet(a, 0, 0.7); a.talk(0.45, 4).sparks(0.7, 80, 78).home(end + 0.05); },
  },
  toolbox: {
    accent: INK.red, wear: ["krama", "capBlue"],
    props: {
      ...Object.fromEntries([mini(pdf(), 0.62), mini(qr(40), 0.62), mini(photo(44, 34), 0.66), coin(11), tile("ក", INK.orange, 24), mini(`${solid(44, 30, 7, INK.violet)}${play(12)}`, 0.7)].map((art, i) => [`t${i}`, { art, at: [80, 118] as [number, number], hidden: true }])),
      chest: { art: `${openBox(66, 34, INK.red)}${at(0, 1, solid(15, 10, 3, INK.yellow))}`, at: [80, 124] },
      lid: { art: `${solid(74, 13, 5, "#d92f40")}${stroke("M-10-6v-6h20v6", "#8794b4", 4)}`, at: [80, 103] },
    },
    rest: { l: [49, 107], r: [111, 107], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, 0, 5).shake(0.05, ["lid"], "lr", 3, 4, 0.08).mood(0.45, "wow").carry(0.45, "lr", ["lid"], [0, -16], 0.18, "power3.out").carry(0.64, "l", ["lid"], [-36, 22], 0.32).prop(0.64, "lid", { r: -28 }, 0.32).hand(0.64, "r", [116, 92], 0.3).body(0.45, { sy: 1.04 }, 0.2).body(0.7, { sy: 1 });
      ([[14, 40], [146, 40], [2, 82], [158, 84], [30, 6], [130, 6]] as const).forEach(([x, y], i) => {
        const t = 0.6 + i * 0.2;
        a.put(t, `t${i}`, { o: 1, sx: 0.3, sy: 0.3, y: 112 }).prop(t, `t${i}`, { x: 80 + (x - 80) * 0.5, y: Math.min(y, 80) - 14, sx: 0.9, sy: 0.9, r: x < 80 ? -90 : 90 }, 0.26, "power2.out").prop(t + 0.26, `t${i}`, { x, y, sx: 1.1, sy: 1.1, r: x < 80 ? -8 : 8 }, 0.4, "back.out(1.5)").squish(t, "chest", 0.05).look(t + 0.05, x < 80 ? -5 : 5, y < 50 ? -4 : 1, 0.14);
      });
      a.mood(1.9, "happy").look(2, 0, 0).hand(1.95, "r", [130, 62], 0.3, "back.out(2)").hop(2.1, 7);
      for (let i = 0; i < 6; i++) a.prop(2.2 + i * 0.05, `t${i}`, { sx: 1.22, sy: 1.22 }, 0.14).prop(2.36 + i * 0.05, `t${i}`, { sx: 1.1, sy: 1.1 }, 0.2);
      a.home(3.2);
      for (let i = 0; i < 6; i++) a.prop(3.2, `t${i}`, { o: 0 }, 0.3);
    },
  },
  "money-rain": {
    accent: INK.gold, wear: ["krama"],
    props: {
      fa: { ground: true, art: friend("#fb8b24"), at: [8, 121], layer: "back", s: 1.15 }, fah: { ground: true, art: friend("#fb8b24", true), at: [8, 121], layer: "back", hidden: true, s: 1.15 },
      fb: { ground: true, art: friend("#8b5cf6"), at: [152, 121], layer: "back", s: 1.15 }, fbh: { ground: true, art: friend("#8b5cf6", true), at: [152, 121], layer: "back", hidden: true, s: 1.15 },
      ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`m${i}`, { art: i % 2 ? coin(8) : note(i ? "#19a067" : INK.green), at: [52 + i * 14, -30] as [number, number], hidden: true }])),
      sack: { art: `<path d="M-19-14C-30 2-26 22 0 22S30 2 19-14z" fill="#d9a05c"/><path d="M-19-14C-30 2-26 22 0 22S30 2 19-14z" fill="url(#chlat-shade)"/>${solid(44, 8, 4, "#b97f3f").replace('y="-4"', 'y="-18"')}${text("$", 19, "#fff", 10)}`, at: [80, 114] },
      ga: { art: note(), at: [66, 102], hidden: true }, gb: { art: note("#19a067"), at: [94, 102], hidden: true },
    },
    rest: { l: [55, 112], r: [105, 112], look: [0, -4] },
    act(a) {
      a.mood(0, "wow").look(0, 0, -5);
      [22, 116, 46, 128, 80].forEach((x, i) => {
        const t = 0.1 + i * 0.36;
        const dx = (x - 80) * 0.42;
        // The money falls beside the face; the sack runs under it in time.
        a.put(t, `m${i}`, { o: 1, x, y: -34, r: i * 40 }).prop(t, `m${i}`, { y: i === 4 ? 30 : 62, r: i * 40 + 160 }, 0.34, "power1.in").prop(t + 0.34, `m${i}`, { x: 80 + dx, y: 98, sx: 0.7, sy: 0.7, r: i * 40 + 250 }, 0.16, "none").prop(t + 0.48, `m${i}`, { o: 0 }, 0.04);
        a.tl.to(a.pose.all, { x: dx, duration: 0.3, ease: "power2.inOut" }, t + 0.12).to(a.pose.body, { r: dx * 0.25, duration: 0.3 }, t + 0.12);
        a.look(t + 0.1, dx / 6, -4).squish(t + 0.5, "sack", 0.1);
        a.tl.to(a.pose.p[`m${i}`]!, { x: `-=${dx}`, duration: 0.01 }, t + 0.5);
      });
      a.tl.to(a.pose.all, { x: 0, duration: 0.25 }, 2.02);
      a.body(2.02, { r: 0 }).mood(2.05, "happy").look(2.1, -4, 3).put(2.1, "ga", { o: 1, y: 104 }).carry(2.1, "l", ["ga"], [-8, -6], 0.14).hand(2.26, "l", [26, 112], 0.3).prop(2.26, "ga", { x: 18, y: 110 }, 0.3).swap(2.52, "fa", "fah").hand(2.62, "l", [55, 112], 0.3)
        .look(2.6, 4, 3).put(2.6, "gb", { o: 1, y: 104 }).carry(2.6, "r", ["gb"], [8, -6], 0.14).hand(2.76, "r", [134, 112], 0.3).prop(2.76, "gb", { x: 142, y: 110 }, 0.3).swap(3.02, "fb", "fbh").hand(3.12, "r", [105, 112], 0.3).look(3.2, 0, 0).hop(3.2).sparks(3.35, 80, 80).home(4.1);
    },
  },
  studio: {
    accent: INK.purple, wear: ["headphones", "scarfViolet"],
    props: {
      ...Object.fromEntries([tile("ខ", INK.orange, 25), tile("A", INK.blue, 25), mini(`${solid(44, 30, 7, INK.violet)}${play(12)}`, 0.8), heart(12), mini(`${box(48, 56, 5, "#fff", EDGE)}${stroke("M-15-16h30M-15-6h30M-15 4h16", INK.line, 4)}${at(0, 17, solid(32, 9, 3, INK.sky))}`, 0.55)].map((art, i) => [`i${i}`, { art, at: [80, 104] as [number, number], hidden: true, layer: "back" as const }])),
      desk: { ground: true, art: solid(118, 8, 4, INK.wood), at: [80, 138] },
      laptop: { ground: true, art: `${solid(62, 40, 6, "#3b55b0")}${at(0, 0, `<circle r="8" fill="url(#chlat-orb)"/>`)}${at(0, 22, solid(74, 6, 3, "#aebbe0"))}`, at: [80, 111] },
    },
    rest: { l: [49, 128], r: [111, 128], look: [0, 4] },
    act(a) {
      a.mood(0, "calm").hands(0, [34, 60], [126, 60], 0.3, "back.out(1.6)").head(0.1, { r: -6 }, 0.2).head(0.32, { r: 6 }, 0.2).head(0.55, { r: 0 }, 0.2).hands(0.6, [58, 126], [102, 126], 0.25).mood(0.65, "focus").look(0.7, 0, 5);
      for (let i = 0; i < 12; i++) a.tap(0.86 + i * 0.11, i % 2 ? "r" : "l", i % 3 * 2 - 2, 4, 0.045);
      ([[8, 58], [152, 58], [-4, 104], [162, 104], [140, 12]] as const).forEach(([x, y], i) => {
        const t = 0.95 + i * 0.26;
        a.put(t, `i${i}`, { o: 1, sx: 0.2, sy: 0.2 }).prop(t, `i${i}`, { x, y, sx: 1.1, sy: 1.1, r: x < 80 ? -9 : 9 }, 0.6, "back.out(1.4)").prop(t + 0.62, `i${i}`, { y: y - 6 }, 0.6, "sine.inOut").look(t + 0.1, x < 80 ? -4 : 4, i % 2 ? 1 : 4, 0.12);
      });
      a.hands(2.3, [42, 78], [118, 78], 0.3, "back.out(2)").joy(2.35, 80, 74).home(3.4);
      for (let i = 0; i < 5; i++) a.prop(3.4, `i${i}`, { o: 0 }, 0.3);
    },
  },
  coffee: {
    accent: INK.orange, wear: ["krama"],
    props: {
      seat: { ground: true, art: `${solid(58, 22, 6, INK.wood)}${stroke("M-22 0h44", "#a56b33", 2)}`, at: [80, 134], layer: "back" },
      table: { ground: true, art: `${solid(34, 6, 3, INK.wood)}${at(0, 14, solid(6, 24, 2, "#a56b33"))}`, at: [138, 116], layer: "back" },
      steam: { art: stroke("M-5 5q-4-5 0-9t0-9M5 5q-4-5 0-9t0-9", "#9fb2e4", 2.500), at: [138, 84], hidden: true },
      mug: { art: `${stroke("M8-4c9-2 9 10 0 8", INK.orange, 4)}${solid(18, 18, 5, INK.orange)}${at(0, 1, heart(4.500, "#fff"))}`, at: [138, 104] },
      zz: { art: `${text("z", 13, INK.sky)}${at(9, -11, text("z", 17, INK.sky))}`, at: [32, 26], hidden: true },
    },
    rest: { l: [49, 113], r: [111, 113], look: [2, 2] },
    act(a) {
      a.mood(0, "calm").look(0, 4, 4).body(0.1, { sy: 1.03 }, 0.2)
        // Down onto the crate: the feet slide forward as the weight drops.
        .body(0.32, { y: 11, sy: 0.98 }, 0.36, "power2.in").feet(0.34, [58, 133], [102, 133], 0.34).hand(0.32, "l", [44, 124], 0.36).squish(0.68, "seat", 0.08).body(0.7, { y: 9, sy: 1 }, 0.3, "back.out(2)").mood(0.7, "happy")
        .hand(0.85, "r", [128, 104], 0.3).put(1.05, "steam", { o: 0.9 }).look(0.9, 5, 2)
        .carry(1.2, "r", ["mug", "steam"], [-24, -26], 0.45).carry(1.65, "r", ["mug", "steam"], [-9, 2], 0.2).mood(1.6, "calm").look(1.65, 2, 5).prop(1.72, "mug", { r: -24 }, 0.25).head(1.72, { r: -7 }, 0.25).tl.to(a.pose.eye, { open: 0.1, duration: 0.15 }, 1.8);
      a.prop(2.25, "mug", { r: 0 }, 0.2).head(2.25, { r: 0 }, 0.2).carry(2.25, "r", ["mug", "steam"], [14, 26], 0.4).mood(2.35, "happy").pop(2.45, "zz")
        .hand(2.7, "l", [32, 66], 0.3, "back.out(1.6)").prop(2.7, "zz", { o: 0 }, 0.12).body(2.7, { r: 3 }).look(2.7, 0, 0);
      for (let i = 0; i < 4; i++) a.hand(3.02 + i * 0.3, "l", [22, 60], 0.15, "sine.inOut").hand(3.17 + i * 0.3, "l", [38, 58], 0.15, "sine.inOut");
      a.home(4.5, 0.6);
    },
  },
});
