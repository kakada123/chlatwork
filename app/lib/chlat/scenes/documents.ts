import { defineScenes, type Scene } from "../act";
import { INK, at, box, cross, doc, lines, openBox, pdf, photo, scissors, sheet, shape, solid, stroke, text, EDGE, coin } from "../art";

const page = (label: string, color: string = INK.blue) => sheet(28, 36, `${lines(18, [-10, -4])}${text(label, 13, color, 14)}`);

const scenes: Record<string, Scene> = {
  "image-compress": {
    accent: INK.purple, wear: ["headbandOrange"],
    props: {
      photo: { art: photo(84, 46), at: [80, 110] },
      push: { art: `${stroke("M-8-6l6 6-6 6", INK.orange, 3.500)}`, at: [16, 82], hidden: true }, push2: { art: `${stroke("M8-6L2 0l6 6", INK.orange, 3.500)}`, at: [144, 82], hidden: true },
      small: { art: photo(38, 30), at: [80, 110], hidden: true },
    },
    rest: { l: [38, 112], r: [122, 112], look: [0, 4] },
    act(a) {
      a.mood(0, "wow").look(0, -4, 4, 0.2).look(0.22, 4, 4, 0.2)
        // A breath outward first, so the squeeze has somewhere to come from.
        .hands(0.42, [30, 111], [130, 111], 0.2, "power2.out").body(0.42, { sy: 1.05 }, 0.2).look(0.42, 0, 4).mood(0.6, "effort")
        .hands(0.66, [46, 113], [114, 113], 0.3, "power3.out").prop(0.66, "photo", { sx: 0.8, sy: 1.1 }, 0.3, "power3.out").body(0.66, { sy: 0.95, sx: 1.05 }, 0.3)
        .put(0.66, "push", { o: 1 }).put(0.66, "push2", { o: 1 }).prop(0.66, "push", { x: 28 }, 0.3).prop(0.66, "push2", { x: 132 }, 0.3)
        .shake(0.98, ["photo"], "lr", 2.4, 5, 0.06)
        .hands(1.4, [61, 114], [99, 114], 0.22, "power4.in").prop(1.4, "photo", { sx: 0.42, sy: 1.25 }, 0.22, "power4.in").prop(1.4, "push", { o: 0, x: 42 }, 0.2).prop(1.4, "push2", { o: 0, x: 118 }, 0.2).head(1.4, { y: 4 }, 0.2)
        .swap(1.62, "photo", "small", 0.05).pop(1.62, "small").hands(1.66, [59, 114], [101, 114], 0.25, "back.out(3)").body(1.64, { sx: 1, sy: 1 }, 0.5, "elastic.out(1,.45)").head(1.64, { y: 0 })
        .mood(1.7, "wow").carry(1.95, "lr", ["small"], [0, -10], 0.25, "back.out(2)").joy(2.05, 80, 84).home(3.25);
    },
  },
  "image-to-pdf": {
    accent: INK.coral, wear: ["beretRed"],
    props: {
      cover: { art: `${solid(46, 50, 5, INK.coral)}${at(0, 9, text("PDF", 14, "#fff"))}`, at: [122, 116], layer: "front" },
      a: { art: photo(34, 28, 0), at: [30, 124], r: -10, layer: "back" }, b: { art: photo(34, 28, 1), at: [50, 102], r: 8, layer: "back" }, c: { art: photo(34, 28, 2), at: [24, 96], r: -4, layer: "back" },
    },
    rest: { l: [56, 114], r: [101, 108], look: [-3, 3] },
    act(a) {
      a.mood(0, "calm").look(0, -4, 2).head(0, { r: -6 })
        .hand(0, "l", [38, 100], 0.2).prop(0.2, "c", { x: 62, y: 108, r: 0 }, 0.25).hand(0.2, "l", [48, 110], 0.25)
        .hand(0.5, "l", [50, 108], 0.05).prop(0.48, "b", { x: 62, y: 105, r: 0 }, 0.2)
        .hand(0.72, "l", [36, 118], 0.18).prop(0.9, "a", { x: 62, y: 102, r: 0 }, 0.25).hand(0.9, "l", [48, 104], 0.25)
        .hand(0.9, "r", [79, 106], 0.25).look(0.9, 0, 4).mood(1.1, "focus").tap(1.18, "l", 3, 0).tap(1.18, "r", -3, 0)
        .carry(1.42, "lr", ["a", "b", "c"], [26, -26], 0.3, "power2.out").look(1.42, 4, 0).head(1.42, { r: 6 }).body(1.42, { r: 4 })
        .carry(1.76, "lr", ["a", "b", "c"], [32, 6], 0.26);
      ["a", "b", "c"].forEach((id) => a.prop(2.04, id, { y: 116, sx: 0.8, sy: 0.8 }, 0.24, "power2.in").prop(2.24, id, { o: 0 }, 0.05));
      a.hands(2.05, [96, 104], [146, 106], 0.2).squish(2.28, "cover", 0.16).body(2.3, { r: 0 }).hands(2.4, [52, 106], [104, 104], 0.3).joy(2.4, 120, 84).home(3.5);
    },
  },
  "pdf-to-jpg": {
    accent: INK.coral, wear: ["beretViolet"],
    props: {
      pic: { art: photo(38, 30, 1), at: [44, 108], layer: "front", s: 0.8 },
      doc: { art: pdf(46, 54), at: [44, 112] },
    },
    rest: { l: [26, 122], r: [65, 118], look: [-3, 3] },
    act(a) {
      a.mood(0, "focus").look(0, -4, 1).head(0, { r: -6 }).hand(0.05, "r", [50, 86], 0.25).put(0.28, "pic", { y: 98 })
        .carry(0.34, "r", ["pic"], [2, -8], 0.16).carry(0.5, "r", ["pic"], [-1, 4], 0.1).mood(0.5, "effort").body(0.36, { r: 5 })
        .carry(0.66, "r", ["pic"], [6, -27], 0.24, "power3.in").squish(0.9, "doc", 0.14).mood(0.92, "wow").body(0.9, { r: 0 }, 0.4, "elastic.out(1,.5)")
        // Out of the page, the picture grows to its real size on the other side.
        .hand(0.95, "r", [122, 98], 0.4, "power2.inOut").prop(0.95, "pic", { x: 118, y: 86, sx: 1.15, sy: 1.15, r: 6 }, 0.4).look(1, 5, -1).head(1, { r: 7 })
        .joy(1.5, 118, 80).home(2.65);
    },
  },
  "merge-pdf": {
    accent: INK.coral, wear: ["bowRed"],
    props: {
      one: { art: pdf(36, 46), at: [36, 110], r: -8 }, two: { art: pdf(36, 46), at: [124, 110], r: 8 },
      thick: { art: `${at(5, 5, box(42, 50, 4, "#f4b4bb", EDGE))}${at(2.5, 2.5, box(42, 50, 4, "#fbd5d9", EDGE))}${pdf(42, 50)}`, at: [79, 109], hidden: true },
    },
    rest: { l: [48, 118], r: [112, 118] },
    act(a) {
      a.look(0, -5, 3, 0.15).look(0.2, 5, 3, 0.2).mood(0.2, "think").mood(0.45, "focus").look(0.45, 0, 4)
        .hands(0.42, [36, 118], [124, 118], 0.24, "power2.out").prop(0.42, "one", { x: 25, r: -12 }, 0.24, "power2.out").prop(0.42, "two", { x: 135, r: 12 }, 0.24, "power2.out").body(0.42, { sy: 1.04 })
        .hands(0.72, [60, 118], [100, 118], 0.2, "power4.in").prop(0.72, "one", { x: 73, r: 0 }, 0.2, "power4.in").prop(0.72, "two", { x: 87, r: 0 }, 0.2, "power4.in").body(0.72, { sy: 0.93, sx: 1.05 }, 0.2)
        .swap(0.92, "one", "thick", 0.04).put(0.94, "two", { o: 0 }).pop(0.92, "thick").sparks(0.92, 80, 108).mood(0.95, "wow").hands(0.94, [55, 116], [106, 116], 0.2, "back.out(3)").body(0.93, { sy: 1, sx: 1 }, 0.5, "elastic.out(1,.45)")
        .carry(1.4, "lr", ["thick"], [0, -7], 0.25).joy(1.55, 80, 84).home(2.7);
    },
  },
  "split-pdf": {
    accent: INK.coral, wear: ["apronTeal"],
    props: {
      whole: { art: pdf(56, 46), at: [66, 112] },
      left: { art: `<svg x="-28" y="-23" width="28" height="46" viewBox="-28 -23 28 46" overflow="hidden">${pdf(56, 46)}</svg>`, at: [66, 112], hidden: true }, right: { art: `<svg x="0" y="-23" width="28" height="46" viewBox="0 -23 28 46" overflow="hidden">${pdf(56, 46)}</svg>`, at: [66, 112], hidden: true },
      cut: { art: `<g transform="rotate(-90)">${scissors()}</g>`, at: [118, 120], layer: "front" },
    },
    rest: { l: [40, 118], r: [118, 130], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, 1, 5).head(0, { r: 5 }).carry(0, "r", ["cut"], [-52, 28], 0.35);
      [0, 1, 2].forEach((i) => a.prop(0.42 + i * 0.24, "cut", { sx: 0.72 }, 0.08).prop(0.5 + i * 0.24, "cut", { sx: 1.05 }, 0.08).carry(0.44 + i * 0.24, "r", ["cut"], [0, -19], 0.18));
      a.swap(1.18, "whole", "left", 0.03).put(1.18, "right", { o: 1 }).mood(1.18, "wow").carry(1.18, "r", ["cut"], [44, 14], 0.3).prop(1.4, "cut", { o: 0 }, 0.1)
        .prop(1.2, "left", { x: 58, r: -9 }, 0.4, "back.out(2)").prop(1.2, "right", { x: 86, r: 9, y: 112 }, 0.4, "back.out(2)").hand(1.2, "l", [33, 117], 0.4)
        .hand(1.5, "r", [112, 118], 0.25).carry(1.8, "l", ["left"], [-3, -7], 0.25).carry(1.8, "r", ["right"], [3, -7], 0.25).look(1.75, -4, 3).look(2, 4, 3).joy(2.05, 72, 86).home(3.15);
    },
  },
  "compress-pdf": {
    accent: INK.coral, wear: ["hardHatOrange"],
    props: {
      frame: { ground: true, art: `${at(-33, 0, solid(6, 66, 3, "#5670c9"))}${at(33, 0, solid(6, 66, 3, "#5670c9"))}${at(0, 35, solid(80, 7, 3, "#3b55b0"))}`, at: [80, 105] },
      doc: { art: pdf(42, 46), at: [80, 114] },
      plate: { art: `${solid(64, 9, 4, INK.orange)}${stroke("M-24-1h48", "#ffd9a8", 2)}`, at: [80, 84] },
    },
    rest: { l: [62, 78], r: [98, 78], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, 0, 5).carry(0, "lr", ["plate"], [0, -7], 0.25).body(0, { sy: 1.05 }, 0.25).mood(0.25, "effort")
        .carry(0.3, "lr", ["plate"], [0, 20], 0.35, "power2.in").prop(0.36, "doc", { sy: 0.74, sx: 1.12, y: 120 }, 0.29, "power2.in").body(0.3, { sy: 0.92, sx: 1.04 }, 0.35)
        .shake(0.68, ["plate"], "lr", 2, 4, 0.06).carry(1.02, "lr", ["plate"], [0, 13], 0.25, "power3.in").prop(1.02, "doc", { sy: 0.45, sx: 1.2, y: 126 }, 0.25, "power3.in").body(1.02, { sy: 0.86, sx: 1.07 }, 0.25)
        .prop(1.3, "doc", { sy: 0.55, sx: 0.55, y: 123 }, 0.4, "back.out(2)").carry(1.32, "lr", ["plate"], [0, -26], 0.4, "back.out(1.6)").body(1.3, { sy: 1, sx: 1 }, 0.5, "elastic.out(1,.5)")
        .mood(1.4, "wow").look(1.4, 0, 6).joy(1.8, 80, 110).home(2.95);
    },
  },
  "remove-pdf-pages": {
    accent: INK.coral, wear: ["apronBlue"],
    props: {
      bin: { ground: true, art: openBox(30, 34, "#7d92cf") + stroke("M-6-6v15M6-6v15", "#fff", 2), at: [134, 124] },
      stack: { art: `${at(4, 4, box(34, 44, 4, "#dfe7fa", EDGE))}${pdf(34, 44)}`, at: [44, 114] },
      page: { art: `${page("2", INK.coral)}`, at: [46, 112], s: 1.1 },
      ball: { art: `<path d="M-9-5L-3-10 5-9 10-3 8 6 1 10-7 8-10 1z" fill="#fff" ${EDGE}/>${stroke("M-5-3l4 3 5-4M-3 5l5-2", INK.line, 1.500)}`, at: [80, 104], hidden: true, layer: "top" },
    },
    rest: { l: [34, 124], r: [58, 118], look: [-3, 4] },
    act(a) {
      a.mood(0, "think").look(0, -4, 4).head(0, { r: -7 }).hand(0.1, "r", [58, 98], 0.2).carry(0.34, "r", ["page"], [32, -8], 0.32, "power2.out").prop(0.34, "page", { r: 10 }, 0.32)
        .look(0.4, 1, 4).head(0.4, { r: 0 }).mood(0.6, "focus").hand(0.55, "l", [66, 104], 0.22)
        .hands(0.85, [76, 104], [86, 104], 0.18, "power3.in").prop(0.85, "page", { x: 80, y: 104, sx: 0.4, sy: 0.35, r: 40 }, 0.18).swap(1, "page", "ball", 0.04).shake(1.04, ["ball"], "lr", 3, 3, 0.07)
        .look(1.35, 5, 1).head(1.35, { r: 6 }).carry(1.35, "r", ["ball"], [-6, -8], 0.16).hand(1.52, "r", [112, 82], 0.16, "power2.in").prop(1.52, "ball", { x: 118, y: 66, r: 160 }, 0.24, "power2.out").prop(1.76, "ball", { x: 134, y: 114, r: 320 }, 0.24, "power2.in").prop(1.96, "ball", { o: 0 }, 0.05)
        .look(1.6, 5, -2).look(1.8, 5, 4).squish(1.99, "bin", 0.18).hand(1.75, "l", [50, 116], 0.3).joy(2.1, 122, 96).home(3.2);
    },
  },
  "reorder-pdf-pages": {
    accent: INK.coral, wear: ["glasses", "bowViolet"],
    props: {
      a: { art: page("3", INK.violet), at: [44, 114] }, b: { art: page("2", INK.coral), at: [80, 114] }, c: { art: page("1", INK.green), at: [116, 114] },
    },
    rest: { l: [33, 124], r: [127, 124], look: [0, 4] },
    act(a) {
      a.mood(0, "think").look(0, -5, 4).look(0.25, 5, 4, 0.25).head(0, { r: -5 }, 0.2).head(0.25, { r: 5 }, 0.25).mood(0.55, "focus").head(0.55, { r: 0 })
        // The outer pages trade places: one passes over the middle page, the other under it.
        .prop(0.6, "a", { y: 88, r: 6, x: 58 }, 0.24, "power2.out").hand(0.6, "l", [48, 98], 0.24, "power2.out").prop(0.6, "c", { y: 128, x: 102, r: -5 }, 0.24, "power2.out").hand(0.6, "r", [113, 135], 0.24, "power2.out")
        .prop(0.84, "a", { x: 102, y: 88 }, 0.26, "none").hand(0.84, "l", [90, 98], 0.26, "none").prop(0.84, "c", { x: 58, y: 128 }, 0.26, "none").hand(0.84, "r", [70, 135], 0.26, "none").look(0.7, 3, 2, 0.4)
        .prop(1.1, "a", { x: 116, y: 114, r: 0 }, 0.26, "power2.in").hand(1.1, "l", [105, 124], 0.26, "power2.in").prop(1.1, "c", { x: 44, y: 114, r: 0 }, 0.26, "power2.in").hand(1.1, "r", [55, 124], 0.26, "power2.in")
        .squish(1.36, "a", 0.1).squish(1.36, "c", 0.1).hands(1.42, [33, 124], [127, 124], 0.3).prop(1.5, "c", { y: 106 }, 0.12).prop(1.62, "c", { y: 114 }, 0.12).prop(1.62, "b", { y: 106 }, 0.12).prop(1.74, "b", { y: 114 }, 0.12).prop(1.74, "a", { y: 106 }, 0.12).prop(1.86, "a", { y: 114 }, 0.12)
        .look(1.5, -5, 4, 0.1).look(1.74, 5, 4, 0.2).joy(1.95, 80, 88).home(3.05);
    },
  },
  "html-to-pdf": {
    accent: INK.coral, wear: ["headphones"],
    props: {
      out: { art: pdf(34, 40), at: [104, 116], hidden: true },
      printer: { ground: true, art: `${solid(58, 28, 7, "#4a68c9")}${box(42, 5, 2.500, "#111d52")}<circle cx="21" cy="8" r="2.500" fill="${INK.green}"/>`, at: [104, 118] },
      code: { art: `${solid(42, 32, 5, "#22306e")}<circle cx="-15" cy="-11" r="2" fill="${INK.red}"/><circle cx="-9" cy="-11" r="2" fill="${INK.yellow}"/>${text("&lt;/&gt;", 14, "#7ee0ff", 8)}`, at: [40, 100] },
    },
    rest: { l: [40, 119], r: [78, 112], look: [-3, 2] },
    act(a) {
      a.look(0, -4, 1).talk(0, 2).mood(0.25, "focus").hand(0.1, "r", [59, 108], 0.2).carry(0.34, "lr", ["code"], [38, -18], 0.34, "power2.out").look(0.4, 2, 2).body(0.34, { r: 4 })
        .prop(0.72, "code", { x: 104, y: 104, sx: 0.8, sy: 0.6 }, 0.28, "power2.in").hands(0.72, [88, 100], [122, 100], 0.2).prop(0.95, "code", { o: 0 }, 0.08).hands(1, [62, 110], [128, 100], 0.2)
        .squish(1.02, "printer", 0.08).squish(1.22, "printer", 0.12).squish(1.42, "printer", 0.08).look(1.05, 5, 4).mood(1.05, "wow").tap(1.05, "r", 0, 4)
        .put(1.3, "out", { o: 1, y: 114 }).prop(1.32, "out", { y: 88 }, 0.5, "steps(6)").hand(1.7, "r", [122, 84], 0.2).body(1.6, { r: 0 }).carry(1.95, "r", ["out"], [4, -14], 0.3, "back.out(2)").joy(2.15, 108, 74).home(3.25);
    },
  },
  "text-to-pdf": {
    accent: INK.coral, wear: ["beretNavy", "scarfBlue"],
    props: {
      paper: { art: sheet(36, 40, ""), at: [80, 102], layer: "front" },
      l1: { art: lines(24, [0]).replace("2.88", "12"), at: [80, 92], s: 1, hidden: true }, l2: { art: lines(24, [0]).replace("2.88", "12"), at: [80, 98], hidden: true }, seal: { art: `${solid(26, 12, 3, INK.red)}${text("PDF", 9, "#fff")}`, at: [80, 108], hidden: true },
      machine: { art: `<path d="M-30-12h60l6 24a5 5 0 0 1-5 5h-62a5 5 0 0 1-5-5z" fill="${INK.coral}"/><path d="M-30-12h60l6 24a5 5 0 0 1-5 5h-62a5 5 0 0 1-5-5z" fill="url(#chlat-shade)"/>${solid(68, 7, 3, "#0b776d").replace('y="-3.5"', 'y="-15"')}${[-20, -10, 0, 10, 20].map((x) => `<circle cx="${x}" cy="1" r="3.500" fill="#fff"/>`).join("")}${[-15, -5, 5, 15].map((x) => `<circle cx="${x}" cy="10" r="3.500" fill="#fff"/>`).join("")}`, at: [80, 126] },
    },
    rest: { l: [62, 124], r: [98, 124], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, 0, 5);
      for (let i = 0; i < 9; i++) a.tap(0.12 + i * 0.12, i % 2 ? "r" : "l", i % 3 * 2 - 2, 7, 0.05);
      a.put(0.4, "l1", { o: 1, sx: 0.1 }).prop(0.4, "l1", { sx: 1 }, 0.3, "steps(5)").prop(0.72, "paper", { y: 92 }, 0.12).prop(0.72, "l1", { y: 82 }, 0.12).put(0.84, "l2", { o: 1, sx: 0.1 }).prop(0.84, "l2", { sx: 1 }, 0.36, "steps(5)").head(0.4, { r: 4 }, 0.3).head(0.84, { r: -4 }, 0.3)
        .mood(1.3, "wow").hand(1.3, "r", [98, 90], 0.25).prop(1.5, "paper", { y: 84 }, 0.2).prop(1.5, "l1", { y: 74 }, 0.2).prop(1.5, "l2", { y: 81 }, 0.2).hand(1.5, "r", [98, 80], 0.2).put(1.72, "seal", { y: 92 }).pop(1.72, "seal").head(1.5, { r: 0 }).joy(1.95, 80, 74).home(3.05);
    },
  },
};
export default defineScenes(scenes);
