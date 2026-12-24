import { defineScenes, type Act } from "../act";
import { INK, at, box, heart, sheet, solid, stroke, shape, EDGE } from "../art";

/** The calendar's own Chlat, dressed for the chosen day. The page shows a picture, not a number: a printed date would be wrong on every other day. */
const page = (picture: string, color: string) => `${sheet(44, 42)}<path d="M-22-17a4 4 0 0 1 4-4h36a4 4 0 0 1 4 4v7h-44z" fill="${color}"/>${stroke("M-10-24v6M10-24v6", "#8794b4", 3)}${at(0, 5, picture)}`;
const sun = `<circle r="6" fill="url(#chlat-gold)"/>${stroke("M0-11v2M0 9v2M-11 0h2M9 0h2M-7.500-7.500l1.300 1.300M6.200 6.200l1.300 1.300M7.500-7.500L6.200-6.200M-6.200 6.200l-1.300 1.300", "#f0a51f", 2.200)}`;
const tree = `${shape("M0-13L9 0H5l6 9h-22l6-9h-4z", "#1f9d63")}<rect x="-2" y="9" width="4" height="4" fill="#8a5a34"/><circle cx="-2" cy="1" r="1.500" fill="#ef4452"/><circle cx="3" cy="6" r="1.500" fill="#ffc93c"/><path d="M0-16l1.200 2.400 2.600.4-1.900 1.800.5 2.600L0-10l-2.400 1.200.5-2.600-1.900-1.800 2.600-.4z" fill="#ffc93c"/>`;
const lotus = (petal = "#f58bbd", light = "#ffc4de") => `${shape("M0 7C-14 7-16-1-15-4c6 0 11 4 15 11zM0 7C14 7 16-1 15-4 9-4 4 0 0 7z", petal)}${shape("M0 7C-9 3-10-6-8-10-3-7 0-1 0 7zM0 7C9 3 10-6 8-10 3-7 0-1 0 7z", light)}${shape("M0 7c-5-5-5-14 0-19 5 5 5 14 0 19z", petal)}`;
const star = (r: number, color: string) => shape(`M0${-r}L${r * 0.25} ${-r * 0.25} ${r} 0 ${r * 0.25} ${r * 0.25} 0 ${r} ${-r * 0.25} ${r * 0.25} ${-r} 0 ${-r * 0.25} ${-r * 0.25}z`, color);
const burst = (color: string, size = 1) => `<g transform="scale(${size})">${[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => `<g transform="rotate(${angle})">${stroke("M0-5v-6", color, 2.600)}<circle cy="-14.500" r="1.600" fill="#ffc93c"/></g>`).join("")}</g>`;
const gift = `${solid(28, 22, 3, "#ef4452")}<rect x="-3" y="-11" width="6" height="22" fill="#fff3d6"/><rect x="-16" y="-14" width="32" height="7" rx="2" fill="#d92f40"/><rect x="-3" y="-14" width="6" height="7" fill="#fff3d6"/>${stroke("M0-15c-9-9-12 0 0 0 12 0 9-9 0 0", "#ffc93c", 2.600)}`;
const angkor = "M-12 6V2h2v-3l1.500-3L-7-1v3h2v-5l1.500-2L0-10l3.500 5L5-3v5h2v-3l1.500-3L10-1v3h2v4z";
const flag = `<path d="M-2 34V-22" stroke="#c98b4e" stroke-width="3.200" stroke-linecap="round"/><circle cx="-2" cy="-24" r="2.600" fill="url(#chlat-gold)"/><path d="M0-21h42v28H0z" fill="#2646a8"/><path d="M0-14h42v14H0z" fill="#e02d3c"/>${at(21, -6, `<g transform="scale(.72)">${shape(angkor, "#fff")}</g>`)}<path d="M0-21h42v28H0z" fill="none" ${EDGE}/>`;
const boat = `<path d="M-62-9c10 4 18 4 28 4h68c10 0 18 0 28-4 1 12-10 20-24 20h-76c-14 0-25-8-24-20z" fill="#c23b45"/><path d="M-59-3c12 4 106 4 118 0" stroke="url(#chlat-gold)" stroke-width="2.600" fill="none"/><path d="M-62-9c-5-5-4-11 1-13 0 5 2 8 6 10zM62-9c5-5 4-11-1-13 0 5-2 8-6 10z" fill="url(#chlat-gold)"/><circle cx="-46" cy="0" r="2.600" fill="#fff"/><circle cx="-46" cy="0" r="1.200" fill="#172554"/>`;
const paddle = `${stroke("M0-26V16", "#c98b4e", 3.600)}<path d="M-5 12h10l1 13c-3 5-9 5-12 0z" fill="#e0a35f"/>`;
const water = stroke("M-70 0q7-6 14 0t14 0 14 0 14 0 14 0 14 0 14 0 14 0 14 0 14 0", "#38bdf8", 4);
const lantern = `${stroke("M0-22v7", "#8a5a34", 2)}<ellipse rx="17" ry="14" fill="#ef4452"/><ellipse rx="9" ry="14" fill="none" stroke="#ffc93c" stroke-width="1.600"/><path d="M0-14v28" stroke="#ffc93c" stroke-width="1.600"/><rect x="-8" y="-17" width="16" height="4.500" rx="2" fill="url(#chlat-gold)"/><rect x="-8" y="12.500" width="16" height="4.500" rx="2" fill="url(#chlat-gold)"/>${stroke("M-3 18v7M0 18v9M3 18v7", "#ffc93c", 1.800)}`;
const offering = `<ellipse cy="8" rx="24" ry="5" fill="url(#chlat-gold)"/><path d="M-12 9h24l-4 8H-8z" fill="url(#chlat-gold)"/>${[-13, 0, 13].map((x) => `<circle cx="${x}" cy="1" r="7" fill="#fff" stroke="var(--chlat-rim)"/><circle cx="${x - 2}" cy="0" r="1" fill="#8a5a34"/><circle cx="${x + 2}" cy="2" r="1" fill="#8a5a34"/>`).join("")}${stroke("M-5-5v-17M0-6v-20M5-5v-17", "#b3563d", 1.800)}<g fill="#ff9a3c"><circle cx="-5" cy="-23" r="1.800"/><circle cy="-27" r="1.800"/><circle cx="5" cy="-23" r="1.800"/></g>`;
const HOLD = { l: [57, 118], r: [103, 118] } as { l: [number, number]; r: [number, number] };

