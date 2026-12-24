import { XMLParser } from "fast-xml-parser";
import type {
  Article,
  CredentialKind,
  Metrics,
  Source,
  SourceKind,
} from "./contracts.ts";
import {
  articles,
  cleanImages,
  download,
  fetchPublic,
  html,
  Moved,
  publicUrl,
} from "./discover.ts";
import { Notice } from "./engine.ts";

type Credential = (name: CredentialKind) => string;
type Item = {
  title: unknown;
  url: unknown;
  content?: unknown;
  /** Milliseconds since the epoch, or zero when unknown. */
  date: number;
  images?: unknown[];
  publisher?: unknown;
  metrics?: Omit<Metrics, "at">;
};
const text = (value: unknown) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
/** A platform count, or undefined when it was not reported. */
const count = (value: unknown) => {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : undefined;
};
const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);

/** Normalize untrusted API output. Invalid entries are skipped one by one. */
export function normalize(items: Item[], source: Source, now = Date.now()) {
  const result: Article[] = [];
  for (const item of items) {
    try {
      const title = text(item.title).slice(0, 300);
      if (!title) continue;
      const url = publicUrl(String(item.url)).href;
      const metrics = Object.fromEntries(
        Object.entries(item.metrics || {}).filter(([, n]) => n !== undefined),
      );
      result.push({
        feed: source.url,
        url,
        title,
        content: text(item.content).slice(0, 5000),
        publisher: (text(item.publisher) || source.publisher).slice(0, 70),
        date: Number.isFinite(item.date) ? item.date : 0,
        images: cleanImages(item.images || [], url),
        category: source.category,
        score: 0,
        kind: source.kind,
        ...(Object.keys(metrics).length
          ? { metrics: { ...metrics, at: now } }
          : {}),
      });
    } catch {
      continue;
    }
  }
  return result;
}
async function api(
  url: string,
  options: { headers?: Record<string, string>; body?: string } = {},
) {
  const { bytes, type } = await download(new URL(url), 3000000, 250, options);
  if (!/json/i.test(type)) throw Error("Unexpected format");
  return JSON.parse(bytes.toString());
}

