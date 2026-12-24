/**
 * Reads every public page the way chat apps do (first HTML only, no scripts, their own user agents)
 * and checks the whole preview card, then fetches each picture it names.
 *
 *   npm run og:verify -- --base https://chlatwork.com
 */
import { SOCIAL_PAGE_PATHS } from "../app/data/social-pages.ts";

const at = process.argv.indexOf("--base");
const base = at < 0 ? "http://localhost:3001" : process.argv[at + 1].replace(/\/$/, "");
const AGENTS = {
  Facebook: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  Telegram: "TelegramBot (like TwitterBot)",
  LinkedIn: "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
  Discord: "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
  X: "Twitterbot/1.0",
};
const ONCE = ["description", "og:title", "og:description", "og:image", "og:image:secure_url", "og:image:type", "og:image:width", "og:image:height", "og:image:alt", "og:url", "og:type", "og:site_name", "og:locale", "twitter:card", "twitter:title", "twitter:description", "twitter:image", "twitter:image:alt"];
/** Kept private on purpose: their card may only use the site's own words. */
const PRIVATE = ["/i/check-token-123", "/prephub/shared/check-token-123"];

const problems = [];
const pictures = new Set();
const decode = (text) => text.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
const local = (url) => { const { pathname, search } = new URL(url); return base + pathname + search; };

async function check(path, language, agent) {
  const where = `${path} ${language} ${agent}`;
  const response = await fetch(`${base}${path}${language === "en" ? "?lang=en&utm_source=chat&token=private-value" : ""}`, { headers: { "user-agent": AGENTS[agent] }, redirect: "manual" });
  const hidden = PRIVATE.includes(path);
  if (response.status !== 200) { if (!hidden) problems.push(`${where}: answered ${response.status}`); if (!hidden) return; }
  const head = (await response.text()).split("</head>")[0];
  const found = {};
  for (const [, tag] of head.matchAll(/<meta ([^>]*)>/g)) {
    const name = tag.match(/(?:property|name)="([^"]*)"/)?.[1];
    if (name) (found[name] ??= []).push(decode(tag.match(/content="([^"]*)"/)?.[1] ?? ""));
  }
  for (const name of ONCE) {
    if (hidden && name === "og:url") { if (found[name]) problems.push(`${where}: a private address is repeated`); continue; }
    if (found[name]?.length !== 1) problems.push(`${where}: ${name} appears ${found[name]?.length ?? 0} times`);
    else if (!found[name][0].trim()) problems.push(`${where}: ${name} is empty`);
  }
  const value = (name) => found[name]?.[0] ?? "";
  const canonical = [...head.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((match) => decode(match[1]));
  if (canonical.length !== (hidden ? 0 : 1)) problems.push(`${where}: ${canonical.length} canonical links`);
  if ([...head.matchAll(/<title>/g)].length !== 1) problems.push(`${where}: title is missing or repeated`);
  for (const url of [value("og:image"), value("twitter:image"), ...(hidden ? [] : [value("og:url"), canonical[0] ?? ""])]) if (!url.startsWith("https://")) problems.push(`${where}: "${url}" is not a secure absolute address`);
  if (!hidden && canonical[0] !== value("og:url")) problems.push(`${where}: og:url and canonical differ`);
  if (value("twitter:card") !== "summary_large_image") problems.push(`${where}: small Twitter card`);
  if (value("og:locale") !== (language === "en" ? "en_US" : "km_KH")) problems.push(`${where}: og:locale is ${value("og:locale")}`);
  const card = Object.entries(found).filter(([name]) => /^(og|twitter):/.test(name)).flatMap(([, values]) => values).join(" ");
  if (/private-value|utm_source|check-token/.test(card + canonical.join(" "))) problems.push(`${where}: the card repeats a private part of the address`);
  if (value("og:image").startsWith("https://")) pictures.add(value("og:image"));
}

const jobs = [...SOCIAL_PAGE_PATHS, ...PRIVATE].flatMap((path) => ["km", "en"].flatMap((language) => Object.keys(AGENTS).map((agent) => [path, language, agent])));
const total = jobs.length;
const inTurn = (list, work) => Promise.all(Array.from({ length: 8 }, async () => { for (let job; (job = list.shift());) await work(job).catch((error) => problems.push(`${job}: ${error.message}`)); }));
await inTurn(jobs, (job) => check(...job));
const pictureCount = pictures.size;
await inTurn([...pictures], async (url) => {
  const response = await fetch(local(url));
  const size = (await response.arrayBuffer()).byteLength;
  if (response.status !== 200 || !/^image\/(jpeg|png|webp)/.test(response.headers.get("content-type") ?? "") || size < 5_000) problems.push(`${url}: ${response.status} ${response.headers.get("content-type")} ${size} bytes`);
});
console.log(`${total} page reads by ${Object.keys(AGENTS).length} crawlers, ${pictureCount} pictures, ${problems.length} problems.`);
for (const problem of problems.slice(0, 60)) console.error(problem);
process.exit(problems.length ? 1 : 0);
