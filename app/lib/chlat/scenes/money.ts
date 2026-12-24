import { defineScenes } from "../act";
import { INK, at, badge, box, coin, friend, note, sheet, solid, stroke, lines, shape, text } from "../art";

const pig = `<ellipse cy="17" rx="19" ry="3" fill="url(#chlat-ground)"/><path d="M-12 12v6M10 12v6" stroke="#e0609c" stroke-width="6" stroke-linecap="round"/><ellipse rx="20" ry="15.500" fill="${INK.pink}"/><ellipse rx="20" ry="15.500" fill="url(#chlat-shade)"/><path d="M-12-12l-3-8 9 4z" fill="#e0609c"/><ellipse cx="-17" cy="2" rx="6" ry="5" fill="#ffa8cf"/><circle cx="-18.500" cy="2" r="1.100" fill="#9d2f63"/><circle cx="-15" cy="2" r="1.100" fill="#9d2f63"/><circle cx="-10" cy="-4" r="1.900" fill="${INK.dark}"/><path d="M-3-14h9" stroke="#9d2f63" stroke-width="3" stroke-linecap="round"/>${stroke("M19-3c5-1 5-6 1-6", "#e0609c", 2.5)}`;
const receipt = `<path d="M-12-19h24v36l-4-3-4 3-4-3-4 3-4-3-4 3z" fill="#fff" stroke="var(--chlat-rim)" stroke-width="1.400"/>${lines(16, [-13, -8, -3])}${text("$", 11, INK.green, 10)}`;

