import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { setTimeout as sleep } from "node:timers/promises";
import ip from "ipaddr.js";
import { XMLParser } from "fast-xml-parser";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import type { Article, Source } from "./contracts.ts";

export function publicUrl(value: string, base?: string) {
  const u = new URL(value, base);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !u.hostname.includes(".") ||
    u.href.length > 1500 ||
    u.hostname.endsWith(".") ||
    ip.isValid(u.hostname) ||
    /\.(local|internal|localhost)$/.test(u.hostname)
  )
    throw Error("Unsafe URL");
  u.hash = "";
  return u;
}
export function external(ipAddress: string) {
  const parsed = ip.parse(ipAddress);
  return (
    parsed.range() === "unicast" &&
    (parsed.kind() === "ipv4" || /^[23]/i.test(ipAddress))
  );
}
/** A redirect the caller may validate and follow explicitly. */
export class Moved extends Error {
  location: string;
  constructor(location: string) {
    super("Source moved");
    this.location = location;
  }
}
type Request = {
  headers?: Record<string, string>;
  /** Sends a POST request. */
  body?: string;
};
/**
 * RFC 9309 treats an unavailable robots file as no rules. File storage such as
 * S3 answers 403 for a missing file while its public images stay readable.
 */
export function noRules(path: string, status?: number) {
  return path === "/robots.txt" && [403, 404, 410].includes(status || 0);
}
const next = new Map<string, number>();
export async function download(
  u: URL,
  max: number,
  delay = 1500,
  { headers, body }: Request = {},
) {
  const start = Math.max(Date.now(), next.get(u.host) || 0);
  if (start - Date.now() > 60000) throw Error("Host throttled");
  next.set(u.host, start + delay);
  await sleep(start - Date.now());
  const records = await lookup(u.hostname, { all: true });
  if (!records.length || records.some((r) => !external(r.address)))
    throw Error("Non-public destination");
  const { address, family } = records[0];
  return new Promise<{ bytes: Buffer; type: string }>((resolve, reject) => {
    // Pin the validated address while retaining the original TLS hostname.
    const req = request(
      u,
      {
        method: body === undefined ? "GET" : "POST",
        agent: false,
        family,
        lookup: (_h, _o, cb) => cb(null, address, family),
        headers: {
          "user-agent": "ChlatWorkNews/1.0",
          "accept-encoding": "identity",
          ...headers,
        },
        signal: AbortSignal.timeout(12000),
      },
      (res) => {
        const status = res.statusCode;
        const absent = noRules(u.pathname, status);
        if (status === 429 || status === 503) {
          const after = res.headers["retry-after"] || "900";
          next.set(
            u.host,
            Math.max(
              Date.now() + 900000,
              Number.isFinite(+after)
                ? Date.now() + 1000 * Number(after)
                : Date.parse(after) || 0,
            ),
          );
        }
        if (status !== 200 && !absent) {
          res.destroy();
          reject(
            status && status > 300 && status < 309 && res.headers.location
              ? new Moved(res.headers.location)
              : Error("Source unavailable"),
          );
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("error", reject);
        res.on("data", (b: Buffer) => {
          size += b.length;
          if (size > max) res.destroy(Error("Too large"));
          else chunks.push(b);
        });
        res.on("end", () =>
          resolve({
            bytes: absent ? Buffer.alloc(0) : Buffer.concat(chunks),
            type: res.headers["content-type"]?.split(";")[0] || "",
          }),
        );
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}
export function policy(raw: string, u: URL) {
  let agents: string[] = [],
    rules = false,
    delay = 1500,
    allowed = true;
  for (const line of raw.split(/\r?\n/)) {
    const pair = line.split("#")[0].match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!pair) continue;
    const [, key, v] = pair;
    if (key.toLowerCase() === "user-agent") {
      if (rules) agents = [];
      agents.push(v.toLowerCase());
      rules = false;
      continue;
    }
    rules = true;
    if (!agents.some((x) => x === "*" || "chlatworknews".includes(x))) continue;
    if (key.toLowerCase() === "crawl-delay" && Number(v) > 0)
      delay = Math.max(delay, Math.ceil(Number(v) * 1000));
    // Conservatively honor any matching disallow, including wildcard groups.
    if (key.toLowerCase() === "disallow" && v) {
      const path = decodeURI(u.pathname + u.search);
      let rest = path;
      const parts = decodeURI(v.replace(/\$$/, "")).split("*");
      let matches = path.startsWith(parts[0]);
      for (const part of parts) {
        const i = rest.indexOf(part);
        if (i < 0) {
          matches = false;
          break;
        }
        rest = rest.slice(i + part.length);
      }
      if (matches && (!v.endsWith("$") || path.endsWith(parts.at(-1)!)))
        allowed = false;
    }
  }
  return { allowed, delay };
}
const robots = new Map<string, Promise<{ text: string; expires: number }>>();
async function loadRules(u: URL) {
  const { bytes } = await download(new URL("/robots.txt", u), 512000);
  const text = bytes.toString();
  if (/<html|<!doctype/i.test(text)) throw Error("Invalid robots file");
  const { delay } = policy(text, u);
  next.set(u.host, Date.now() + delay);
  return { text, expires: Date.now() + 3600000 };
}
export async function fetchPublic(url: string, kind: "rss" | "html" | "image") {
  const u = publicUrl(url);
  const current = robots.get(u.host);
  if (!current || (await current).expires < Date.now()) {
    robots.set(
      u.host,
      loadRules(u).catch((error) => {
        robots.delete(u.host);
        throw error;
      }),
    );
  }
  const entry = await robots.get(u.host)!;
  const { allowed, delay } = policy(entry.text, u);
  if (!allowed || delay > 60000) throw Error("Robots restriction");

  const data = await download(
    u,
    { image: 5000000, html: 3000000, rss: 1500000 }[kind],
    delay,
  );
  if (kind === "image") {
    const b = data.bytes;
    if (!(
      (data.type === "image/jpeg" && b.readUIntBE(0, 3) === 0xffd8ff) ||
      (data.type === "image/png" &&
        b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
    ))
      throw Error("Invalid image");
  } else if (
    kind === "html"
      ? !/^text\/html$/i.test(data.type)
      : !/(xml|rss|atom|text\/plain)/i.test(data.type)
  )
    throw Error("Unexpected format");
  return data.bytes;
}
function textOf(node: DefaultTreeAdapterTypes.Node): string {
  if (node.nodeName === "#text" && "value" in node) return node.value;
  return "childNodes" in node && !["script", "style"].includes(node.nodeName)
    ? node.childNodes.map(textOf).join(" ").replace(/\s+/g, " ").trim()
    : "";
}
export function html(value: string, metadataOnly = false) {
  let text = "",
    images: string[] = [],
    summary = "",
    date = 0;
  const feeds: { url: string; title: string }[] = [],
    links: { url: string; title: string }[] = [];
  const stack: DefaultTreeAdapterTypes.Node[] = [parseFragment(value)];
  while (stack.length) {
    const n = stack.pop()!;
    if ("tagName" in n) {
      if (["script", "style", "template", "noscript"].includes(n.tagName))
        continue;
      const a = Object.fromEntries(n.attrs.map((x) => [x.name, x.value]));
      if (n.tagName === "meta") {
        if (a.property === "og:image") images.push(a.content);
        if (a.property === "og:description" || a.name === "description")
          summary = a.content;
        if (a.property === "article:published_time")
          date = Date.parse(a.content) || 0;
      }
      if (
        n.tagName === "link" &&
        a.href &&
        /(^|\s)alternate(\s|$)/i.test(a.rel || "") &&
        /^application\/(rss|atom)\+xml/i.test(a.type || "")
      )
        feeds.push({ url: a.href, title: (a.title || "").slice(0, 100) });
      if (n.tagName === "a" && a.href)
        links.push({ url: a.href, title: textOf(n) });
      if (!metadataOnly && n.tagName === "img" && a.src) images.push(a.src);
    }
    if (n.nodeName === "#text" && "value" in n) text += " " + n.value;
    if ("childNodes" in n)
      for (let i = n.childNodes.length - 1; i >= 0; i--)
        stack.push(n.childNodes[i]);
  }
  return {
    text: text.replace(/\s+/g, " ").trim(),
    images,
    summary,
    date,
    feeds,
    links,
  };
}
export function cleanImages(list: unknown[], base: string) {
  const urls = new Set<string>();
  for (const v of list)
    if (typeof v === "string" && v)
      try {
        urls.add(publicUrl(v, base).href);
      } catch {}
  return [...urls].slice(0, 5);
}
export function articles(xml: string, source: Source, now = Date.now()) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("XML declarations denied");
  const doc = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@",
    parseTagValue: false,
    processEntities: false,
  }).parse(xml);
  const entries =
    doc.rss?.channel?.item ?? doc.feed?.entry ?? doc["rdf:RDF"]?.item;
  if (!entries) throw Error("No articles");
  const result: Article[] = [];
  for (const item of [entries].flat().slice(0, 20)) {
    try {
      const link = [item.link]
        .flat()
        .find((x) => !x?.["@rel"] || x["@rel"] === "alternate");
      const u = publicUrl(
        link?.["@href"] || link?.["#text"] || link,
        source.url,
      );
      if (
        !link ||
        (typeof link !== "string" && !link["@href"] && !link["#text"])
      )
        continue;
      for (const k of [...u.searchParams.keys()])
        if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
      const field = (x: any) => String(x?.["#text"] ?? x ?? "");
      const title = html(field(item.title)).text.slice(0, 300);
      if (!title) continue;
      const date =
        Date.parse(item.pubDate || item.published || item.updated) || 0;
      const info = html(
        field(
          item["content:encoded"] ||
            item.description ||
            item.summary ||
            item.content,
        ),
      );
      const enclosure = [
        item.enclosure,
        item["media:content"],
        item["media:thumbnail"],
        item["media:group"]?.["media:content"],
      ]
        .flat()
        .map((x) => x?.["@url"]);
      const images = cleanImages([...enclosure, ...info.images], u.href);
      result.push({
        feed: source.url,
        url: u.href,
        publisher: source.publisher,
        title,
        date,
        category: source.category,
        content: info.text.slice(0, 5000),
        images,
        // The engine scores items after it knows the configured weights.
        score: 0,
        kind: source.kind,
        ...(Number(item.comments ?? item["slash:comments"]) > 0
          ? {
              metrics: {
                comments: Number(item.comments ?? item["slash:comments"]),
                at: now,
              },
            }
          : {}),
      });
    } catch {
      continue;
    }
  }
  return result;
}
export async function enrich(a: Article) {
  if (a.images.length && a.content.length >= 100) return a;
  try {
    const metadata = html((await fetchPublic(a.url, "html")).toString(), true);
    a.images = cleanImages(
      [...a.images, ...metadata.images.slice(0, 1)],
      a.url,
    );
    // Trends arrive with headlines only, so add what the lead article says.
    if (!a.content || a.kind === "trends")
      a.content = [a.content, metadata.summary]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 5000);
    if (!a.date) a.date = metadata.date;
  } catch {
    /* RSS remains usable when the publisher forbids page retrieval. */
  }
  return a;
}
