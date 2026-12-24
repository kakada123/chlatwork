import { PRODUCTS, type Product } from "~/lib/product-domains";
import { ENABLED_TOOLS } from "~/lib/tool-registry";
import { TOOL_SEARCH_ALIASES, type SearchDocument } from "~/lib/tool-search";

/** Apps an administrator can switch off use the same feature key as their original tool. */
export const PRODUCT_FEATURE_KEYS: Partial<Record<Product, string>> = {
  link: "chlatwork-link",
  expense: "expense-tracker",
  draw: "lucky-draw",
  games: "kla-klok",
  calendar: "khmer-calendar",
};

/** Everyday apps first; the order is the same on the homepage, in the launcher and in search. */
const APP_ORDER: readonly Product[] = [
  "expense", "tasks", "jekluy", "food", "calendar", "creator", "prep", "moment", "link", "draw", "games",
];

/** Words people type for an app, in both languages. Search-only: nothing here is shown. */
const APP_SEARCH_WORDS: Record<Product, string[]> = {
  tasks: ["កិច្ចការ", "ការងារ", "todo", "to do", "work log", "achievements", "mbo", "follow up"],
  prep: ["prep hub", "ប្រជុំ", "រៀបចំការប្រជុំ", "preparation", "research", "meeting", "checklist"],
  creator: ["បង្កើតមាតិកា", "ai", "content", "post", "caption", "script", "subtitle", "hook", "video"],
  link: ["តំណភ្ជាប់", "link in bio", "bio", "profile"],
  moment: ["moment", "អនុស្សាវរីយ៍", "ខួបកំណើត", "birthday", "love", "anniversary", "greeting", "surprise", "photos"],
  expense: ["expenses", "ចំណាយ", "ថវិកា", "លុយ", "budget", "money", "spending"],
  draw: ["ឆ្នោត", "រង្វាន់", "random winner", "raffle", "wheel", "giveaway"],
  games: ["ហ្គេម", "ខ្លាឃ្លោក", "kla klok", "khla khlok", "game", "dice"],
  jekluy: ["jek luy", "jekluy", "ចែកលុយ", "split bill", "share bill", "payback", "group trip"],
  food: ["ម្ហូប", "បាយ", "ញ៉ាំអី", "eat", "restaurant", "recipe", "lunch", "dinner"],
  calendar: ["ប្រតិទិនខ្មែរ", "ចន្ទគតិ", "បុណ្យ", "ថ្ងៃឈប់សម្រាក", "ថ្ងៃសីល", "holiday", "lunar", "date"],
};

export type CatalogItem = {
  /** Apps are namespaced so a saved tool key can never be mistaken for an app. */
  key: string;
  kind: "app" | "tool";
  icon: string;
  name: string;
  description: string;
  path: string;
  /** Registry key used for saving and usage history. Apps without one cannot be saved. */
  toolKey?: string;
  search: SearchDocument;
};

type Translate = (key: string) => string;
type ToolLike = { key: string; name: string; description: string; route: string };

const appToolKeys = new Set(Object.values(PRODUCT_FEATURE_KEYS));

export function buildAppCatalog({ t, localizeTool, websiteEnabled }: {
  t: Translate;
  localizeTool: <T extends ToolLike & { category: (typeof ENABLED_TOOLS)[number]["category"] }>(tool: T) => T;
  websiteEnabled: (key: string) => boolean;
}) {
  const apps: CatalogItem[] = APP_ORDER
    .filter((product) => !PRODUCT_FEATURE_KEYS[product] || websiteEnabled(PRODUCT_FEATURE_KEYS[product]!))
    .map((product) => {
      const { nameKey, entry, name: englishName, nameKm } = PRODUCTS[product];
      const key = `app:${product}`;
      // Every app sits under the ChlatWork heading, so repeating the brand would only hide the name.
      const name = t(nameKey).replace(/^ChlatWork\s+/, "");
      return {
        key,
        kind: "app",
        icon: product,
        name,
        description: t(`shared.apps.${product}_description`),
        path: entry,
        toolKey: PRODUCT_FEATURE_KEYS[product],
        search: {
          key,
          names: [name, englishName.replace(/^ChlatWork\s+/, ""), nameKm.replace(/^ChlatWork\s+/, "")],
          keywords: [product, ...APP_SEARCH_WORDS[product]],
          boost: 3,
        },
      };
    });

  const tools: CatalogItem[] = ENABLED_TOOLS
    // These open as full apps, so listing them twice would only add choices.
    .filter((tool) => websiteEnabled(tool.key) && !appToolKeys.has(tool.key))
    .map((tool) => {
      const localized = localizeTool(tool);
      return {
        key: tool.key,
        kind: "tool",
        icon: tool.key,
        name: localized.name,
        description: localized.description,
        path: tool.route,
        toolKey: tool.key,
        search: {
          key: tool.key,
          names: [...new Set([localized.name, tool.name])],
          keywords: TOOL_SEARCH_ALIASES[tool.key] ?? [],
        },
      };
    });

  return { apps, tools };
}

/** Shown before someone has saved or opened anything, and to fill a short list. */
export const DEFAULT_TOOL_KEYS = [
  "expense-tracker", "image-compress", "qr", "image-to-pdf", "text-to-voice", "khmer-unicode-fixer",
  "khmer-calendar", "payback-calculator", "merge-pdf", "wifi-qr", "calculator", "password-generator",
] as const;