/** Palms together at the chest, then a slow bow: the Khmer greeting. */
const sampeah = (a: Act, t: number, hold = 1) => a.hands(t, [75.500, 96], [84.500, 96], 0.4).look(t, 0, 4).mood(t + 0.2, "happy")
  .head(t + 0.45, { y: 4, r: 0 }, 0.45).body(t + 0.45, { sy: 0.965 }, 0.45).head(t + 0.9 + hold, { y: 0 }, 0.4).body(t + 0.9 + hold, { sy: 1 }, 0.4);
const drift = (art: string[], y = -8) => Object.fromEntries(art.map((one, i) => [`d${i}`, { art: one, at: [16 + i * (128 / (art.length - 1)), y] as [number, number], hidden: true }]));
const fall = (a: Act, t: number, count: number, to = 128) => {
  for (let i = 0; i < count; i++) {
    const start = t + ((i * 5) % count) * 0.13;
    a.put(start, `d${i}`, { o: 1 }).prop(start, `d${i}`, { y: to, r: i % 2 ? 160 : -160 }, 1.5, "none").prop(start + 1.25, `d${i}`, { o: 0 }, 0.25);
  }
};
const snow = `<circle r="2.600" fill="#fff" stroke="var(--chlat-rim)" stroke-width=".8"/>`;
const petal = (color: string) => shape("M0-4c4 2 4 6 0 8-4-2-4-6 0-8z", color);