export default defineScenes({
  jekluy: {
    accent: INK.gold, wear: ["krama"],
    props: {
      fa: { ground: true, art: friend("#fb8b24"), at: [21, 120], layer: "back" }, fah: { ground: true, art: friend("#fb8b24", true), at: [21, 120], layer: "back", hidden: true },
      fb: { ground: true, art: friend("#8b5cf6"), at: [139, 120], layer: "back" }, fbh: { ground: true, art: friend("#8b5cf6", true), at: [139, 120], layer: "back", hidden: true },
      n1: { art: note(), at: [77, 111], r: -9 }, n2: { art: note(), at: [80, 109] }, n3: { art: note("#19a067"), at: [83, 107], r: 9 },
    },
    rest: { l: [65, 116], r: [95, 114], look: [0, 3] },
    act(a) {
      a.look(0, 0, 4).mood(0, "focus").head(0, { r: 4, y: 2 }, 0.2);
      // Counting: the thumb lifts one note after another.
      [0.15, 0.42, 0.69].forEach((t, i) => a.hand(t, "r", [94, 101], 0.12).prop(t, i === 1 ? "n2" : "n3", { y: 99, r: 16 }, 0.12).hand(t + 0.13, "r", [95, 113], 0.12).prop(t + 0.13, i === 1 ? "n2" : "n3", { y: 108, r: i === 1 ? 0 : 9 }, 0.12));
      a.mood(1, "calm").look(1, -4, 2).head(1, { r: -7, y: 0 }).body(1, { r: -5 })
        .hand(1, "l", [59, 108], 0.16).prop(1, "n1", { x: 66, y: 106, r: -14 }, 0.16)
        .hand(1.18, "l", [38, 112], 0.3).prop(1.18, "n1", { x: 30, y: 111, r: -8 }, 0.3)
        .swap(1.48, "fa", "fah").prop(1.48, "fah", { y: 113 }, 0.13, "power2.out").prop(1.61, "fah", { y: 120 }, 0.2, "bounce.out").prop(1.48, "n1", { x: 23, y: 118, sx: 0.75, sy: 0.75 }, 0.2)
        .hand(1.6, "l", [65, 114], 0.3)
        .look(1.65, 4, 2).head(1.65, { r: 7 }).body(1.65, { r: 5 })
        .hand(1.65, "r", [102, 107], 0.16).prop(1.65, "n3", { x: 95, y: 105, r: 14 }, 0.16)
        .hand(1.83, "r", [122, 112], 0.3).prop(1.83, "n3", { x: 130, y: 111, r: 8 }, 0.3)
        .swap(2.13, "fb", "fbh").prop(2.13, "fbh", { y: 113 }, 0.13, "power2.out").prop(2.26, "fbh", { y: 120 }, 0.2, "bounce.out").prop(2.13, "n3", { x: 137, y: 118, sx: 0.75, sy: 0.75 }, 0.2)
        .hand(2.3, "r", [95, 114], 0.3).body(2.35, { r: 0 }).head(2.35, { r: 0 }).joy(2.45, 80, 90).home(3.5);
    },
  },
  "payback-calculator": {
    accent: INK.gold, wear: ["visorGreen", "bowGreen"],
    props: {
      post: { ground: true, art: `${solid(6, 34, 3, "#5670c9")}${at(0, 18, solid(34, 6, 3, "#3b55b0"))}`, at: [80, 121] },
      beam: { ground: true, art: `${solid(84, 5, 2.5, INK.yellow)}<circle r="5" fill="url(#chlat-gold)"/>`, at: [80, 104], r: -13 },
      pl: { ground: true, art: `${stroke("M0-9L-11 3M0-9L11 3", "#8794b4", 1.6)}<path d="M-14 3h28c-1 8-6 11-14 11S-13 11-14 3z" fill="${INK.teal}"/>`, at: [43, 121] },
      pr: { ground: true, art: `${stroke("M0-9L-11 3M0-9L11 3", "#8794b4", 1.6)}<path d="M-14 3h28c-1 8-6 11-14 11S-13 11-14 3z" fill="${INK.orange}"/>`, at: [117, 104] },
      c1: { ground: true, art: coin(7), at: [36, 119] }, c2: { ground: true, art: coin(7), at: [49, 119] }, c3: { ground: true, art: coin(7), at: [43, 111] },
      ok: { art: badge(10), at: [128, 62], hidden: true },
    },
    rest: { l: [49, 95], r: [111, 91], look: [-3, 3], head: -5 },
    act(a) {
      a.mood(0, "think").look(0, -4, 4).head(0, { r: -9 }).look(0.35, 4, 3).head(0.35, { r: 6 }).look(0.7, -4, 4).head(0.7, { r: -8 }, 0.2)
        .hand(0.7, "l", [44, 106], 0.22).mood(0.95, "focus")
        .carry(1, "l", ["c3"], [26, -28], 0.3, "power2.out").look(1, 1, 1).head(1, { r: 0 })
        .hand(1.05, "r", [92, 82], 0.25).hand(1.32, "l", [49, 96], 0.3)
        .carry(1.32, "r", ["c3"], [0, 0], 0.05).prop(1.35, "c3", { x: 100, y: 78 }, 0.2).hand(1.35, "r", [106, 80], 0.2).look(1.35, 4, 3)
        .prop(1.58, "c3", { x: 117, y: 103 }, 0.22, "power2.in").hand(1.6, "r", [112, 94], 0.3)
        // The pans settle level only after the coin has weight on them.
        .prop(1.78, "beam", { r: 0 }, 0.9, "elastic.out(1,.4)")
        .prop(1.78, "pl", { y: 113 }, 0.9, "elastic.out(1,.4)").prop(1.78, "c1", { y: 111 }, 0.9, "elastic.out(1,.4)").prop(1.78, "c2", { y: 111 }, 0.9, "elastic.out(1,.4)")
        .prop(1.78, "pr", { y: 113 }, 0.9, "elastic.out(1,.4)").prop(1.8, "c3", { y: 111 }, 0.9, "elastic.out(1,.4)")
        .mood(1.85, "wow").pop(2.35, "ok").joy(2.4, 80, 80).home(3.5);
    },
  },
  "expense-tracker": {
    accent: INK.emerald, wear: ["glasses", "tieGreen"],
    props: {
      pig: { ground: true, art: pig, at: [124, 121] }, receipt: { art: receipt, at: [42, 100], r: -8 },
      coin: { art: coin(8), at: [104, 84], layer: "front" },
    },
    rest: { l: [51, 110], r: [99, 91], look: [-3, 2] },
    act(a) {
      a.mood(0, "focus").look(0, -4, 3).head(0, { r: -9 }).carry(0.1, "l", ["receipt"], [2, -8]).look(0.45, -4, 5).look(0.7, -3, 1)
        .mood(0.95, "calm").look(0.95, 4, 0).head(0.95, { r: 6 })
        .carry(0.95, "l", ["receipt"], [-2, 8]).carry(1, "r", ["coin"], [4, -8], 0.18, "power2.out").carry(1.2, "r", ["coin"], [16, 8], 0.26).look(1.2, 5, 3)
        .prop(1.48, "coin", { y: 111, r: 90 }, 0.2, "power2.in").prop(1.6, "coin", { o: 0 }, 0.08)
        .squish(1.66, "pig", 0.22).prop(1.75, "pig", { y: 114 }, 0.14, "power2.out").prop(1.89, "pig", { y: 121 }, 0.3, "bounce.out")
        .mood(1.7, "wow").hand(1.7, "r", [106, 100], 0.3).joy(2, 118, 96).home(3.1);
    },
  },
  "invoice-to-pdf": {
    accent: INK.coral, wear: ["visorGreen", "tieRed"],
    props: {
      desk: { ground: true, art: solid(96, 9, 4, "#c98b4e"), at: [80, 136] },
      bill: { ground: true, art: `<g transform="scale(1 .62)">${sheet(46, 50, `${lines(32, [-15, -7, 1])}${text("$", 15, INK.green, 21)}`)}</g>`, at: [77, 116] },
      paid: { ground: true, art: `<g transform="rotate(-10)">${box(30, 13, 3, "none", `stroke="${INK.coral}" stroke-width="2.600"`)}${text("PDF", 9.500, INK.coral)}</g>`, at: [77, 114], hidden: true },
      stamp: { art: `${solid(9, 14, 4, INK.wood)}<circle cy="-9" r="6.500" fill="#e2a766"/>${at(0, 9, solid(26, 8, 3, INK.coral))}`, at: [110, 96] },
    },
    rest: { l: [52, 120], r: [110, 86], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, 0, 5).head(0, { r: 4 }).carry(0.1, "r", ["stamp"], [-30, -22], 0.36, "power2.out").body(0.1, { sy: 1.05 }).look(0.2, 1, 0)
        .carry(0.6, "r", ["stamp"], [-3, 26], 0.13, "power4.in").body(0.6, { sy: 0.94, sx: 1.04 }, 0.13, "power3.in").mood(0.6, "effort", 0.08).put(0.73, "paid", { o: 1 })
        .squish(0.73, "bill", 0.12).squish(0.73, "desk", 0.05).carry(1.05, "r", ["stamp"], [30, -14], 0.35).body(1.05, { sy: 1, sx: 1 }, 0.4, "elastic.out(1,.5)")
        .mood(1.15, "wow").hand(1.35, "l", [56, 122], 0.15).joy(1.5, 77, 104).home(2.7);
    },
  },
});