export function trends(xml: string, source: Source): Item[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("XML declarations denied");
  const doc = new XMLParser({
    parseTagValue: false,
    htmlEntities: true,
  }).parse(xml);
  const geo = new URL(source.url).searchParams.get("geo")!;
  return [doc.rss?.channel?.item ?? []].flat().map((item: any) => {
    const news = [item["ht:news_item"] ?? []].flat();
    // Credit the publisher behind the trend. A search page supports no facts.
    const lead = news.find((n: any) =>
      /^https:/.test(text(n["ht:news_item_url"])),
    );
    // The feed repeats one link for every entry, so identify each by its query.
    const url = new URL("https://trends.google.com/trends/explore");
    url.search = new URLSearchParams({ geo, q: text(item.title) }).toString();
    return {
      title: item.title,
      url: lead ? text(lead["ht:news_item_url"]) : url.href,
      publisher: lead?.["ht:news_item_source"],
      content: news
        .map((n: any) => text(n["ht:news_item_title"]))
        .filter(Boolean)
        .join(" · "),
      date: Date.parse(item.pubDate) || 0,
      metrics: {
        traffic: count(
          String(item["ht:approx_traffic"] ?? "").replace(/[^\d]/g, "") ||
            undefined,
        ),
      },
    };
  });
}
export function wikipedia(data: any, date: number): Item[] {
  return [data?.tfa, ...list(data?.mostread?.articles)]
    .filter((a) => a && a.titles?.normalized !== "Main Page")
    .slice(0, 25)
    .map((a) => ({
      title: a.titles?.normalized,
      url: a.content_urls?.desktop?.page,
      content: a.extract,
      date,
      images: [a.originalimage?.source],
      publisher: "Wikipedia",
      metrics: { views: count(a.views) },
    }));
}
export function hackerNews(items: any[]): Item[] {
  return items
    .filter((i) => i?.type === "story" && !i.dead && !i.deleted)
    .map((i) => ({
      title: i.title,
      url: i.url || "https://news.ycombinator.com/item?id=" + i.id,
      content: html(text(i.text)).text,
      date: Number(i.time) * 1000,
      metrics: { likes: count(i.score), comments: count(i.descendants) },
    }));
}
export function reddit(data: any): Item[] {
  return list(data?.data?.children)
    .map((c) => c?.data)
    .filter((p) => p && !p.over_18 && !p.stickied)
    .map((p) => ({
      title: p.title,
      url: "https://www.reddit.com" + p.permalink,
      content: p.selftext,
      date: Number(p.created_utc) * 1000,
      publisher: "Reddit r/" + p.subreddit,
      metrics: { likes: count(p.ups), comments: count(p.num_comments) },
    }));
}
export function youtube(data: any): Item[] {
  return list(data?.items).map((v) => ({
    title: v.snippet?.title,
    url: "https://www.youtube.com/watch?v=" + v.id,
    content: v.snippet?.description,
    date: Date.parse(v.snippet?.publishedAt) || 0,
    images: [v.snippet?.thumbnails?.high?.url],
    publisher: "YouTube · " + text(v.snippet?.channelTitle),
    metrics: {
      views: count(v.statistics?.viewCount),
      likes: count(v.statistics?.likeCount),
      comments: count(v.statistics?.commentCount),
    },
  }));
}
export function facebook(data: any): Item[] {
  return list(data?.data)
    .filter((p) => p?.message)
    .map((p) => ({
      title: text(p.message).slice(0, 200),
      url: p.permalink_url,
      content: p.message,
      date: Date.parse(p.created_time) || 0,
      images: [p.full_picture],
      metrics: {
        likes: count(p.reactions?.summary?.total_count),
        comments: count(p.comments?.summary?.total_count),
        shares: count(p.shares?.count),
      },
    }));
}
export function tiktok(data: any): Item[] {
  return list(data?.data?.videos).map((v) => ({
    title: v.title || v.video_description,
    url: v.share_url,
    content: v.video_description,
    date: Number(v.create_time) * 1000,
    images: [v.cover_image_url],
    metrics: {
      views: count(v.view_count),
      likes: count(v.like_count),
      comments: count(v.comment_count),
      shares: count(v.share_count),
    },
  }));
}
export function siteLinks(page: string, base: string): Item[] {
  const origin = new URL(base).origin;
  const seen = new Set<string>();
  return html(page)
    .links.flatMap(({ url, title }) => {
      try {
        const u = publicUrl(url, base);
        // Headlines are long. Navigation labels are not.
        if (
          u.origin !== origin ||
          u.pathname.length < 12 ||
          title.length < 25 ||
          seen.has(u.href)
        )
          return [];
        seen.add(u.href);
        return [{ title, url: u.href, date: 0 }];
      } catch {
        return [];
      }
    })
    .slice(0, 20);
}

