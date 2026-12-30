/**
 * ChlatWork's own filled duotone icons on a 24×24 grid. The quiet layer carries the object's shape and the
 * strong layer carries what makes it recognisable, so each icon still reads at 20 px.
 */
export type IconGlyph = {
  /** Quiet filled shape. */
  soft?: string;
  /** Quiet stroke. */
  softLine?: string;
  /** Strong filled shape; overlapping subpaths cut holes. */
  solid?: string;
  /** Strong stroke. */
  line?: string;
};

function box(x: number, y: number, width: number, height: number, radius: number) {
  return `M${x + radius} ${y}h${width - 2 * radius}a${radius} ${radius} 0 0 1 ${radius} ${radius}v${height - 2 * radius}`
    + `a${radius} ${radius} 0 0 1-${radius} ${radius}h${2 * radius - width}a${radius} ${radius} 0 0 1-${radius}-${radius}`
    + `v${2 * radius - height}a${radius} ${radius} 0 0 1 ${radius}-${radius}z`;
}
function dot(x: number, y: number, radius: number) {
  return `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0-${2 * radius} 0z`;
}

const SHEET = "M5 6a3.5 3.5 0 0 1 3.5-3.5H13l6 6V18a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 18z";
const FOLD = "M13 2.5l6 6h-4a2 2 0 0 1-2-2z";
const FRAME = "M4 8.5V7a3 3 0 0 1 3-3h1.5M15.5 4H17a3 3 0 0 1 3 3v1.5M20 15.5V17a3 3 0 0 1-3 3h-1.5M8.5 20H7a3 3 0 0 1-3-3v-1.5";
const CALENDAR = { soft: box(3.5, 5, 17, 16, 4), solid: "M3.5 10V9a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4v1z" };
const DIE = { soft: box(3.5, 3.5, 17, 17, 5), solid: [[8.5, 8.5], [15.5, 8.5], [12, 12], [8.5, 15.5], [15.5, 15.5]].map(([x, y]) => dot(x!, y!, 1.5)).join("") };
const PLAY = (x: number, y: number, size: number) => `M${x} ${y - size}v${2 * size}l${1.7 * size}-${size}z`;
/** Small letters for the translators, 7 wide from x: Khmer "ក", an English capital, and Khmer sounds in Latin letters. */
const LETTERS = {
  khmer: (x: number) => `M${x} 14V9c0-2.6 1.2-4 3.5-4S${x + 7} 6.4 ${x + 7} 9v5M${x + 2} 8.6 ${x + 3.5} 7.2l1.5 1.4`,
  english: (x: number) => `M${x} 14 ${x + 3.5} 5l3.5 9M${x + 1.2} 11h4.6`,
  latin: (x: number) => `M${x + 6} 8v6M${x + 6} 11a2.8 3 0 1 0-5.6 0 2.8 3 0 1 0 5.6 0`,
};
const translator = (from: keyof typeof LETTERS, to: keyof typeof LETTERS): IconGlyph => ({ line: LETTERS[from](2.5) + LETTERS[to](14.5), softLine: "M5 19.2h13.5M15.8 16.8l2.7 2.4-2.7 2.4" });
const SHIELD = { soft: "M12 2.5 19.5 5.5V11c0 5-3.2 8.6-7.5 10.5C7.7 19.6 4.5 16 4.5 11V5.5z", line: "m8.8 11.8 2.3 2.3 4.2-4.4" };
const CLOCK = { soft: dot(12, 12, 9.2), line: "M12 7V12l3.3 2" };
const LINK = {
  softLine: "M13.5 10.5a4.2 4.2 0 0 0-6-.3l-2.8 2.8a4.2 4.2 0 0 0 6 6l1.3-1.3",
  line: "M10.5 13.5a4.2 4.2 0 0 0 6 .3l2.8-2.8a4.2 4.2 0 0 0-6-6L12 6.3",
};
const WALLET = { soft: box(3, 6.5, 18, 14, 4), solid: `M6 6.5l9.3-3.6A2 2 0 0 1 18 4.8v1.7z${box(13.5, 11, 8.5, 5, 2.5)}` };
const GIFT = {
  soft: box(4.5, 10, 15, 11, 3),
  solid: box(3, 7, 18, 4.5, 1.6),
  line: "M12 11.5V21M12 7C9 7 7.5 5.9 7.5 4.6S10.7 2.6 12 7zM12 7c3 0 4.5-1.1 4.5-2.4S13.3 2.6 12 7z",
};
const SPARKLE = {
  soft: "M18.5 2.5c.4 2 1 2.6 3 3-2 .4-2.6 1-3 3-.4-2-1-2.6-3-3 2-.4 2.6-1 3-3zM18.5 15.5c.4 2 1 2.6 3 3-2 .4-2.6 1-3 3-.4-2-1-2.6-3-3 2-.4 2.6-1 3-3z",
  solid: "M9.5 4c1 5.2 2.8 7 8 8-5.2 1-7 2.8-8 8-1-5.2-2.8-7-8-8 5.2-1 7-2.8 8-8z",
};
const QR = {
  soft: [[13.5, 13.5], [17.5, 17.5], [17.5, 13.5], [13.5, 17.5]].map(([x, y]) => box(x!, y!, 3, 3, 0.8)).join(""),
  solid: [[3.5, 3.5], [13.5, 3.5], [3.5, 13.5]].map(([x, y]) => box(x!, y!, 7, 7, 2) + box(x! + 2.2, y! + 2.2, 2.6, 2.6, 0.6)).join(""),
};
const KHMER_TEXT = { soft: box(3, 3.5, 18, 14, 4), line: "M7.5 8.3h9M7.5 12.3h4M13.5 18l2.6 2.6 4.7-5.3" };
const PICTURE = { soft: box(3, 4, 18, 16, 4.5), solid: `${dot(8.7, 9.3, 1.7)}M5.5 17.5l4.3-4.7a1 1 0 0 1 1.5 0l1.9 2.1 2-2.3a1 1 0 0 1 1.5 0l3.3 4.2c-.7.7-1.5 1.2-2.5 1.2h-9.5c-1 0-1.9-.2-2.5-.5z` };

