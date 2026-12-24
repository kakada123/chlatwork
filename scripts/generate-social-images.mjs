/**
 * Draws the 1200×630 picture that chat apps show for every public page, in English and Khmer.
 * The words come from the page itself and the robot from the app's own drawings, so a card cannot drift from its page.
 *
 *   npm run og:generate                     redraw what changed (needs the site running, by default on localhost:3001)
 *   npm run og:check                        fail when a picture is missing or out of date
 *   ... -- --base http://localhost:3000     read the pages from another address
 *   ... -- --only /tools/qr,/jekluy         limit to some pages
 *   ... -- --force                          redraw everything
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { SOCIAL_IMAGES } from "../app/data/social-images.ts";
import { SOCIAL_PAGE_PATHS, socialRobot } from "../app/data/social-pages.ts";
import { SOCIAL_FALLBACK, SOCIAL_IMAGE, socialImageFile } from "../app/lib/social-preview.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const option = (name) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? undefined : process.argv[at + 1]; };
const has = (name) => process.argv.includes(`--${name}`);
const base = option("base") ?? "http://localhost:3001";
const only = option("only")?.split(",");
const LANGUAGES = ["en", "km"];
const QUALITY = 90;

/** These pages greet the reader with a question or a slogan; their title says more in a chat. */
const TITLE_PAGES = new Set(["/", "/creator", "/link", "/food", "/pricing", "/services/invoice-generator", "/moments/create", "/dont-get-mad"]);

const read = (path) => readFileSync(join(root, path));
const decode = (text = "") => text.replace(/<!--.*?-->|<[^>]+>/gs, " ")
  .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16))).replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(+code))
  .replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&nbsp;", " ").replaceAll("&amp;", "&")
  .replace(/\p{Extended_Pictographic}\uFE0F?/gu, "").replace(/\s+/g, " ").trim();
const withoutBrand = (title) => title.replace(/^ChlatWork\s*(?:-|—|–)\s*/u, "").replace(/\s*(?:\||-|—|–)\s*ChlatWork(?: Creator| Moments)?$/u, "");

async function pageWords(path, language) {
  if (path === SOCIAL_FALLBACK || path === "/m") {
    const { translateMessage } = await import("../app/lib/i18n.ts");
    const say = (key) => decode(translateMessage(language, key));
    return path === "/m"
      ? { title: say("products.moments.copy.public_page.og_waiting"), description: say("products.moments.copy.public_page.og_description") }
      : { title: "ChlatWork", description: say("catalog.shell.meta_description") };
  }
  const ask = () => fetch(`${base}${path}?lang=${language}`, { redirect: "manual" });
  let response = await ask();
  // A development site can still be compiling the page, or its API can be catching its breath.
  for (let tries = 0; response.status === 503 && tries < 15; tries++) { await new Promise((next) => setTimeout(next, 5000)); response = await ask(); }
  if (response.status !== 200) throw new Error(`${path} answered ${response.status}`);
  const html = await response.text();
  const heading = decode(html.match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1]);
  const title = withoutBrand(decode(html.match(/<title>(.*?)<\/title>/s)?.[1]));
  const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1]);
  if (!title || !description) throw new Error(`${path} has no title or description in its HTML`);
  return { title: TITLE_PAGES.has(path) || !heading ? title : heading, description };
}

const chlat = join(root, "app/lib/chlat");
const drawing = createHash("sha256");
for (const file of readdirSync(chlat, { recursive: true }).filter((name) => name.endsWith(".ts")).sort()) drawing.update(readFileSync(join(chlat, file)));
for (const file of ["scripts/social-images/card.ts", "scripts/social-images/card.html", "public/logo-light.svg"]) drawing.update(read(file));
const look = drawing.update(String(QUALITY)).digest("hex");
const versionOf = (card) => createHash("sha256").update(look + JSON.stringify(card)).digest("hex").slice(0, 10);

const keys = [SOCIAL_FALLBACK, "/m", ...SOCIAL_PAGE_PATHS];
if (only?.some((key) => !keys.includes(key))) throw new Error(`Unknown page in --only. Pages: ${keys.join(" ")}`);
const wanted = keys.filter((key) => !only || only.includes(key)).flatMap((key) => LANGUAGES.map((language) => ({ key, language })));

const jobs = [...wanted];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let job; (job = jobs.shift());) {
    job.card = { ...await pageWords(job.key, job.language), robot: job.key === SOCIAL_FALLBACK ? "welcome" : socialRobot(job.key), language: job.language };
    job.version = versionOf(job.card);
    job.file = join(root, "public", socialImageFile(job.key, job.language));
  }
}));
const stale = wanted.filter((job) => has("force") || SOCIAL_IMAGES[job.key]?.[job.language] !== job.version || !existsSync(job.file));

