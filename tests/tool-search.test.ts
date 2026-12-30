import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadSourceData } from "./helpers/load-source-data.ts";
import { catalogPartForKey, translateMessage } from "../app/lib/i18n.ts";

const { buildAppCatalog } = loadSourceData("app/lib/app-catalog.ts");
const { filterTools, normalizeSearchText, rankSearch, searchTextMatches } = loadSourceData("app/lib/tool-search.ts");
const { ENABLED_TOOLS } = loadSourceData("app/lib/tool-registry.ts");
const { PRODUCTS } = loadSourceData("app/lib/product-domains.ts");
const { TOOL_TRANSLATIONS } = loadSourceData("app/composables/useLanguage.ts");
const { getIconGlyph } = loadSourceData("app/lib/icon-glyphs.ts");

test("Room 13 opens from the first homepage tools and loads analytics independently", () => {
  for (const locale of ["en", "km"] as const) {
    const room = catalog(locale).tools.slice(0, 12).find((tool: any) => tool.key === "room-13");
    assert.equal(room?.path, "/tools/room-13");
    assert.equal(room.name, locale === "km" ? "បន្ទប់ជួលលេខ ១៣" : "Room 13");
  }
  const page = readFileSync("app/pages/tools/room-13.vue", "utf8");
  assert.ok(page.includes('navigateTo("/games/room-13/index.html", { external: true'));
  const game = readFileSync("public/games/room-13/index.html", "utf8");
  assert.equal(game.split('src="/_vercel/insights/script.js"').length, 2);
});

function catalog(locale: "en" | "km", websiteEnabled = (_key: string) => true) {
  return buildAppCatalog({
    t: (key: string) => translateMessage(locale, key),
    localizeTool: (tool: any) => ({ ...tool, ...TOOL_TRANSLATIONS[locale][tool.key] }),
    websiteEnabled,
  });
}
function search(query: string, locale: "en" | "km" = "km", options = {}) {
  const { apps, tools } = catalog(locale);
  return rankSearch([...apps, ...tools].map((item: any) => item.search), query, options).map((item: any) => item.key);
}

test("every app is found by name in both interface languages", () => {
  const queries: Record<string, string> = {
    prephub: "app:prep", "prep hub": "app:prep", jekluy: "app:jekluy", "jek luy": "app:jekluy", "ចែកលុយ": "app:jekluy",
    creator: "app:creator", moment: "app:moment", moments: "app:moment", food: "app:food", "ម្ហូប": "app:food",
    tasks: "app:tasks", "កិច្ចការ": "app:tasks", expense: "app:expense", "ចំណាយ": "app:expense",
    "lucky draw": "app:draw", games: "app:games", "khmer calendar": "app:calendar", "ប្រតិទិន": "app:calendar", link: "app:link",
  };
  for (const locale of ["en", "km"] as const) {
    for (const [query, expected] of Object.entries(queries)) assert.equal(search(query, locale)[0], expected, `${locale}: ${query}`);
  }
});

test("tools are found from natural words and small spelling mistakes", () => {
  const queries: Record<string, string> = {
    comprss: "image-compress", "compress image": "image-compress", "wifi qr": "wifi-qr", "wi-fi": "wifi-qr", expence: "app:expense",
    "khmer calender": "app:calendar", passwrod: "password-generator", "jpg to pdf": "image-to-pdf", "merge pdf": "merge-pdf",
    tts: "text-to-voice", "បង្រួមរូបភាព": "image-compress", "ពាក្យសម្ងាត់": "password-generator", jsn: "json-formatter",
  };
  for (const [query, expected] of Object.entries(queries)) assert.equal(search(query)[0], expected, query);
  assert.ok(search("qrr").includes("qr"));
  assert.deepEqual(search("zzzzzz"), []);
  assert.deepEqual(search("   "), []);
});

test("Khmer vowels and subscripts are kept, and invisible word breaks are ignored", () => {
  assert.equal(normalizeSearchText("បង្រួមរូបភាព"), "បង្រួមរូបភាព");
  assert.equal(normalizeSearchText("ម្ហូប\u200bអាហារ"), "ម្ហូបអាហារ");
  assert.equal(normalizeSearchText("  Café—QR "), "cafe qr");
  // Only the vowel differs, so matching these would send people to the wrong thing.
  assert.equal(searchTextMatches("ការ", "ការី"), false);
  assert.equal(searchTextMatches("កូន", "កាន"), false);
});

test("recent use breaks ties but never beats a clearly better match", () => {
  const plain = search("pdf");
  const recent = plain.at(-1)!;
  assert.ok(search("pdf", "km", { recentKeys: [recent] }).indexOf(recent) < plain.indexOf(recent));
  assert.equal(search("json", "en", { recentKeys: ["base64"] })[0], "json-formatter");
});

test("the tools page search tolerates a misspelling only when nothing matches", () => {
  assert.deepEqual(filterTools(ENABLED_TOOLS, "comprss").map((tool: any) => tool.key), ["image-compress"]);
  assert.equal(filterTools(ENABLED_TOOLS, "").length, ENABLED_TOOLS.length);
  assert.ok(filterTools(ENABLED_TOOLS, "pdf").length > 5);
});

test("the catalogue lists each destination once and respects feature switches", () => {
  const { apps, tools } = catalog("km");
  assert.equal(apps.length, Object.keys(PRODUCTS).length);
  const paths = [...apps, ...tools].map((item: any) => item.path);
  assert.equal(new Set(paths).size, paths.length);
  // Nothing may disappear from discovery because it is now listed as an app.
  for (const tool of ENABLED_TOOLS) assert.ok(paths.includes(tool.route), tool.key);
  const limited = catalog("km", (key) => key !== "expense-tracker" && key !== "qr");
  assert.ok(![...limited.apps, ...limited.tools].some((item: any) => ["app:expense", "qr"].includes(item.key)));
});

test("apps have a description in both languages and everything has its own icon", () => {
  const fallback = getIconGlyph("does-not-exist");
  for (const locale of ["en", "km"] as const) {
    const { apps, tools } = catalog(locale);
    for (const item of [...apps, ...tools]) {
      assert.doesNotMatch(item.description, /^shared\.|^catalog\./, item.key);
      assert.doesNotMatch(item.name, /^ChlatWork /, item.key);
      if (locale === "km" && item.kind === "app") assert.match(item.description, /[\u1780-\u17ff]/u, item.key);
      assert.notEqual(getIconGlyph(item.icon), fallback, `${item.key} icon`);
      assert.equal(catalogPartForKey(`shared.apps.${item.icon}_description`), "core");
    }
  }
});
