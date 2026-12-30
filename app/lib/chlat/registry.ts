import type { Scene } from "./act";

type Pack = "money" | "codes" | "documents" | "everyday" | "developer" | "creator" | "journey" | "seasons";

/** Scenes load by pack, and only once one of their characters is about to be seen. */
const PACKS: Record<Pack, () => Promise<{ default: Record<string, Scene> }>> = {
  money: () => import("./scenes/money"),
  codes: () => import("./scenes/codes"),
  documents: () => import("./scenes/documents"),
  everyday: () => import("./scenes/everyday"),
  developer: () => import("./scenes/developer"),
  creator: () => import("./scenes/creator"),
  journey: () => import("./scenes/journey"),
  seasons: () => import("./scenes/seasons"),
};

const KEYS: Record<Pack, readonly string[]> = {
  money: ["jekluy", "payback-calculator", "expense-tracker", "invoice-to-pdf"],
  codes: ["scan-qr", "qr", "barcode", "scan-barcode", "wifi-qr"],
  documents: ["image-compress", "image-to-pdf", "pdf-to-jpg", "merge-pdf", "split-pdf", "compress-pdf", "remove-pdf-pages", "reorder-pdf-pages", "html-to-pdf", "text-to-pdf"],
  everyday: ["khmer-calendar", "youtube-downloader", "chlatwork-link", "text-to-voice", "khmer-unicode-fixer", "calculator", "stopwatch", "lucky-draw", "kla-klok", "room-13", "tasks", "prep", "moment", "food", "creator"],
  developer: ["json-formatter", "jwt-decoder", "base64", "url-encoder", "regex-tester", "uuid-generator", "unix-timestamp", "cron-explainer", "hash-generator", "password-generator"],
  creator: ["create-post", "script-generator", "hook-generator", "content-ideas", "video-subtitle", "video-caption", "video-summary", "video-content-pack", "facebook-to-tiktok", "video-to-social", "long-to-short", "khmer-grammar", "khmer-rewrite", "latin-to-khmer", "khmer-to-latin", "khmer-to-english", "latin-to-english", "english-to-latin", "khmer-humanize"],
  // Homepage chapters, not tools.
  journey: ["arrive", "welcome", "toolbox", "money-rain", "studio", "coffee"],
  // The calendar's robot, dressed for the chosen day.
  seasons: ["season-day", "season-holy", "season-khmer-new-year", "season-christmas", "season-new-year", "season-water-festival", "season-pchum-ben", "season-love", "season-remembrance", "season-national", "season-lantern"],
};

/** Apps that open an existing tool share its character. */
const SAME_AS: Record<string, string> = {
  expense: "expense-tracker", draw: "lucky-draw", games: "kla-klok", calendar: "khmer-calendar", link: "chlatwork-link",
};

const PACK_OF = new Map(Object.entries(KEYS).flatMap(([pack, keys]) => keys.map((key) => [key, pack as Pack] as const)));

export const CHLAT_KEYS = [...PACK_OF.keys()];
export const CHLAT_TOOL_KEYS = CHLAT_KEYS.filter((key) => !["journey", "seasons"].includes(PACK_OF.get(key)!));
export const chlatKey = (name: string) => SAME_AS[name] ?? name;
export const hasChlatScene = (name: string) => PACK_OF.has(chlatKey(name));

export async function loadChlatScene(name: string): Promise<Scene | null> {
  const key = chlatKey(name);
  const pack = PACK_OF.get(key);
  return pack ? (await PACKS[pack]()).default[key] ?? null : null;
}
