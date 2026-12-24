import { defineScenes } from "../act";
import { INK, at, badge, box, bubble, bulb, cross, film, heart, lines, openBox, pencil, phone, photo, play, scissors, sheet, solid, stroke, text, tile, video, shape, EDGE } from "../art";

const like = `${solid(26, 17, 8, INK.red)}${at(-5, 0, heart(4.500, "#fff"))}${text("1", 11, "#fff").replace('text-anchor="middle"', 'text-anchor="middle" x="6"')}`;
const plane = (color: string) => `<path d="M-13 1L13-9 3 11-1 3z" fill="${color}"/><path d="M13-9L-1 3l1 8 3-5z" fill="#fff" opacity=".55"/>`;
const clapTop = `<path d="M-23-4h46v8h-46z" fill="#1d2a63"/>${[-16, -4, 8].map((x) => `<path d="M${x}-4h6l4 8h-6z" fill="#fff"/>`).join("")}`;

export default defineScenes({
  "create-post": {
    accent: INK.blue, wear: ["bowViolet", "beretViolet"],
    props: {
      up: { art: like, at: [118, 86], hidden: true, layer: "top" }, up2: { art: heart(8, INK.pink), at: [120, 84], hidden: true, layer: "top" },
      post: { art: `${sheet(44, 54)}<circle cx="-14" cy="-19" r="4.500" fill="${INK.blue}"/>${stroke("M-6-19h16", INK.line)}`, at: [84, 110] },
      pic: { art: photo(36, 24), at: [36, 122] }, cap: { art: `${stroke("M-15-2h30M-15 4h20", INK.blue, 3)}`, at: [84, 131], hidden: true },
    },
    rest: { l: [45, 113], r: [108, 118], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, -4, 5).head(0, { r: -6 }).carry(0.15, "l", ["pic"], [48, -10], 0.36, "power2.out").look(0.3, 0, 5).head(0.3, { r: 0 }).squish(0.52, "post", 0.07)
        .hand(0.6, "l", [70, 132], 0.2).put(0.8, "cap", { o: 1, sx: 0.1 }).prop(0.8, "cap", { sx: 1 }, 0.3).hand(0.8, "l", [98, 132], 0.3).mood(1.1, "calm").hand(1.15, "l", [62, 116], 0.2).carry(1.3, "lr", ["post", "pic", "cap"], [0, -5], 0.2)
        .mood(1.4, "wow").pop(1.42, "up").prop(1.42, "up", { x: 128, y: 66 }, 0.5, "power2.out").pop(1.6, "up2").prop(1.6, "up2", { x: 138, y: 90 }, 0.5, "power2.out").look(1.5, 5, -2).joy(1.75, 90, 84).home(2.85);
    },
  },
  "script-generator": {
    accent: INK.yellow, wear: ["capOrange", "scarfBlue"],
    props: {
      page: { art: sheet(32, 42, lines(20, [-13, -6, 1, 8, 15])), at: [36, 108], r: -6 },
      slate: { art: `${solid(46, 30, 4, "#24357d")}${stroke("M-15 0h30M-15 8h18", "#8fa3e6", 3)}`, at: [104, 118] },
      top: { art: at(23, 0, clapTop), at: [81, 99], r: 0 },
    },
    rest: { l: [46, 118], r: [122, 94], look: [2, 4] },
    act(a) {
      a.mood(0, "think").look(0, -4, 3).carry(0, "l", ["page"], [2, -6], 0.25).talk(0.15, 3).look(0.55, 4, 4).mood(0.55, "focus")
        // The arm of the slate swings on its hinge with the hand at its end.
        .prop(0.6, "top", { r: -34 }, 0.26, "power2.out").hand(0.6, "r", [116, 72], 0.26, "power2.out").body(0.6, { r: 3 }).prop(0.95, "top", { r: 0 }, 0.1, "power4.in").hand(0.95, "r", [122, 92], 0.1, "power4.in")
        .sparks(1.04, 100, 96).squish(1.05, "slate", 0.1).mood(1.05, "wow", 0.06).body(1.05, { r: 0 }, 0.4, "elastic.out(1,.5)").carry(1.3, "l", ["page"], [2, -12], 0.25, "back.out(2)").talk(1.35, 3).joy(1.8, 80, 86).home(2.9);
    },
  },
  "hook-generator": {
    accent: INK.teal, wear: ["straw"],
    props: {
      pond: { ground: true, art: `<ellipse rx="27" ry="8" fill="${INK.sky}"/><ellipse rx="18" ry="4.500" fill="#a6e3ff"/>`, at: [130, 138], layer: "back" },
      fish: { art: bubble(28, 20, INK.pink, heart(6, "#fff"), -1), at: [130, 136], hidden: true },
      line: { art: stroke("M0 0V50M0 50q0 7-5 5", "#8794b4", 1.800), at: [130, 74] },
      rod: { art: `<path d="M-32 24L30-26" stroke="${INK.wood}" stroke-width="4.500" stroke-linecap="round"/><circle cx="-18" cy="13" r="5" fill="${INK.red}"/>`, at: [100, 100] },
    },
    rest: { l: [68, 122], r: [84, 111], look: [4, 4] },
    act(a) {
      a.look(0, 5, 5).mood(0, "think").prop(0.1, "line", { sy: 1.08 }, 0.14).prop(0.24, "line", { sy: 0.98 }, 0.12).mood(0.38, "wow").prop(0.38, "line", { sy: 1.16 }, 0.1).squish(0.4, "pond", 0.15).body(0.4, { r: 6 }, 0.12)
        .mood(0.55, "effort").shake(0.55, ["rod", "line"], "lr", 3, 5, 0.07).put(0.98, "fish", { o: 1, y: 132, sx: 0.6, sy: 0.6 }).body(1, { r: -8 }, 0.24, "power3.out").carry(1, "lr", ["rod"], [-8, -10], 0.24, "power3.out")
        .prop(1, "line", { x: 122, y: 60, sy: 0.35 }, 0.3, "power3.out").prop(1, "fish", { x: 120, y: 84, sx: 1.1, sy: 1.1, r: -10 }, 0.3, "back.out(1.7)").mood(1.2, "wow").look(1.2, 5, 0).prop(1.35, "fish", { r: 12 }, 0.18).prop(1.53, "fish", { r: 0 }, 0.18).body(1.5, { r: 0 }).joy(1.65, 118, 78).prop(2.65, "fish", { o: 0 }, 0.12).home(2.78);
    },
  },
  "content-ideas": {
    accent: INK.yellow, wear: ["scarfViolet"],
    props: {
      bulb: { ground: true, art: bulb(), at: [132, 48], hidden: true },
      pad: { art: sheet(42, 32, `${stroke("M-15-11h30", INK.line, 2)}`), at: [66, 116] },
      i1: { art: `<circle cx="-13" r="2.500" fill="${INK.orange}"/>${stroke("M-7 0h20", INK.orange, 3)}`, at: [66, 111], hidden: true }, i2: { art: `<circle cx="-13" r="2.500" fill="${INK.green}"/>${stroke("M-7 0h15", INK.green, 3)}`, at: [66, 118], hidden: true }, i3: { art: `<circle cx="-13" r="2.500" fill="${INK.blue}"/>${stroke("M-7 0h20", INK.blue, 3)}`, at: [66, 125], hidden: true },
      pen: { art: pencil(INK.orange), at: [100, 116], s: 0.85 },
    },
    rest: { l: [46, 122], r: [105, 108], look: [2, -2] },
    act(a) {
      a.mood(0, "think").look(0, 4, -5).head(0, { r: 10 }).hand(0, "r", [108, 82], 0.25).prop(0, "pen", { x: 118, y: 80 }, 0.25).look(0.35, -4, -5, 0.3).tap(0.35, "r", 0, 3).tap(0.6, "r", 0, 3)
        .pop(0.85, "bulb").mood(0.88, "wow").look(0.9, 5, -5).body(0.88, { sy: 1.06 }, 0.12).body(1, { sy: 1 }, 0.4, "elastic.out(1,.5)").squish(1.2, "bulb", 0.1);
      [111, 118, 125].forEach((y, i) => { const t = 1.25 + i * 0.24; a.hand(t, "r", [62, y - 8], 0.09).prop(t, "pen", { x: 56, y }, 0.09).put(t + 0.09, `i${i + 1}`, { o: 1, sx: 0.1 }).prop(t + 0.09, `i${i + 1}`, { sx: 1 }, 0.13).carry(t + 0.09, "r", ["pen"], [22, 0], 0.13); });
      a.look(1.25, -1, 5).head(1.25, { r: -3 }).hand(2.02, "r", [116, 96], 0.25).prop(2.02, "pen", { x: 111, y: 104 }, 0.25).joy(2.05, 70, 96).home(3.15);
    },
  },
  "video-subtitle": {
    accent: INK.yellow, wear: ["headphones", "tieRed"],
    props: {
      film: { art: film(84, 54, at(0, -6, play(16))), at: [78, 108] },
      s1: { art: solid(24, 8, 4, INK.yellow), at: [56, 123], hidden: true }, s2: { art: solid(16, 8, 4, "#fff"), at: [78, 123], hidden: true }, s3: { art: solid(22, 8, 4, INK.yellow), at: [99, 123], hidden: true },
    },
    rest: { l: [37, 118], r: [119, 118], look: [0, 4] },
    act(a) {
      // Listening first, then placing words along the bottom of the picture in time.
      a.mood(0, "think").hand(0, "r", [122, 58], 0.28).look(0, 4, 0).head(0, { r: 9 }).tl.to(a.pose.head, { y: 3, duration: 0.14, yoyo: true, repeat: 3 }, 0.3);
      a.mood(0.85, "focus").look(0.85, -4, 5).head(0.85, { r: 0 });
      [[56, "s1"], [78, "s2"], [99, "s3"]].forEach(([x, id], i) => { const t = 0.92 + i * 0.28; a.hand(t - 0.05, "r", [x as number, 114], 0.13).hand(t + 0.08, "r", [(x as number) + 2, 121], 0.05).pop(t + 0.1, id as string, 1, 0.22).look(t, i * 4 - 4, 6, 0.1); });
      a.hand(1.8, "r", [119, 116], 0.25).squish(1.82, "film", 0.05).joy(1.9, 78, 84).home(3);
    },
  },
  "video-caption": {
    accent: INK.orange, wear: ["apronOrange", "beretRed"],
    props: {
      card: { art: `${sheet(50, 56)}${at(0, -9, solid(42, 32, 3, INK.sky))}${at(0, -9, play(14))}`, at: [66, 110] },
      ink: { art: stroke("M-18 4c4-10 7 6 11-2s5-6 8 0 6 4 9-2 5 0 8 1", INK.orange, 4), at: [66, 128], hidden: true },
      hide: { art: box(44, 14, 0, "#fff"), at: [66, 129], hidden: true },
      pen: { art: `${solid(9, 28, 4, INK.orange)}${at(0, 17, solid(6, 7, 2, "#24357d"))}`, at: [112, 108], r: 28 },
    },
    rest: { l: [41, 120], r: [116, 104], look: [-1, 4] },
    act(a) {
      a.mood(0, "think").look(0, -2, 3).head(0, { r: -7 }).mood(0.35, "focus").hand(0.3, "r", [58, 108], 0.24).prop(0.3, "pen", { x: 55, y: 114, r: 20 }, 0.24).look(0.35, -4, 6).put(0.56, "ink", { o: 1 }).put(0.56, "hide", { o: 1 });
      // A blank cover slides away behind the pen, so the words appear as they are written.
      a.prop(0.58, "hide", { x: 88, sx: 0 }, 0.8, "none").look(0.58, 2, 6, 0.8).head(0.58, { r: 5 }, 0.8);
      for (let i = 0; i < 6; i++) a.carry(0.58 + i * 0.133, "r", ["pen"], [5.4, i % 2 ? 4 : -4], 0.133, "sine.inOut");
      a.put(1.4, "hide", { o: 0 }).hand(1.42, "r", [118, 92], 0.28, "back.out(2)").prop(1.42, "pen", { x: 116, y: 96, r: 28 }, 0.28, "back.out(2)").mood(1.45, "wow").joy(1.6, 66, 88).home(2.7);
    },
  },
  "video-summary": {
    accent: INK.green, wear: ["goggles", "vestOrange"],
    props: {
      reel: { art: film(58, 26), at: [80, 76], s: 0.95, r: -4, hidden: false },
      funnel: { art: `<path d="M-32-14h64L9 6v13H-9V6z" fill="${INK.teal}"/><path d="M-32-14h64L9 6v13H-9V6z" fill="url(#chlat-shade)"/>${stroke("M-32-14h64", "#a7f3e4", 4)}`, at: [80, 108] },
      card: { art: sheet(26, 20, `${stroke("M-8-4h16M-8 2h11", INK.green, 3)}`), at: [80, 126], hidden: true },
    },
    rest: { l: [48, 90], r: [112, 90], look: [0, 4] },
    act(a) {
      a.mood(0, "effort").look(0, 0, 4).hands(0, [52, 72], [108, 72], 0.2).carry(0.24, "lr", ["reel"], [0, 14], 0.22, "power2.in").prop(0.24, "reel", { sx: 0.75, r: 0 }, 0.22).shake(0.48, ["reel"], "lr", 3, 4, 0.07)
        .prop(0.82, "reel", { y: 108, sx: 0.15, sy: 0.7 }, 0.3, "power2.in").hands(0.82, [64, 92], [96, 92], 0.25, "power2.in").prop(1.08, "reel", { o: 0 }, 0.05).squish(1.1, "funnel", 0.14).body(0.82, { sy: 0.95 }, 0.25).look(0.9, 0, 6)
        .hands(1.15, [47, 100], [113, 100], 0.2).body(1.15, { sy: 1 }).put(1.22, "card", { o: 1, sx: 0.4, sy: 0.4 }).prop(1.22, "card", { y: 137, sx: 1, sy: 1 }, 0.28, "bounce.out").mood(1.3, "wow").hand(1.55, "r", [100, 138], 0.2).carry(1.78, "r", ["card"], [38, -46], 0.32, "back.out(1.4)").look(1.85, 5, 0).joy(2.1, 118, 86).home(3.2);
    },
  },
  "video-content-pack": {
    accent: INK.violet, wear: ["capViolet", "vestGreen"],
    props: {
      v: { art: video(30, 22), at: [26, 108] }, n: { art: sheet(22, 26, lines(14, [-6, 0, 6])), at: [136, 106] }, h: { art: tile("#", INK.sky, 22), at: [128, 78] },
      case: { art: openBox(58, 36, INK.violet) + at(0, 4, tile("★", INK.yellow, 17)), at: [80, 122] },
      lid: { art: solid(66, 10, 4, "#6d3fe0"), at: [80, 98], hidden: true },
    },
    rest: { l: [40, 115], r: [122, 114], look: [0, 4] },
    act(a) {
      a.mood(0, "calm").look(0, -5, 3).head(0, { r: -6 });
      const drop = (t: number, side: "l" | "r", id: string, grab: [number, number]) => a.hand(t, side, grab, 0.14).hand(t + 0.15, side, [side === "l" ? 72 : 88, 82], 0.2, "power2.out").prop(t + 0.15, id, { x: 80, y: 80 }, 0.2, "power2.out").prop(t + 0.36, id, { y: 120, sx: 0.8, sy: 0.8 }, 0.15, "power2.in").squish(t + 0.5, "case", 0.09);
      drop(0.05, "l", "v", [36, 113]); a.look(0.5, 5, 3).head(0.5, { r: 6 }); drop(0.5, "r", "n", [130, 116]); a.look(0.95, 5, -1); drop(0.95, "r", "h", [120, 86]);
      a.head(1.4, { r: 0 }).look(1.4, 0, 5).put(1.55, "lid", { o: 1, y: 78 }).hands(1.45, [54, 80], [106, 80], 0.14).carry(1.62, "lr", ["lid"], [0, 24], 0.16, "power3.in").squish(1.78, "case", 0.12).mood(1.8, "wow").tap(1.95, "r", 0, -6).joy(2.1, 80, 92).home(3.2);
    },
  },
  "facebook-to-tiktok": {
    accent: INK.pink, wear: ["headphones", "bowGreen"],
    props: {
      n1: { art: stroke("M0 6V-9l8 3", INK.pink, 3.500) + `<circle cx="-3" cy="7" r="4" fill="${INK.pink}"/>`, at: [130, 70], hidden: true }, n2: { art: stroke("M0 6V-9l8 3", INK.sky, 3.500) + `<circle cx="-3" cy="7" r="4" fill="${INK.sky}"/>`, at: [32, 74], hidden: true },
      wide: { art: `${solid(56, 34, 6, INK.blue)}${at(-14, 0, text("f", 22, "#fff"))}${stroke("M2-6h16M2 2h16M2 10h9", "#cfe0ff", 3)}`, at: [80, 112] },
      tall: { art: `${solid(34, 56, 7, "#151a33")}${stroke("M1 12V-13q3 8 11 8", INK.sky, 5)}${stroke("M0 11V-14q3 8 11 8", "#fff", 3.500)}<circle cx="-5" cy="12" r="6" fill="#fff"/><circle cx="-6.500" cy="13" r="6" fill="${INK.pink}" opacity=".8"/>`, at: [80, 110], hidden: true, r: -90 },
    },
    rest: { l: [50, 114], r: [110, 114], look: [0, 4] },
    act(a) {
      const spin = { angle: 0 };
      a.mood(0, "focus").look(0, 0, 5).body(0.1, { sy: 0.96 }, 0.15).prop(0.1, "wide", { r: -8 }, 0.15);
      // Both hands stay on the edges while the frame turns upright.
      a.tl.to(spin, { angle: 90, duration: 0.5, ease: "back.out(1.4)", onUpdate: () => { const r = spin.angle * Math.PI / 180; a.pose.p.wide!.r = spin.angle; a.pose.p.tall!.r = spin.angle - 90; const reach = 29 - 9 * Math.min(1, spin.angle / 90); a.pose.lh.x = 80 - reach; a.pose.rh.x = 80 + reach; a.pose.lh.y = 114 - Math.sin(r * 2) * 14; a.pose.rh.y = 114 + Math.sin(r * 2) * 14; } }, 0.28);
      a.swap(0.45, "wide", "tall", 0.12).body(0.3, { sy: 1 }).mood(0.8, "happy").pop(0.85, "n1").pop(1, "n2").prop(0.85, "n1", { y: 52 }, 1, "sine.out").prop(1, "n2", { y: 56 }, 1, "sine.out");
      [0, 1, 2, 3].forEach((i) => a.body(0.9 + i * 0.22, { r: i % 2 ? 7 : -7 }, 0.22, "sine.inOut").head(0.94 + i * 0.22, { r: i % 2 ? -8 : 8 }, 0.22, "sine.inOut").carry(0.9 + i * 0.22, "lr", ["tall"], [i % 2 ? 6 : -6, i % 2 ? 3 : -3], 0.22, "sine.inOut"));
      a.body(1.8, { r: 0 }).head(1.8, { r: 0 }).joy(1.85, 80, 84).put(2.9, "wide", { r: 0 }).prop(2.75, "n1", { o: 0 }, 0.12).prop(2.75, "n2", { o: 0 }, 0.12).home(2.92);
    },
  },
  "video-to-social": {
    accent: INK.sky, wear: ["capRed", "scarfBlue"],
    props: {
      vid: { art: video(46, 34, INK.violet), at: [58, 118] },
      a: { art: plane(INK.sky), at: [106, 100] }, b: { art: plane(INK.pink), at: [106, 100], hidden: true }, c: { art: plane(INK.green), at: [106, 100], hidden: true },
    },
    rest: { l: [36, 124], r: [103, 104], look: [3, 1] },
    act(a) {
      a.mood(0, "focus").look(0, 4, -1).head(0, { r: 5 });
      ([["a", 146, 46], ["b", 142, 78], ["c", 128, 24]] as const).forEach(([id, x, y], i) => {
        const t = 0.1 + i * 0.55;
        if (i) a.put(t - 0.1, id, { o: 1, x: 84, y: 112, sx: 0.5, sy: 0.5 }).prop(t - 0.1, id, { x: 106, y: 100, sx: 1, sy: 1 }, 0.12);
        a.carry(t + 0.02, "r", [id], [-10, -8], 0.15).body(t + 0.02, { r: -4 }, 0.15).carry(t + 0.18, "r", [id], [18, -6], 0.11, "power3.in").body(t + 0.18, { r: 5 }, 0.11)
          .prop(t + 0.29, id, { x, y, r: -14, sx: 0.8, sy: 0.8 }, 0.4, "power2.out").prop(t + 0.62, id, { o: 0 }, 0.2).look(t + 0.3, 5, y < 50 ? -5 : -1, 0.12).hand(t + 0.31, "r", [103, 104], 0.13).squish(t + 0.31, "vid", 0.07);
      });
      a.body(1.75, { r: 0 }).joy(1.8, 124, 50).put(2.9, "a", { x: 106, y: 100, r: 0, sx: 0.2, sy: 0.2 }).home(2.91);
    },
  },
  "long-to-short": {
    accent: INK.red, wear: ["headbandRed", "apronBlue"],
    props: {
      l: { art: film(38, 28), at: [27, 116] }, m: { art: film(32, 28, play(11)), at: [66, 116] }, r: { art: film(38, 28), at: [105, 116] },
      cut: { art: `<g transform="rotate(-90)">${scissors()}</g>`, at: [134, 120], s: 0.95 },
    },
    rest: { l: [42, 128], r: [134, 130], look: [2, 4] },
    act(a) {
      a.mood(0, "think").look(0, -5, 5, 0.15).look(0.18, 5, 5, 0.3).mood(0.5, "focus");
      const snip = (t: number, x: number, first: boolean) => { if (first) a.hand(t - 0.25, "r", [x, 146], 0.24).prop(t - 0.25, "cut", { x, y: 136 }, 0.24); else a.hand(t - 0.25, "r", [x, 146], 0.24).prop(t - 0.25, "cut", { x, y: 136 }, 0.24); a.prop(t, "cut", { sx: 0.6, y: 124 }, 0.12, "power3.in").hand(t, "r", [x, 134], 0.12, "power3.in").prop(t + 0.14, "cut", { sx: 0.95, y: 136 }, 0.1).hand(t + 0.14, "r", [x, 146], 0.1); };
      snip(0.7, 84, true); a.look(0.5, 1, 6).prop(0.82, "r", { x: 126, y: 122, r: 16 }, 0.3, "power2.out").prop(0.95, "r", { y: 142, o: 0 }, 0.3, "power2.in");
      snip(1.22, 48, false); a.look(1.05, -4, 6).prop(1.34, "l", { x: 14, y: 124, r: -16 }, 0.3, "power2.out").prop(1.47, "l", { y: 142, o: 0 }, 0.3, "power2.in");
      a.hand(1.5, "l", [50, 120], 0.2).prop(1.5, "cut", { x: 130, y: 118 }, 0.3).hand(1.5, "r", [130, 128], 0.3).mood(1.7, "wow").look(1.7, 0, 5).carry(1.75, "l", ["m"], [8, -10], 0.28, "back.out(2)").prop(1.75, "m", { sx: 1.25, sy: 1.25 }, 0.28, "back.out(2)").joy(1.95, 74, 88).home(3.05);
    },
  },
  "khmer-grammar": {
    accent: INK.green, wear: ["glasses", "beretNavy"],
    props: {
      page: { art: sheet(66, 46, `${stroke("M-24-13h20", INK.line, 4)}${stroke("M-24 13h34", INK.line, 4)}${stroke("M16 0h8", INK.line, 4)}`), at: [68, 112] },
      bad: { art: stroke("M-12 0h24", INK.red, 4.500) + stroke("M-12 6q3-4 6 0t6 0 6 0 6 0", INK.red, 1.800), at: [64, 111] }, good: { art: stroke("M-12 0h24", INK.green, 4.500), at: [64, 111], hidden: true },
      ok: { art: badge(10), at: [97, 94], hidden: true, layer: "top" }, pen: { art: pencil(), at: [112, 114] },
    },
    rest: { l: [37, 122], r: [117, 106], look: [-1, 4] },
    act(a) {
      a.look(0, -4, 3, 0.15).look(0.18, 0, 5, 0.25).mood(0.42, "worry").squish(0.42, "bad", -0.12).head(0.42, { r: -9 }).mood(0.75, "focus").head(0.75, { r: 0 })
        .hand(0.7, "r", [58, 101], 0.24).prop(0.7, "pen", { x: 52, y: 110 }, 0.24).carry(0.96, "r", ["pen"], [24, 0], 0.16).carry(1.12, "r", ["pen"], [-22, 2], 0.14).carry(1.26, "r", ["pen"], [24, -2], 0.18).swap(1.2, "bad", "good", 0.18).look(0.96, 2, 5, 0.2)
        .mood(1.48, "wow").hand(1.5, "r", [116, 96], 0.28).prop(1.5, "pen", { x: 111, y: 104 }, 0.28).pop(1.55, "ok").joy(1.75, 84, 90).home(2.85);
    },
  },
  "khmer-rewrite": {
    accent: INK.pink, wear: ["scarfViolet", "capBlue"],
    props: {
      board: { art: `${solid(72, 50, 6, INK.wood)}${box(64, 42, 3, "#1e5c4a")}`, at: [70, 110] },
      old: { art: stroke("M-22 0q6-8 11 0t11 0 11 0 11 0", "#d6e7e0", 3.500), at: [70, 108] }, fresh: { art: stroke("M-22-6h44M-22 4h30", INK.yellow, 4), at: [70, 110], hidden: true },
      sponge: { art: solid(18, 13, 4, INK.pink), at: [118, 114] }, dust: { art: `<circle cx="-6" r="5" fill="#dfe8f5"/><circle cx="4" cy="-4" r="4" fill="#dfe8f5"/><circle cx="8" cy="3" r="3" fill="#dfe8f5"/>`, at: [88, 104], hidden: true },
    },
    rest: { l: [36, 122], r: [119, 116], look: [-1, 4] },
    act(a) {
      a.mood(0, "think").look(0, -2, 4).head(0, { r: 8 }).mood(0.3, "focus").head(0.3, { r: 0 }).hand(0.25, "r", [94, 110], 0.2).prop(0.25, "sponge", { x: 93, y: 108 }, 0.2);
      [0, 1, 2, 3].forEach((i) => a.carry(0.48 + i * 0.13, "r", ["sponge"], [i % 2 ? 26 : -40, i % 2 ? -5 : 5], 0.13, "sine.inOut").body(0.48 + i * 0.13, { r: i % 2 ? 3 : -3 }, 0.13));
      a.prop(0.55, "old", { o: 0 }, 0.4).pop(0.75, "dust", 1, 0.2).prop(0.95, "dust", { y: 86, o: 0 }, 0.35).body(1.02, { r: 0 }).hand(1.05, "r", [52, 104], 0.15).prop(1.05, "sponge", { x: 124, y: 128, o: 0.0 }, 0.15)
        .put(1.2, "fresh", { o: 1, sx: 0.1, x: 50 }).prop(1.2, "fresh", { sx: 1, x: 70 }, 0.4, "none").hand(1.2, "r", [94, 104], 0.4, "none").look(1.2, 2, 4, 0.4).mood(1.6, "wow").joy(1.7, 70, 88).home(2.8);
    },
  },
  "latin-to-khmer": {
    accent: INK.violet, wear: ["topHat", "bowRed"],
    props: {
      out: { art: tile("ខ", INK.violet, 30), at: [80, 116], hidden: true }, in: { art: tile("kh", INK.sky, 26), at: [42, 88] },
      hat: { art: `<path d="M-21 18h42l-3-30h-36z" fill="#2c3f92"/><path d="M-21 18h42l-3-30h-36z" fill="url(#chlat-shade)"/><path d="M-19.500 2h39l.6 6h-40.200z" fill="${INK.red}"/>${at(0, -12, solid(58, 7, 3.500, "#2c3f92"))}`, at: [80, 120] },
    },
    rest: { l: [48, 101], r: [109, 111], look: [-2, 2] },
    act(a) {
      a.mood(0, "calm").look(0, -4, 1).carry(0.05, "l", ["in"], [30, -8], 0.28, "power2.out").look(0.25, 0, 3).prop(0.38, "in", { x: 80, y: 114, sx: 0.6, sy: 0.6 }, 0.22, "power2.in").prop(0.56, "in", { o: 0 }, 0.05).hand(0.4, "l", [51, 111], 0.25).squish(0.6, "hat", 0.1)
        // Two taps on the brim, then the letter comes back in Khmer.
        .mood(0.7, "focus").look(0.7, 0, 5).hand(0.7, "r", [100, 88], 0.16).tap(0.88, "r", -4, 14).tap(1.12, "r", -4, 14).sparks(1.32, 80, 102).put(1.36, "out", { o: 1, sx: 0.4, sy: 0.4 }).prop(1.36, "out", { y: 92, sx: 1.1, sy: 1.1, r: 360 }, 0.4, "back.out(1.6)").hands(1.4, [60, 96], [100, 96], 0.3).mood(1.38, "wow").joy(1.8, 80, 86).prop(2.72, "out", { y: 118, sx: 0.6, sy: 0.6 }, 0.16).prop(2.86, "out", { o: 0 }, 0.05).put(2.92, "out", { r: 0 }).home(2.93);
    },
  },
  "khmer-to-latin": {
    accent: INK.sky, wear: ["capGreen", "tieBlue"],
    props: {
      ...Object.fromEntries([54, 80, 106].flatMap((x, i) => [[`k${i}`, { art: tile("កខគ"[i]!, INK.orange, 25), at: [x, 114] as [number, number] }], [`l${i}`, { art: tile(["k", "kh", "g"][i]!, INK.sky, 25), at: [x, 114] as [number, number], hidden: true }]])),
    },
    rest: { l: [36, 124], r: [124, 124], look: [0, 4] },
    act(a) {
      a.mood(0, "focus").look(0, -4, 5);
      [54, 80, 106].forEach((x, i) => { const t = 0.18 + i * 0.42; a.hand(t - 0.12, "r", [x + 9, 98], 0.16).look(t, i * 4 - 4, 5, 0.1).hand(t + 0.05, "r", [x - 10, 104], 0.2, "power2.in").prop(t + 0.05, `k${i}`, { sx: 0.05 }, 0.11, "power1.in").put(t + 0.16, `k${i}`, { o: 0 }).put(t + 0.16, `l${i}`, { o: 1, sx: 0.05 }).prop(t + 0.16, `l${i}`, { sx: 1 }, 0.2, "back.out(2.500)").prop(t + 0.1, `l${i}`, { y: 106 }, 0.12).prop(t + 0.24, `l${i}`, { y: 114 }, 0.2, "bounce.out"); });
      a.hand(1.4, "r", [124, 124], 0.25).mood(1.42, "wow").joy(1.6, 80, 90).home(2.7);
    },
  },
  "khmer-to-english": {
    accent: INK.green, wear: ["headphones", "tieRed"],
    props: {
      kh: { art: bubble(36, 27, INK.orange, text("ក", 17, "#fff"), 1), at: [32, 92] }, en: { art: bubble(36, 27, INK.blue, text("A", 17, "#fff"), -1), at: [128, 92], hidden: true },
      dot: { art: `<circle r="5" fill="${INK.yellow}"/><circle r="9" fill="${INK.yellow}" opacity=".25"/>`, at: [46, 92], hidden: true, layer: "top" },
    },
    rest: { l: [40, 109], r: [111, 113], look: [-3, 1] },
    act(a) {
      a.mood(0, "think").look(0, -5, 0).head(0, { r: -9 }).hand(0, "l", [38, 74], 0.25).squish(0.15, "kh", 0.12).squish(0.4, "kh", 0.12)
        // The meaning travels from one ear to the other before it is spoken.
        .put(0.55, "dot", { o: 1, x: 42, y: 66 }).prop(0.55, "dot", { x: 80, y: 12 }, 0.28, "sine.out").prop(0.83, "dot", { x: 118, y: 66 }, 0.28, "sine.in").look(0.6, 0, -5, 0.2).look(0.88, 5, 0, 0.2).head(0.65, { r: 8 }, 0.4).mood(0.8, "wow").prop(1.1, "dot", { o: 0 }, 0.06)
        .pop(1.12, "en").talk(1.12, 4).hand(1.12, "r", [120, 109], 0.25).hand(1.2, "l", [40, 109], 0.25).squish(1.5, "en", 0.1).joy(1.8, 124, 84).home(2.9);
    },
  },
  "latin-to-english": {
    accent: INK.orange, wear: ["graduate", "bowGreen"],
    props: {
      out: { art: tile("Hi", INK.blue, 26), at: [80, 110], hidden: true },
      shut: { art: `${solid(36, 46, 4, INK.orange)}${at(-14, 0, box(4, 46, 1, "#a34d06"))}${at(3, -4, solid(22, 16, 3, "#fff"))}${at(3, -4, text("sok", 10, INK.orange))}`, at: [80, 112] },
      open: { art: `<path d="M-34-16C-20-21-7-19 0-14 7-19 20-21 34-16v32C20 11 7 13 0 18-7 13-20 11-34 16z" fill="#fff" stroke="${INK.orange}" stroke-width="4" stroke-linejoin="round"/>${stroke("M0-14v32", INK.line, 2)}${stroke("M-25-8h15M-25 0h15M-25 8h9M10-8h15M10 0h15M10 8h9", INK.line, 2.600)}`, at: [80, 114], hidden: true },
    },
    rest: { l: [59, 120], r: [101, 120], look: [0, 4] },
    act(a) {
      a.mood(0, "think").look(0, 0, 5).tap(0.05, "r", 3, -4).prop(0.25, "shut", { sx: 0.7 }, 0.12).swap(0.36, "shut", "open", 0.05).put(0.36, "open", { sx: 0.4 }).prop(0.38, "open", { sx: 1 }, 0.3, "back.out(1.8)").hands(0.36, [45, 122], [115, 122], 0.3, "back.out(1.8)").mood(0.5, "focus")
        .look(0.6, -5, 5, 0.12).look(0.75, -2, 6, 0.3).look(1.05, 2, 5, 0.12).look(1.15, 5, 6, 0.25).hand(0.7, "r", [100, 110], 0.2).hand(1.05, "r", [108, 118], 0.3)
        .mood(1.4, "wow").put(1.42, "out", { o: 1, sx: 0.4, sy: 0.4, x: 96 }).prop(1.42, "out", { x: 130, y: 76, sx: 1.1, sy: 1.1, r: 8 }, 0.4, "back.out(1.7)").hand(1.45, "r", [123, 94], 0.3).look(1.5, 5, -1).joy(1.85, 124, 72).prop(2.8, "out", { o: 0 }, 0.1).home(2.92);
    },
  },
  "english-to-latin": {
    accent: INK.teal, wear: ["beretViolet", "apronTeal"],
    props: {
      strip: { art: sheet(100, 26), at: [80, 126] }, word: { art: ["s", "o", "k"].map((v, i) => at(-26 + i * 26, 0, text(v, 17, INK.teal))).join(""), at: [80, 126], hidden: true },
      cover: { art: box(90, 21, 2, "#fff"), at: [80, 126] },
      roller: { art: `${stroke("M0-12V-24", INK.wood, 6)}${stroke("M-12 0v-11h24V0", "#8794b4", 3)}${solid(24, 19, 8, INK.teal)}${text("EN", 9, "#fff")}`, at: [36, 116] },
    },
    rest: { l: [34, 136], r: [36, 92], look: [-3, 5] },
    act(a) {
      a.mood(0, "effort").look(0, -5, 5).body(0, { r: -4 }, 0.2).carry(0, "r", ["roller"], [-4, -4], 0.16).carry(0.18, "r", ["roller"], [4, 6], 0.12, "power2.in").put(0.2, "word", { o: 1 })
        // Letters are left on the strip behind the roller.
        .carry(0.34, "r", ["roller"], [86, 0], 0.95, "sine.inOut").prop(0.34, "cover", { x: 126, sx: 0.02 }, 0.95, "sine.inOut").look(0.34, 5, 5, 0.95).body(0.34, { r: 6 }, 0.95).head(0.34, { r: 5 }, 0.9)
        .put(1.3, "cover", { o: 0 }).mood(1.34, "wow").carry(1.36, "r", ["roller"], [6, -16], 0.24, "back.out(2)").body(1.4, { r: 0 }).look(1.45, 0, 5).joy(1.6, 80, 106).prop(2.6, "word", { o: 0 }, 0.12).home(2.75);
    },
  },
  "khmer-humanize": {
    accent: INK.pink, wear: ["straw", "bowRed"],
    props: {
      stem: { ground: true, art: stroke("M0 0V-24M0-9q-9-1-11-8M0-13q8-1 11-7", INK.green, 4), at: [44, 120], s: 0.25 },
      bloom: { ground: true, art: `<g fill="${INK.pink}"><circle cy="-9" r="6.500"/><circle cx="8.500" cy="-2.500" r="6.500"/><circle cx="5" cy="7" r="6.500"/><circle cx="-5" cy="7" r="6.500"/><circle cx="-8.500" cy="-2.500" r="6.500"/></g><circle r="6.500" fill="${INK.yellow}"/>${stroke("M-2.500-1v-.5M2.500-1v-.5M-2 2q2 2 4 0", "#7c4a03", 1.500)}`, at: [44, 96], hidden: true },
      pot: { ground: true, art: `<path d="M-17-10h34l-4 22h-26z" fill="#c2653a"/><path d="M-17-10h34l-4 22h-26z" fill="url(#chlat-shade)"/>${at(0, -11, solid(40, 7, 3, "#d97b4e"))}${text("ក", 13, "#fff", 6)}`, at: [44, 128] },
      can: { art: `${stroke("M9-6c12-6 13 12 1 11", "#1f74c9", 4)}<path d="M-11 6l-15-13" stroke="#3f97ea" stroke-width="6" stroke-linecap="round"/>${solid(26, 22, 6, "#3f97ea")}`, at: [106, 108] },
      w1: { art: shape("M0-5C4 0 4 4 0 4S-4 0 0-5z", INK.sky), at: [66, 100], hidden: true, layer: "top" }, w2: { art: shape("M0-5C4 0 4 4 0 4S-4 0 0-5z", INK.sky), at: [60, 100], hidden: true, layer: "top" }, w3: { art: shape("M0-5C4 0 4 4 0 4S-4 0 0-5z", INK.sky), at: [54, 100], hidden: true, layer: "top" },
    },
    rest: { l: [54, 104], r: [122, 108], look: [-3, 4] },
    act(a) {
      a.mood(0, "worry").look(0, -4, 5).head(0, { r: -8 }).mood(0.35, "calm").carry(0.3, "r", ["can"], [-18, -16], 0.3).prop(0.4, "can", { r: -28 }, 0.26).hand(0.6, "r", [101, 85], 0.1).hand(0.2, "l", [62, 116], 0.25);
      [0.7, 0.9, 1.1, 1.3].forEach((t, i) => ["w1", "w2", "w3"].forEach((id, j) => a.put(t + j * 0.05, id, { o: 1, x: 62 - j * 6, y: 82 + j * 2 }).prop(t + j * 0.05, id, { x: 54 - j * 7, y: 112 }, 0.15, "power1.in").put(t + j * 0.05 + 0.15, id, { o: 0 })) && i);
      a.prop(0.85, "stem", { sx: 1, sy: 1 }, 0.7, "back.out(1.3)").look(0.9, -4, 3).mood(1.45, "wow").pop(1.5, "bloom").prop(1.5, "bloom", { y: 92 }, 0.3).prop(1.55, "can", { r: 0 }, 0.25).hand(1.55, "r", [104, 92], 0.25).prop(1.85, "bloom", { r: 14 }, 0.25).prop(2.1, "bloom", { r: -8 }, 0.25).joy(1.85, 48, 84).home(2.95);
    },
  },
});