export const ICON_GLYPHS: Record<string, IconGlyph> = {
  // Apps
  tasks: { soft: box(3.5, 3, 17, 18, 4.5), line: "m7.5 9 1.5 1.5L11.8 7.5M14.5 9.2h2M7.5 15.5 9 17l2.8-3M14.5 15.7h2" },
  prep: { soft: "M11.2 6.3C9.3 5 6.5 4.3 3.7 4.3c-.7 0-1.2.5-1.2 1.2v11.7c0 .7.5 1.2 1.2 1.2 2.8 0 5.6.7 7.5 2z", solid: "M12.8 6.3c1.9-1.3 4.7-2 7.5-2 .7 0 1.2.5 1.2 1.2v11.7c0 .7-.5 1.2-1.2 1.2-2.8 0-5.6.7-7.5 2z" },
  creator: SPARKLE,
  link: LINK,
  moment: { soft: box(3, 3.5, 18, 17, 5), solid: "M12 17.3s-5.3-3-5.3-6.7A2.9 2.9 0 0 1 12 9a2.9 2.9 0 0 1 5.3 1.6c0 3.7-5.3 6.7-5.3 6.7z" },
  expense: WALLET,
  draw: GIFT,
  room: { soft: box(5, 3, 14, 18, 1), line: "M3 21h18M5 21V3h14v18M15 14h1M9 9l1-1v3M13 8h2l-1 1.5 1 1.5h-2" },
  games: DIE,
  jekluy: { soft: dot(9, 9, 6.5), solid: dot(15.8, 15.8, 5.7), line: "M17.5 3.8h1.2a1.8 1.8 0 0 1 1.8 1.8v1.2M6.5 20.2H5.3a1.8 1.8 0 0 1-1.8-1.8v-1.2" },
  food: { solid: "M4 11.5h16a1 1 0 0 1 1 1.1 9 9 0 0 1-4.8 7V20a1.5 1.5 0 0 1-1.5 1.5H9.3A1.5 1.5 0 0 1 7.8 20v-.4a9 9 0 0 1-4.8-7 1 1 0 0 1 1-1.1z", softLine: "M9 8.5c0-2 1.9-2 1.9-4.5M14 8.5c0-2 1.9-2 1.9-4.5" },
  calendar: { ...CALENDAR, solid: `${CALENDAR.solid}M15 17.3A3.6 3.6 0 1 1 11.5 12.1a3 3 0 0 0 3.5 5.2z`, line: "M8 3v3M16 3v3" },

  // Documents
  "image-to-pdf": { soft: SHEET, solid: `${FOLD}${dot(9.4, 11.8, 1.3)}M7.5 18.5l2.7-3.4a.7.7 0 0 1 1.1 0l1.3 1.5 1-1.1a.7.7 0 0 1 1.1 0l1.9 3z` },
  "pdf-to-jpg": { soft: box(3, 2.5, 12, 15, 3.5), solid: `${box(8, 9, 13.5, 12.5, 3.5)}${dot(12, 13, 1.3)}M10.5 19l2.9-3.5 1.9 2 1.6-1.8L19.5 19z` },
  "merge-pdf": { soft: box(3, 2.5, 12, 14, 3.5), solid: `${box(9, 7.5, 12, 14, 3.5)}M14.2 11.5h1.6v2.2H18v1.6h-2.2v2.2h-1.6v-2.2H12v-1.6h2.2z` },
  "split-pdf": { soft: box(4, 2.5, 16, 7, 2.6), solid: box(4, 14.5, 16, 7, 2.6), line: "M3.5 12h3M10.5 12h3M17.5 12h3" },
  "compress-pdf": { soft: SHEET, solid: FOLD, line: "M12 10.5v3.5M10 12.5l2 2 2-2M9 18h6" },
  "remove-pdf-pages": { soft: SHEET, solid: FOLD, line: "m9.5 12.5 5 5M14.5 12.5l-5 5" },
  "reorder-pdf-pages": { soft: box(2.5, 3, 11, 18, 3.5), line: "M6 8.5h4M6 12.5h4M18 20V4.5M15 7.5l3-3 3 3" },
  "html-to-pdf": { soft: SHEET, solid: FOLD, line: "m10.3 12.5-2.5 2.5 2.5 2.5M13.7 12.5l2.5 2.5-2.5 2.5" },
  "text-to-pdf": { soft: SHEET, solid: FOLD, line: "M8.8 12.5h6.4M8.8 16.5h4" },
  "invoice-to-pdf": { soft: "M5 5a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 19 5v16.5l-2.8-1.7-2.1 1.7-2.1-1.7-2.1 1.7-2.1-1.7L5 21.5z", line: "M8.8 7.5h6.4M8.8 11.5h6.4M8.8 15.5h3" },
  pdf: { soft: SHEET, solid: FOLD, line: "M8.8 12.5h6.4M8.8 16.5h6.4" },
  "file-conversion": { soft: SHEET, solid: FOLD, line: "M8.5 13h6.5M13 11l2 2-2 2M15.5 17.5H9" },

  // Images and codes
  "image-compress": { soft: box(3, 3.5, 18, 17, 4.5), line: "M17.3 6.7l-3.8 3.8M13.5 7.2v3.3h3.3M6.7 17.3l3.8-3.8M10.5 16.8v-3.3H7.2" },
  image: PICTURE,
  "youtube-downloader": { soft: box(2.5, 3.5, 19, 14, 4.5), solid: "M10 7.8v5.4c0 .6.6.9 1.1.6l4.3-2.7c.5-.3.5-.9 0-1.2l-4.3-2.7c-.5-.3-1.1 0-1.1.6z", line: "M8 21h8" },
  qr: QR,
  "scan-qr": { soft: box(7.5, 7.5, 9, 9, 2.5), line: `${FRAME}M7.5 12h9` },
  "wifi-qr": { softLine: "M2.8 9.6a13.3 13.3 0 0 1 18.4 0", line: "M6.5 13.5a8 8 0 0 1 11 0", solid: dot(12, 17.8, 2) },
  barcode: { soft: box(2.5, 4.5, 19, 15, 4), line: "M7 9v6M10.3 9v6M13.7 9v6M17 9v6" },
  "scan-barcode": { line: FRAME, softLine: "M8.5 9v6M12 9v6M15.5 9v6" },

  // Everyday
  "payback-calculator": { softLine: "M20.5 8H4M7.5 4.5 4 8l3.5 3.5", line: "M3.5 16H20M16.5 12.5 20 16l-3.5 3.5" },
  calculator: { ...CALENDAR, line: "M8 3v3M16 3v3M9 15.5h6M12 12.5v6" },
  calculators: { soft: box(4, 2.5, 16, 19, 4.5), solid: `${box(7.5, 6, 9, 4, 1.3)}${[8.7, 12, 15.3].flatMap((x) => [14, 17.5].map((y) => dot(x, y, 1.2))).join("")}` },
  stopwatch: { soft: dot(12, 13.5, 8), line: "M12 13.5V9.5M9.5 2.8h5M18.3 6.3l1.2 1.2", solid: dot(12, 13.5, 1.5) },
  "text-to-voice": { solid: "M3 10.8A1.8 1.8 0 0 1 4.8 9h2.5l4-3.7a1.2 1.2 0 0 1 2 .9v11.6a1.2 1.2 0 0 1-2 .9l-4-3.7H4.8A1.8 1.8 0 0 1 3 13.2z", line: "M16.5 9.5a3.6 3.6 0 0 1 0 5", softLine: "M19 6.8a7.3 7.3 0 0 1 0 10.4" },
  "khmer-unicode-fixer": KHMER_TEXT,
  "date-time": CLOCK,
  productivity: { soft: dot(12, 12, 9.2), solid: "M13 5.5 7.3 12.7c-.3.4 0 .9.4.9h3.4l-.6 4.9 5.9-7.3c.3-.4 0-.9-.4-.9h-3.4z" },

  // Developer
  "json-formatter": { softLine: "M9 4H8.3a2.5 2.5 0 0 0-2.5 2.5v3A2.5 2.5 0 0 1 3.5 12a2.5 2.5 0 0 1 2.3 2.5v3A2.5 2.5 0 0 0 8.3 20H9M15 4h.7a2.5 2.5 0 0 1 2.5 2.5v3a2.5 2.5 0 0 0 2.3 2.5 2.5 2.5 0 0 0-2.3 2.5v3a2.5 2.5 0 0 1-2.5 2.5H15", solid: `${dot(12, 9.3, 1.5)}${dot(12, 14.7, 1.5)}` },
  "jwt-decoder": SHIELD,
  base64: { soft: box(2.5, 4, 19, 16, 4.5), line: "M8.5 8.7a2.2 2.2 0 0 0-2.2 2.2v2.2a2.2 2.2 0 0 0 4.4 0v-2.2a2.2 2.2 0 0 0-2.2-2.2zM14.3 10l2.2-1.3v6.6" },
  "url-encoder": { soft: box(3, 3.5, 18, 17, 4.5), solid: `${dot(8.7, 8.8, 1.8)}${dot(15.3, 15.2, 1.8)}`, line: "m15.7 8.3-7.4 7.4" },
  "regex-tester": { soft: box(3.5, 14.5, 6, 6, 2), line: "M15.5 3.5v10M11.2 6l8.6 5M19.8 6l-8.6 5" },
  "uuid-generator": { soft: box(2, 6, 20, 12, 4.5), solid: `${dot(7, 12, 1.7)}${dot(12, 12, 1.7)}${dot(17, 12, 1.7)}` },
  "unix-timestamp": CLOCK,
  "cron-explainer": { soft: dot(12, 12, 5.7), line: "M20.5 12a8.5 8.5 0 1 1-2.7-6.2M20.8 3v3.5h-3.5M12 9.5V12l1.8 1.2" },
  "hash-generator": { softLine: "M9.7 4 7.7 20M16.3 4l-2 16", line: "M4.5 9h15.5M4 15h15.5" },
  "password-generator": { solid: `${box(4, 10, 16, 11.5, 4)}${dot(12, 15.7, 1.9)}`, softLine: "M8 9.5V7.5a4 4 0 0 1 8 0v2" },
  "developer-tools": { soft: box(2.5, 4, 19, 16, 4.5), line: "m7 9 3 3-3 3M13 15h4" },
  "security-encoding": SHIELD,

  // Creator
  "create-post": { soft: box(3, 4, 15, 17, 4), line: "M7 9h4M20.8 7.2l-8.3 8.3-3.2.8.8-3.2 8.3-8.3a1.7 1.7 0 0 1 2.4 2.4z" },
  "script-generator": { soft: box(3, 9.5, 18, 11.5, 3.5), solid: "M3.3 8.3 19.3 4l.9 3.2-16 4.3z", line: "M7.5 14h9M7.5 17.3h5" },
  "hook-generator": { solid: dot(14, 4, 1.9), line: "M14 5v9.5a4.7 4.7 0 0 1-9.4 0V11.5l3 2.8", softLine: "M19.3 8.5v4.5M21.5 10.8h-4.5" },
  "content-ideas": { soft: "M12 2.5a7 7 0 0 0-4 12.7c.6.5 1 1.1 1 1.8h6c0-.7.4-1.3 1-1.8a7 7 0 0 0-4-12.7z", line: "M9.5 20.8h5M12 16.5v-4.5l-2.2-2M12 12l2.2-2" },
  "video-subtitle": { soft: box(2.5, 4, 19, 16, 4.5), line: "M6.5 12h7.5M17 12h.5M6.5 15.8h3M12.5 15.8h5" },
  "video-caption": { soft: "M7 3.5h10A4.5 4.5 0 0 1 21.5 8v4.5A4.5 4.5 0 0 1 17 17h-4.5L7.5 21v-4H7a4.5 4.5 0 0 1-4.5-4.5V8A4.5 4.5 0 0 1 7 3.5z", solid: PLAY(9.8, 10.2, 3.3) },
  "video-summary": { soft: box(3, 2.5, 18, 11, 3.5), solid: PLAY(10, 8, 2.8), line: "M4 17.3h16M4 21h9" },
  "video-content-pack": { soft: box(3.5, 8, 17, 13, 3.5), solid: box(2, 4, 20, 5.5, 2.2), line: "M9.5 13.8h5" },
  "facebook-to-tiktok": { line: "M9 5H7.8A2.3 2.3 0 0 0 5.5 7.3V18M3 11h5.2M17 16.5V5.5c.5 2.2 1.9 3.3 4 3.5", solid: dot(14.8, 16.8, 2.4) },
  "video-to-social": { soft: dot(6, 12, 4), solid: `${dot(18, 5.5, 2.8)}${dot(18, 18.5, 2.8)}${dot(6, 12, 1.7)}`, line: "m9.2 10.3 6-3.3M9.2 13.7l6 3.3" },
  "long-to-short": { soft: dot(6, 6.5, 3) + dot(6, 17.5, 3), line: `M8.3 8.7 20 18.5M8.3 15.3 20 5.5${dot(6, 6.5, 3)}${dot(6, 17.5, 3)}` },
  "khmer-grammar": { softLine: "M4 6h15M4 11.5h8M4 17h5", line: "m12.5 16.5 3 3 5.5-6.5" },
  "khmer-rewrite": { soft: dot(12, 12, 3.2), line: "M4.5 10a8 8 0 0 1 13.7-3.2L20 8.5M20 4v4.5h-4.5M19.5 14a8 8 0 0 1-13.7 3.2L4 15.5M4 20v-4.5h4.5" },
  "khmer-humanize": { soft: dot(12, 12, 9.2), solid: `${dot(8.7, 9.7, 1.5)}${dot(15.3, 9.7, 1.5)}`, line: "M7.8 14.2a4.9 4.9 0 0 0 8.4 0" },
  "latin-to-khmer": translator("latin", "khmer"),
  "khmer-to-latin": translator("khmer", "latin"),
  "khmer-to-english": translator("khmer", "english"),
  "latin-to-english": translator("latin", "english"),
  "english-to-latin": translator("english", "latin"),

  // Search destinations
  page: { soft: SHEET, solid: FOLD, line: "M8.8 12.5h6.4M8.8 16.5h4" },
};

/** Entries that share a picture with another entry. */
const ALIASES: Record<string, string> = {
  "khmer-calendar": "calendar",
  "chlatwork-link": "link",
  "expense-tracker": "expense",
  "lucky-draw": "draw",
  "room-13": "room",
  "kla-klok": "games",
  "qr-barcode": "qr",
  "khmer-tools": "khmer-unicode-fixer",
  scanners: "scan-qr",
  generators: "creator",
};

export function getIconGlyph(name: string): IconGlyph {
  return ICON_GLYPHS[ALIASES[name] ?? name] ?? ICON_GLYPHS.productivity!;
}