export default defineScenes({
  "season-day": {
    accent: INK.red, wear: ["krama"], props: { page: { art: page(sun, INK.red), at: [80, 110] } }, rest: { ...HOLD, look: [0, 3] },
    act(a) { a.look(0, 0, 5).carry(0.1, "lr", ["page"], [0, -10], 0.35, "back.out(2)").look(0.3, 0, -1).mood(0.3, "happy").squish(0.45, "page", 0.12).head(0.5, { r: 7 }).head(1, { r: -5 }).hop(1.3).sparks(1.45, 80, 70).home(2.4); },
  },
  "season-holy": {
    accent: INK.gold, wear: ["sbai"],
    props: { lotus: { ground: true, art: `<g transform="scale(1.300)">${lotus()}</g>`, at: [132, 126] }, glow: { ground: true, art: `<circle r="24" fill="#ffd98a" opacity=".14"/>`, at: [132, 122], layer: "back", hidden: true } },
    rest: { l: [75.500, 97], r: [84.500, 97], look: [0, 3] },
    act(a) { sampeah(a, 0, 0.8); a.put(0.6, "glow", { o: 0, sx: 0.4, sy: 0.4 }).prop(0.6, "glow", { o: 1, sx: 1, sy: 1 }, 0.8, "sine.out").squish(0.9, "lotus", 0.14).prop(2.4, "glow", { o: 0 }, 0.4).home(2.6, 0.6); },
  },
  "season-khmer-new-year": {
    accent: "#a13fc4", wear: ["sbai", "sampot", "jasmine"],
    props: { star: { ground: true, art: star(17, "#ffc93c") + star(9, "#fff3c4"), at: [134, 36], layer: "back" }, ...drift([petal("#f58bbd"), petal("#fff3c4"), petal("#ffc93c"), petal("#f58bbd"), petal("#ffc93c"), petal("#fff3c4")]) },
    rest: { l: [75.500, 97], r: [84.500, 97] },
    act(a) {
      sampeah(a, 0, 0.3); fall(a, 1.1, 6); a.squish(0.4, "star", 0.3);
      // Two steps of the ramvong, the circle dance of the New Year.
      a.hands(1.7, [40, 74], [122, 94], 0.4).body(1.7, { r: -4 }, 0.4).feet(1.7, [64, 128], [92, 133], 0.3).hands(2.3, [38, 94], [120, 72], 0.45).body(2.3, { r: 4 }, 0.45).feet(2.3, [68, 133], [98, 128], 0.3).sparks(2.4, 80, 70).home(3.1, 0.5);
    },
  },
  "season-christmas": {
    accent: INK.red, wear: ["santa", "krama"],
    props: { page: { art: page(tree, INK.red), at: [80, 110] }, gift: { ground: true, art: gift, at: [138, 127] }, ...drift([snow, snow, snow, snow, snow, snow, snow]) }, rest: { ...HOLD, look: [0, 3] },
    act(a) { fall(a, 0, 7); a.mood(0, "wow").look(0, 0, -5).look(0.7, 5, 3).mood(0.8, "happy").squish(0.85, "gift", 0.3).carry(1, "lr", ["page"], [0, -9], 0.35, "back.out(2)").look(1.2, 0, 0).hop(1.4, 10).sparks(1.55, 138, 112).home(2.6); },
  },
  "season-new-year": {
    accent: INK.violet, wear: ["party", "bowViolet"],
    props: { a: { ground: true, art: burst("#ef4452"), at: [22, 42], layer: "back", hidden: true }, b: { ground: true, art: burst("#2f7bff", 1.150), at: [138, 34], layer: "back", hidden: true }, page: { art: page(star(11, "#ffc93c"), INK.violet), at: [80, 110] } }, rest: { ...HOLD, look: [0, 3] },
    act(a) { a.look(0, -5, -4).pop(0.1, "a").mood(0.2, "wow").look(0.7, 5, -4).pop(0.7, "b").mood(1.1, "happy").look(1.2, 0, 0).carry(1.2, "lr", ["page"], [0, -10], 0.3, "back.out(2)").hop(1.4, 11).sparks(1.5, 80, 66).prop(2, "a", { o: 0, sx: 1.4, sy: 1.4 }, 0.4).prop(2.2, "b", { o: 0, sx: 1.4, sy: 1.4 }, 0.4).home(2.6); },
  },
  "season-water-festival": {
    accent: INK.blue, wear: ["headbandTeal", "krama"],
    props: { boat: { art: boat, at: [80, 130] }, paddle: { art: paddle, at: [112, 112], r: -14, layer: "top" }, water: { ground: true, art: water, at: [80, 146], layer: "top" } },
    rest: { l: [104, 100], r: [114, 114], look: [3, 0] },
    act(a) {
      a.mood(0, "effort").look(0, 5, 0);
      for (let i = 0; i < 4; i++) a.carry(i * 0.5, "lr", ["paddle"], [-12, 5], 0.24).body(i * 0.5, { r: -6 }, 0.24).prop(i * 0.5, "water", { x: 74 }, 0.24).carry(0.24 + i * 0.5, "lr", ["paddle"], [12, -5], 0.26).body(0.24 + i * 0.5, { r: 5 }, 0.26).prop(0.24 + i * 0.5, "water", { x: 80 }, 0.26);
      a.mood(2.05, "happy").body(2.05, { r: 0 }).sparks(2.1, 80, 60).home(2.7);
    },
  },
  "season-pchum-ben": {
    accent: INK.gold, wear: ["sbai"], props: { tray: { art: offering, at: [80, 108] } }, rest: { l: [57, 116], r: [103, 116], look: [0, 4] },
    act(a) { a.look(0, 0, 4).carry(0.1, "lr", ["tray"], [0, -8], 0.7, "sine.inOut").mood(0.3, "happy").head(0.8, { y: 4 }, 0.6).body(0.8, { sy: 0.97 }, 0.6).head(1.9, { y: 0 }, 0.5).body(1.9, { sy: 1 }, 0.5).carry(2.1, "lr", ["tray"], [0, 8], 0.5, "sine.inOut").home(2.7); },
  },
  "season-love": {
    accent: INK.pink, wear: ["bowRed", "flower"],
    props: { a: { art: heart(8, INK.pink), at: [44, 80], hidden: true }, b: { art: heart(9, INK.red), at: [116, 80], hidden: true }, page: { art: page(heart(9), INK.pink), at: [80, 110] } }, rest: { ...HOLD, look: [0, 3] },
    act(a) { a.mood(0, "happy").carry(0.1, "lr", ["page"], [0, -9], 0.35, "back.out(2)").pop(0.5, "a").prop(0.6, "a", { x: 26, y: 34, r: -14 }, 1.3, "sine.out").pop(0.75, "b").prop(0.85, "b", { x: 134, y: 28, r: 14 }, 1.3, "sine.out").head(0.6, { r: 8 }).head(1.3, { r: -6 }).prop(2, "a", { o: 0 }, 0.3).prop(2.2, "b", { o: 0 }, 0.3).home(2.6); },
  },
  // Days of mourning: no hat, no jump, no sparkles.
  "season-remembrance": {
    accent: "#8794b4", wear: ["scarfBlue"], props: { flower: { art: `${stroke("M0 6v18", "#4c9a6a", 3)}${at(0, 0, lotus("#93a5cf", "#dbe4f8"))}`, at: [80, 100] } }, rest: { l: [76, 118], r: [84, 118], look: [0, 5] },
    act(a) { a.look(0, 0, 5).mood(0, "calm").head(0.1, { y: 5 }, 0.8, "sine.inOut").body(0.1, { sy: 0.97 }, 0.8, "sine.inOut").head(2, { y: 0 }, 0.7, "sine.inOut").body(2, { sy: 1 }, 0.7, "sine.inOut").home(2.7); },
  },
  "season-national": {
    accent: INK.blue, wear: ["krama"], props: { flag: { art: flag, at: [112, 84], r: 6 } }, rest: { l: [49, 113], r: [111, 100] },
    act(a) {
      a.mood(0, "happy").carry(0, "r", ["flag"], [0, -12], 0.3, "back.out(2)");
      for (let i = 0; i < 3; i++) a.prop(0.35 + i * 0.5, "flag", { r: 18 }, 0.25, "sine.inOut").prop(0.6 + i * 0.5, "flag", { r: -4 }, 0.25, "sine.inOut").body(0.35 + i * 0.5, { r: 3 }, 0.25).body(0.6 + i * 0.5, { r: -2 }, 0.25);
      a.hop(1.4, 8).home(2.3);
    },
  },
  "season-lantern": {
    accent: INK.red, wear: ["bowRed"], props: { glow: { art: `<circle r="30" fill="#ffc36b" opacity=".14"/>`, at: [124, 104], layer: "back" }, lantern: { art: lantern, at: [124, 104] }, moon: { ground: true, art: `<circle r="13" fill="url(#chlat-gold)"/>`, at: [24, 34], layer: "back" } }, rest: { l: [49, 113], r: [122, 84], look: [4, 2] },
    act(a) { a.look(0, 5, 3).mood(0.1, "wow").carry(0.1, "r", ["lantern", "glow"], [0, -8], 0.4).prop(0.5, "lantern", { r: 12 }, 0.3, "sine.inOut").prop(0.8, "lantern", { r: -10 }, 0.4, "sine.inOut").prop(1.2, "lantern", { r: 0 }, 0.35).look(1.2, -5, -4).mood(1.2, "happy").squish(1.3, "moon", 0.25).sparks(1.4, 80, 70).home(2.4); },
  },
});
