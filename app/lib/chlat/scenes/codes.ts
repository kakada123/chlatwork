import { defineScenes } from "../act";
import { INK, at, badge, barcode, bars, box, phone, qr, shape, solid, stroke, sheet, EDGE } from "../art";

const beam = (w: number, color: string) => `${box(w, 3, 1.5, color)}${box(w, 11, 3, color, 'opacity=".22"')}`;
const block = (dark: boolean) => box(13, 13, 2.5, dark ? INK.dark : "#fff", EDGE) + box(13, 13, 2.5, "url(#chlat-shade)");

export default defineScenes({
  "scan-qr": {
    accent: INK.electric, wear: ["capBlue"],
    props: {
      stand: { ground: true, art: `${at(0, 27, solid(28, 6, 3, "#5670c9"))}${at(0, 22, solid(5, 12, 2, "#3b55b0"))}${qr(42)}`, at: [31, 109] },
      ray: { art: shape("M0 0L-52-17V21z", INK.sky), at: [96, 107], hidden: true, layer: "back" },
      line: { ground: true, art: beam(42, "#19c7ff"), at: [31, 90], hidden: true },
      phone: { art: phone(`${stroke("M-6-9v-3h3M6-9v-3H3M-6 9v3h3M6 9v3H3", INK.blue, 2)}`), at: [122, 116], s: 0.86, r: 12 },
      ok: { art: badge(9), at: [104, 92], hidden: true, layer: "top" },
    },
    rest: { l: [55, 114], r: [117, 122], look: [-3, 3] },
    act(a) {
      a.mood(0, "wow").look(0, -5, 3).head(0, { r: -6 }).mood(0.35, "focus")
        .hand(0.2, "r", [107, 114], 0.42).prop(0.2, "phone", { x: 104, y: 105, r: -7, sx: 0.95, sy: 0.95 }, 0.42).body(0.2, { r: 3 })
        .prop(0.7, "ray", { o: 0.2 }, 0.12).put(0.7, "line", { o: 1 }).prop(0.7, "line", { y: 128 }, 0.46, "sine.inOut").prop(1.16, "line", { y: 91 }, 0.46, "sine.inOut")
        .look(0.7, -5, 5, 0.46).look(1.16, -5, 1, 0.46)
        .prop(1.62, "line", { o: 0 }, 0.1).prop(1.62, "ray", { o: 0 }, 0.1).pop(1.66, "ok").mood(1.66, "wow").squish(1.66, "stand", 0.1).body(1.66, { r: 0 })
        .joy(1.95, 104, 88).home(3.1);
    },
  },
  qr: {
    accent: INK.electric, wear: ["hardHatYellow"],
    props: {
      base: { art: box(48, 48, 6, "#fff", `${EDGE} stroke-dasharray="4 4"`), at: [80, 108] },
      b1: { art: block(true), at: [22, 134] }, b2: { art: block(false), at: [36, 134] }, b3: { art: block(true), at: [29, 121] }, b4: { art: block(true), at: [138, 134] }, b5: { art: block(true), at: [131, 121] }, b6: { art: block(false), at: [124, 134] },
      code: { art: qr(48), at: [80, 108], hidden: true },
    },
    rest: { l: [51, 108], r: [109, 108], look: [-3, 4] },
    act(a) {
      const go = (t: number, side: "l" | "r", id: string, from: [number, number], to: [number, number]) => a
        .hand(t, side, from, 0.17).look(t, side === "l" ? -4 : 4, 5).head(t, { r: side === "l" ? -5 : 5 }, 0.2)
        .hand(t + 0.18, side, [to[0], to[1] - 4], 0.21, "power2.out").prop(t + 0.18, id, { x: to[0], y: to[1] }, 0.21, "power2.out").squish(t + 0.39, "base", 0.05);
      a.mood(0, "focus");
      go(0, "l", "b3", [29, 117], [66, 94]); go(0.22, "r", "b5", [131, 117], [94, 94]); go(0.5, "l", "b1", [22, 129], [66, 122]);
      go(0.72, "r", "b4", [138, 129], [94, 122]); go(1, "l", "b2", [36, 129], [80, 108]); go(1.15, "r", "b6", [124, 129], [94, 108]);
      a.pop(1.62, "code").prop(1.66, "base", { o: 0 }, 0.05);
      for (const id of ["b1", "b2", "b3", "b4", "b5", "b6"]) a.prop(1.62, id, { o: 0 }, 0.08);
      a.hands(1.62, [55, 113], [105, 113], 0.2).mood(1.65, "wow").look(1.65, 0, 4)
        .carry(1.95, "lr", ["code"], [0, -9], 0.3, "back.out(2)").joy(2.05, 80, 84).home(3.2);
    },
  },
  barcode: {
    accent: INK.navy, wear: ["hardHatBlue"],
    props: {
      plate: { art: box(62, 42, 5, "#fff", EDGE), at: [80, 112] },
      ...Object.fromEntries([5, 8, 4, 10, 6].map((w, i) => [`b${i}`, { art: box(w, 30, 1, INK.dark), at: [57 + i * 11.500, 111] as [number, number] }])),
    },
    rest: { l: [48, 116], r: [112, 116], look: [0, 4] },
    act(a) {
      a.mood(0, "focus");
      [18, 40, 8, 46, 26].forEach((up, i) => a.prop(0.05, `b${i}`, { y: 111 - 20 - up, sy: 0.35 + i % 3 * 0.25, o: 0 }, 0.2));
      [0, 1, 2, 3, 4].forEach((i) => {
        const t = 0.4 + i * 0.27;
        const side = i % 2 ? "r" : "l";
        const x = 57 + i * 11.5;
        a.put(t - 0.05, `b${i}`, { y: 84, sy: 1 }).hand(t - 0.12, side, [x, 82], 0.14, "power2.out").prop(t, `b${i}`, { o: 1 }, 0.06)
          .prop(t + 0.04, `b${i}`, { y: 111 }, 0.14, "power3.in").hand(t + 0.04, side, [x, 99], 0.14, "power3.in").look(t, i * 2 - 4, 4, 0.12)
          .squish(t + 0.18, `b${i}`, 0.12).hand(t + 0.24, side, side === "l" ? [48, 116] : [112, 116], 0.2);
      });
      a.mood(1.85, "wow").joy(2, 80, 92).home(3.1);
    },
  },
  "scan-barcode": {
    accent: INK.red, wear: ["vestOrange", "capOrange"],
    props: {
      parcel: { ground: true, art: `${solid(48, 40, 5, "#d79b5b")}${box(9, 40, 0, "#f0c78f")}${at(3, 5, barcode(32, 21))}`, at: [34, 121] },
      light: { art: shape("M0 0L-52-12V14z", INK.red), at: [97, 104], hidden: true, layer: "back" },
      dot: { ground: true, art: beam(4, INK.red), at: [37, 126], hidden: true, layer: "top" },
      gun: { art: `<path d="M-15-8h21a7 7 0 0 1 7 7v2H6L10 17H1L-3 3h-12z" fill="#33479f"/><path d="M-15-8h21a7 7 0 0 1 7 7v2H6L10 17H1L-3 3h-12z" fill="url(#chlat-shade)"/><rect x="-18" y="-8" width="5" height="11" rx="2" fill="${INK.red}"/>`, at: [116, 104], r: 10 },
      beep: { art: `${solid(34, 15, 7, INK.green)}${stroke("M-7 0l4 4 8-8", "#fff", 3)}`, at: [116, 74], hidden: true },
    },
    rest: { l: [55, 108], r: [120, 113], look: [-3, 3] },
    act(a) {
      a.mood(0, "focus").look(0, -5, 4).head(0, { r: -7 }).body(0, { r: 4 }).carry(0.05, "r", ["gun"], [7, -5], 0.18).prop(0.05, "gun", { r: 20 }, 0.18)
        .carry(0.28, "r", ["gun"], [-14, 4], 0.22, "back.out(2)").prop(0.28, "gun", { r: -8 }, 0.22)
        .prop(0.55, "light", { o: 0.3 }, 0.06).put(0.55, "dot", { o: 1, sx: 0.8 }).prop(0.55, "dot", { sx: 7 }, 0.18).prop(0.78, "dot", { y: 121 }, 0.14).prop(0.92, "dot", { y: 131 }, 0.2)
        .prop(1.16, "light", { o: 0 }, 0.07).prop(1.16, "dot", { o: 0 }, 0.07).carry(1.16, "r", ["gun"], [5, -3], 0.08).squish(1.18, "parcel", 0.12)
        .pop(1.2, "beep").mood(1.2, "wow").look(1.25, 4, -2).head(1.25, { r: 4 }).body(1.3, { r: 0 }).prop(1.2, "beep", { y: 66 }, 0.5)
        .hand(1.6, "l", [50, 98], 0.15).tap(1.75, "l", -2, 5).joy(1.85, 112, 78).home(2.9);
    },
  },
  "wifi-qr": {
    accent: INK.sky, wear: ["headbandTeal", "vestGreen"],
    props: {
      w1: { ground: true, art: stroke("M-7 0Q0-6 7 0", INK.sky, 4), at: [36, 88], hidden: true }, w2: { ground: true, art: stroke("M-13 0Q0-11 13 0", INK.sky, 4), at: [36, 80], hidden: true }, w3: { ground: true, art: stroke("M-19 0Q0-16 19 0", INK.sky, 4), at: [36, 72], hidden: true },
      router: { ground: true, art: `${stroke("M-14-4V-20M14-4V-20", "#33479f", 4)}${solid(46, 19, 7, "#fff")}${box(46, 19, 7, "none", EDGE)}<circle cx="-13" cy="1" r="2.500" fill="${INK.green}"/><circle cx="-5" cy="1" r="2.500" fill="${INK.sky}"/>`, at: [36, 124] },
      cable: { ground: true, art: stroke("M0 0c14 0 20 6 34 4", "#fb8b24", 4) + `<rect x="-7" y="-4" width="9" height="8" rx="2" fill="${INK.orange}"/>`, at: [84, 126] },
      code: { art: qr(38), at: [122, 108], hidden: true },
    },
    rest: { l: [51, 107], r: [92, 122], look: [-2, 4] },
    act(a) {
      a.mood(0, "focus").look(0, -3, 5).head(0, { r: -5 }).carry(0, "r", ["cable"], [6, -3], 0.18).carry(0.2, "r", ["cable"], [-20, 2], 0.2, "power3.in").squish(0.4, "router", 0.1).body(0.2, { r: -4 }, 0.2)
        .mood(0.45, "wow").look(0.5, -5, -2).body(0.45, { r: 0 }).hand(0.55, "l", [57, 90], 0.3)
        .pop(0.5, "w1", 1, 0.3).pop(0.68, "w2", 1, 0.3).pop(0.86, "w3", 1, 0.3).squish(0.7, "w1", 0.2).squish(1.05, "w2", 0.2)
        .hand(1.1, "r", [104, 114], 0.3).look(1.25, 4, 3).head(1.25, { r: 5 }).pop(1.35, "code").carry(1.7, "r", ["code"], [0, -8], 0.25, "back.out(2)").joy(1.8, 112, 84).home(2.95);
    },
  },
});