let redditToken = { credential: "", value: "", expires: 0 };
async function redditLogin(credential: string) {
  if (
    redditToken.credential === credential &&
    redditToken.expires > Date.now() + 60000
  )
    return redditToken.value;
  const data = await api("https://www.reddit.com/api/v1/access_token", {
    headers: {
      authorization: "Basic " + Buffer.from(credential).toString("base64"),
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (typeof data.access_token !== "string") throw Error("Login failed");
  redditToken = {
    credential,
    value: data.access_token,
    expires: Date.now() + 1000 * (Number(data.expires_in) || 3600),
  };
  return redditToken.value;
}

/** One entry per source kind. Add a platform here and in sourcePatterns. */
const adapters: Record<
  SourceKind,
  (s: Source, key: Credential) => Promise<Article[]>
> = {
  rss: async (s) => articles((await fetchPublic(s.url, "rss")).toString(), s),
  website: async (s) =>
    normalize(
      siteLinks((await fetchPublic(s.url, "html")).toString(), s.url),
      s,
    ),
  trends: async (s) =>
    normalize(trends((await fetchPublic(s.url, "rss")).toString(), s), s),
  async wikipedia(s) {
    // Page views are published for complete days only.
    const at = new Date(Date.now() - 86400000);
    const day = at.toISOString().slice(0, 10);
    const data = await api(s.url + "/" + day.replaceAll("-", "/"));
    return normalize(wikipedia(data, Date.parse(day)), s);
  },
  async hackernews(s) {
    const ids = list(await api(s.url))
      .filter(Number.isInteger)
      .slice(0, 20);
    const items = [];
    for (const id of ids)
      items.push(
        await api(`https://hacker-news.firebaseio.com/v0/item/${id}.json`),
      );
    return normalize(hackerNews(items), s);
  },
  reddit: async (s, key) =>
    normalize(
      reddit(
        await api(s.url + "?limit=25&raw_json=1", {
          headers: {
            authorization: "Bearer " + (await redditLogin(key("reddit"))),
          },
        }),
      ),
      s,
    ),
  // Keys travel in headers so they never appear in a logged address.
  youtube: async (s, key) =>
    normalize(
      youtube(
        await api(s.url + "&part=snippet,statistics&maxResults=25", {
          headers: { "x-goog-api-key": key("youtube") },
        }),
      ),
      s,
    ),
  facebook: async (s, key) =>
    normalize(
      facebook(
        await api(
          s.url +
            "?limit=25&fields=message,permalink_url,created_time,full_picture,shares,reactions.summary(true).limit(0),comments.summary(true).limit(0)",
          { headers: { authorization: "Bearer " + key("facebook") } },
        ),
      ),
      s,
    ),
  tiktok: async (s, key) =>
    normalize(
      tiktok(
        await api(
          s.url +
            "?fields=title,video_description,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count",
          {
            headers: {
              authorization: "Bearer " + key("tiktok"),
              "content-type": "application/json",
            },
            body: '{"max_count":20}',
          },
        ),
      ),
      s,
    ),
};
export function discover(s: Source, key: Credential) {
  return adapters[s.kind || "rss"](s, key);
}

/** Find RSS or Atom feeds from an ordinary website address. */
export async function findFeeds(address: string) {
  const start = /^https?:\/\//i.test(address) ? address : "https://" + address;
  let u: URL;
  try {
    u = publicUrl(start.replace(/^http:/i, "https:"));
  } catch {
    throw new Notice("Enter a public website address.");
  }
  const probe = { publisher: "Probe", category: "Viral" } as Source;
  const valid = async (url: string) => {
    try {
      articles((await fetchPublic(url, "rss")).toString(), { ...probe, url });
      return true;
    } catch {
      return false;
    }
  };
  let page = "";
  for (let hop = 0; hop < 4 && !page; hop++) {
    try {
      page = (await fetchPublic(u.href, "html")).toString();
    } catch (e) {
      if (e instanceof Moved && hop < 3) {
        // Every hop goes through the same address, DNS and robots checks.
        try {
          const target = publicUrl(e.location, u.href);
          // The robots check runs first and may be what reported the new host.
          if (target.pathname === "/robots.txt") target.pathname = u.pathname;
          u = target;
        } catch {
          throw new Notice("This website redirects to an unsupported address.");
        }
      } else if (await valid(u.href))
        return [{ url: u.href, title: u.hostname }];
      else break;
    }
  }
  const declared = html(page, true).feeds;
  const candidates = declared.length
    ? declared
    : [
        ...(u.pathname === "/"
          ? []
          : ["/rss", "/feed"].map(
              (end) => u.pathname.replace(/\/$/, "") + end,
            )),
        "/feed",
        "/rss",
        "/rss.xml",
        "/atom.xml",
      ].map((url) => ({ url, title: "" }));
  const found = new Map<string, { url: string; title: string }>();
  for (const feed of candidates.slice(0, 6)) {
    try {
      const { href } = publicUrl(feed.url, u.href);
      if (!found.has(href) && (await valid(href)))
        found.set(href, { url: href, title: feed.title || u.hostname });
    } catch {
      continue;
    }
  }
  return [...found.values()];
}