if (has("check")) {
  for (const job of stale) console.error(`Out of date: ${job.key} (${job.language})`);
  console.log(`${wanted.length - stale.length} of ${wanted.length} preview images are up to date.`);
  process.exit(stale.length ? 1 : 0);
}

const bundle = await build({ entryPoints: [join(root, "scripts/social-images/card.ts")], bundle: true, write: false, format: "iife", target: "es2022", alias: { "~": join(root, "app") } });
const data = (path, type) => `data:${type};base64,${read(path).toString("base64")}`;
const page = read("scripts/social-images/card.html").toString()
  .replace(/%font:([\w-]+)%/g, (_, name) => data(`app/assets/fonts/${name}.woff2`, "font/woff2"))
  .replace("%logo%", read("public/logo-light.svg").toString().replace(/fill="#[\da-f]{3,6}"/gi, 'fill="#000"'));

const versions = structuredClone(SOCIAL_IMAGES);
const problems = [];
if (stale.length) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const queue = [...stale];
  await Promise.all(Array.from({ length: 4 }, async () => {
    const tab = await browser.newPage({ viewport: { width: SOCIAL_IMAGE.width, height: SOCIAL_IMAGE.height } });
    for (let job; (job = queue.shift());) {
      await tab.setContent(page);
      await tab.addScriptTag({ content: bundle.outputFiles[0].text });
      const found = await tab.evaluate((card) => window.renderCard(card), job.card);
      if (found.length) problems.push(`${job.key} (${job.language}): ${found.join(", ")}`);
      mkdirSync(dirname(job.file), { recursive: true });
      await tab.screenshot({ path: job.file, type: "jpeg", quality: QUALITY });
      (versions[job.key] ??= {})[job.language] = job.version;
    }
  }));
  await browser.close();
}

if (!only) {
  // Pictures of pages that no longer exist would otherwise ship forever.
  for (const key of Object.keys(versions).filter((key) => !keys.includes(key))) {
    for (const language of LANGUAGES) rmSync(join(root, "public", socialImageFile(key, language)), { force: true });
    delete versions[key];
  }
}
const manifest = Object.fromEntries(Object.entries(versions).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, value]) => [key, { en: value.en, km: value.km }]));
writeFileSync(join(root, "app/data/social-images.ts"), `// Written by \`npm run og:generate\`. Do not edit by hand.\nexport const SOCIAL_IMAGES: Record<string, { en?: string; km?: string }> = ${JSON.stringify(manifest, null, 2)};\n`);
// A page to look over every card at once, and the list of which page uses which picture.
const rows = keys.filter((key) => versions[key]).map((key) => ({ key, name: key === SOCIAL_FALLBACK ? "any other page" : key === "/m" ? "/m/… and /i/… (shared Moments)" : key, robot: key === SOCIAL_FALLBACK ? "welcome" : socialRobot(key) }));
const reports = join(root, "docs/social-previews");
mkdirSync(reports, { recursive: true });
writeFileSync(join(reports, "routes.md"), `# Page to preview image\n\nWritten by \`npm run og:generate\`.\n\n| Page | Robot | English | Khmer |\n| --- | --- | --- | --- |\n${rows.map(({ key, name, robot }) => `| \`${name}\` | ${robot} | \`${socialImageFile(key, "en")}\` | \`${socialImageFile(key, "km")}\` |`).join("\n")}\n`);
writeFileSync(join(reports, "gallery.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><title>ChlatWork share previews</title><style>body{margin:2rem;font:16px system-ui;background:#f0f1f3}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(34rem,1fr));gap:1.5rem}figure{margin:0}div{display:flex;gap:.5rem}img{width:50%;aspect-ratio:1200/630;border-radius:.5rem}figcaption{margin-bottom:.4rem;font-weight:600}</style><h1>Share previews</h1><main>${rows.map(({ key, name }) => `<figure><figcaption>${name}</figcaption><div>${LANGUAGES.map((language) => `<img loading="lazy" alt="${name} (${language})" src="../../public${socialImageFile(key, language)}">`).join("")}</div></figure>`).join("")}</main></html>\n`);
console.log(`${stale.length} drawn, ${wanted.length - stale.length} unchanged, ${wanted.length} in total.`);
if (problems.length) { console.error(`Outside the safe area:\n${problems.join("\n")}`); process.exit(1); }
