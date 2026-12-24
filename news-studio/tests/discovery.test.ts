import { test } from "node:test";
import assert from "node:assert/strict";
import {
  facebook,
  hackerNews,
  normalize,
  reddit,
  siteLinks,
  tiktok,
  trends,
  wikipedia,
  youtube,
} from "../src/adapters.ts";
import { source as sourceSchema, type Source } from "../src/contracts.ts";
import { html, noRules } from "../src/discover.ts";
import { caption, fingerprint, risks } from "../src/engine.ts";
import { parseCredential } from "../src/import-value.ts";
import { instant, isOpen, nextOpen, zoned } from "../src/time.ts";
import { evaluate } from "../src/viral.ts";
import { defaultAutomation } from "../src/policy.ts";
import {
  article,
  channel,
  configure,
  draft,
  source,
  workspace,
} from "./fixture.ts";

const trend: Source = {
  ...source,
  kind: "trends",
  usage: "signal",
  url: "https://trends.google.com/trending/rss?geo=KH",
};
const { weights } = defaultAutomation();

test("adapters normalize platform data and keep missing metrics missing", () => {
  const items = {
    trends: trends(
      `<rss xmlns:ht="x"><channel><item><title>river festival</title><ht:approx_traffic>2,000+</ht:approx_traffic><pubDate>${new Date().toUTCString()}</pubDate><ht:news_item><ht:news_item_title>Story</ht:news_item_title></ht:news_item></item></channel></rss>`,
      trend,
    ),
    wikipedia: wikipedia(
      {
        mostread: {
          articles: [
            {
              titles: { normalized: "Angkor" },
              extract: "Temple",
              views: 10,
              content_urls: {
                desktop: { page: "https://en.wikipedia.org/wiki/Angkor" },
              },
            },
          ],
        },
      },
      1,
    ),
    hackernews: hackerNews([
      {
        type: "story",
        id: 1,
        title: "Show",
        time: 1,
        score: 5,
        descendants: 2,
      },
      { type: "job", id: 2, title: "Hiring" },
    ]),
    reddit: reddit({
      data: {
        children: [
          {
            data: {
              title: "Post",
              permalink: "/r/a/1",
              created_utc: 1,
              ups: 3,
              subreddit: "a",
            },
          },
          { data: { title: "Adult", permalink: "/r/a/2", over_18: true } },
        ],
      },
    }),
    youtube: youtube({
      items: [
        {
          id: "abc",
          snippet: { title: "Clip" },
          statistics: { viewCount: "9" },
        },
      ],
    }),
    facebook: facebook({
      data: [
        {
          message: "Hello",
          permalink_url: "https://www.facebook.com/1",
          created_time: "2026-01-01",
        },
      ],
    }),
    tiktok: tiktok({
      data: {
        videos: [
          {
            title: "Clip",
            share_url: "https://www.tiktok.com/1",
            create_time: 1,
            view_count: 4,
          },
        ],
      },
    }),
  };
  for (const [name, list] of Object.entries(items)) {
    const result = normalize(list, source);
    assert.equal(result.length, 1, name);
    assert.ok(result[0].url.startsWith("https://"), name);
  }
  assert.equal(items.trends[0].metrics!.traffic, 2000);
  const video = normalize(items.youtube, source)[0].metrics!;
  assert.deepEqual([video.views, "likes" in video], [9, false]);
  assert.equal(normalize(items.facebook, source)[0].metrics, undefined);
  assert.throws(() => trends("<!DOCTYPE x>", trend));
  assert.equal(
    normalize([{ title: "Bad", url: "https://127.0.0.1/", date: 0 }], source)
      .length,
    0,
  );
});

test("source kinds are locked to their official endpoint", () => {
  assert.ok(sourceSchema.safeParse(trend).success);
  for (const bad of [
    { ...trend, url: "https://evil.example/trending/rss?geo=KH" },
    { ...source, kind: "reddit", url: "https://oauth.reddit.com/api/v1/me" },
    { ...source, kind: "youtube", url: "https://www.googleapis.com/other" },
  ])
    assert.equal(sourceSchema.safeParse(bad).success, false);
});

test("website pages reveal declared feeds and same-site headlines", () => {
  const page =
    '<head><link rel="alternate" type="application/rss+xml" title="Main" href="/feed.xml"><link rel="stylesheet" href="/a.css"></head><body><a href="/about">About</a><a href="/2026/12/long-story">A long enough headline about a village</a><a href="https://other.example/2026/x">A long enough headline somewhere else</a></body>';
  assert.deepEqual(html(page, true).feeds, [
    { url: "/feed.xml", title: "Main" },
  ]);
  assert.deepEqual(
    siteLinks(page, "https://site.example/").map((l) => l.url),
    ["https://site.example/2026/12/long-story"],
  );
});

test("scores separate measured, rule-based and AI-estimated factors", () => {
  const plain = evaluate(article(0), weights);
  assert.equal(plain.parts.engagement, undefined);
  assert.equal(plain.parts.velocity, undefined);
  assert.equal(plain.parts.share?.basis, "rule");
  const popular = evaluate(
    article(0, { metrics: { likes: 9000, comments: 800, at: Date.now() } }),
    weights,
    { estimates: { share: 90, comment: 80, emotion: 70, value: 60 } },
  );
  assert.equal(popular.parts.engagement?.basis, "measured");
  assert.deepEqual(popular.parts.share, { value: 90, basis: "ai" });
  assert.ok(popular.score > plain.score && popular.score <= 100);
  const only = Object.fromEntries(
    Object.keys(weights).map((k) => [k, k === "cambodia" ? 5 : 0]),
  ) as typeof weights;
  assert.equal(evaluate(article(0), only).score, 85);
});

test("trends raise a matching story without replacing it", () => {
  const { desk } = workspace();
  desk.saveSource(trend);
  const base = article(5, {
    title: "Thousands join the river festival tonight",
  });
  desk.insert(structuredClone(base));
  const before = desk.story(1).score;
  desk.insert(
    article(6, {
      title: "river festival",
      feed: trend.url,
      url: "https://trends.google.com/trends/explore?q=river",
      kind: "trends",
      metrics: { traffic: 20000, at: Date.now() },
    }),
  );
  desk.insert({
    ...base,
    url: "https://news.example/second",
    publisher: "Other",
    title: "Thousands join the river festival tonight!",
  });
  assert.equal(desk.story(3).duplicate, 1);
  assert.equal(desk.story(1).duplicate, null);
  assert.deepEqual(desk.story(1).others, ["Other"]);
  assert.equal(desk.story(1).verification, "Corroborated");
  assert.equal(desk.story(1).viral!.parts.velocity!.value, 100);
  assert.ok(desk.story(1).score > before);
});

test("a second reading measures growth instead of guessing it", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { desk } = workspace();
  const reading = (likes: number) =>
    article(0, { metrics: { likes, at: Date.now() } });
  desk.insert(reading(100));
  t.mock.timers.tick(3600000);
  assert.equal(desk.insert(reading(700)), false);
  assert.equal(desk.story(1).rate, 600);
  assert.equal(desk.story(1).metrics!.likes, 700);
});

test("discovery honors categories and the per-run item limit", async () => {
  const { desk } = workspace([
    article(0),
    article(1, { category: "Sports" }),
    article(2),
    article(3),
  ]);
  configure(desk, {
    categories: ["Cambodia"],
    discovery: { max: 2 },
    generation: { enabled: false },
  });
  await desk.tick();
  assert.deepEqual(
    desk
      .state()
      .stories.map((s) => s.url.at(-1))
      .sort(),
    ["0", "2"],
  );
  assert.equal(fingerprint("Hello, World!"), fingerprint("hello world"));
});

test("numbers match across Khmer and Western digits", () => {
  const story = article(0, {
    title: "Film opens in 2026",
    content: "The film opens in 2026. ".repeat(10),
  });
  const flagged = (text: string) =>
    risks(story, { ...draft, paragraphs: [text] }).includes("Verify numbers");
  assert.equal(flagged("ភាពយន្តនេះចាក់បញ្ចាំងនៅឆ្នាំ២០២៦។"), false);
  assert.equal(flagged("ភាពយន្តនេះចាក់បញ្ចាំងនៅឆ្នាំ២០២៧។"), true);
});

test("fiction is always labelled and never cited as reporting", () => {
  const story = {
    ...workspace().desk,
    ...article(0),
    draft: { ...draft, format: "HORROR_STORY" as const, fictional: true },
  };
  for (const c of [
    channel,
    { ...channel, format: "Compact" as const },
    { ...channel, template: "{body}" },
  ])
    assert.match(caption(story as never, c), /^📖 រឿងប្រឌិត/);
  const text = caption(story as never, channel);
  assert.ok(text.includes("បំផុសគំនិតពី៖") && !text.includes("ប្រភព៖"));
});

test("Phnom Penh schedules and overnight windows convert correctly", () => {
  const zone = "Asia/Phnom_Penh";
  const at = instant("2026-12-22T10:30", zone);
  assert.equal(new Date(at).toISOString(), "2026-12-22T03:30:00.000Z");
  assert.deepEqual(zoned(at, zone), {
    date: "2026-12-22",
    time: "10:30",
    weekday: 2,
  });
  assert.equal(
    new Date(instant("2026-07-01T09:00", "America/New_York")).toISOString(),
    "2026-07-01T13:00:00.000Z",
  );
  const night = { hours: { start: "22:00", end: "02:00" }, days: [2] };
  assert.ok(isOpen(instant("2026-12-22T23:00", zone), night, zone));
  assert.ok(isOpen(instant("2026-12-23T01:00", zone), night, zone));
  assert.equal(isOpen(instant("2026-12-22T01:00", zone), night, zone), false);
  assert.equal(nextOpen(at, night, zone), instant("2026-12-22T22:00", zone));
});

test("each credential kind accepts only its own format", () => {
  assert.equal(
    parseCredential("youtube", "YOUTUBE_API_KEY=" + "k".repeat(39)).value,
    "k".repeat(39),
  );
  assert.ok(parseCredential("reddit", "only-an-id").error);
  assert.ok(parseCredential("tiktok", "a".repeat(40)).error);
  assert.ok(parseCredential("facebook", "abc...def").error);
});

test("a trend credits its lead article and confirms nothing", () => {
  const [item] = normalize(
    trends(
      `<rss xmlns:ht="x"><channel><item><title>river festival</title><pubDate>${new Date().toUTCString()}</pubDate><ht:news_item><ht:news_item_title>Crowds arrive</ht:news_item_title><ht:news_item_url>https://paper.example/river</ht:news_item_url><ht:news_item_source>Paper</ht:news_item_source></ht:news_item></item></channel></rss>`,
      trend,
    ),
    trend,
  );
  assert.equal(item.url, "https://paper.example/river");
  assert.equal(item.publisher, "Paper");

  const { desk } = workspace();
  desk.saveSource({ ...trend, usage: "summary" });
  desk.insert(article(0, { title: "river festival" }));
  desk.insert(item);
  assert.equal(desk.story(2).duplicate, null);
  assert.equal(desk.story(1).others, undefined);
  assert.equal(desk.story(2).verification, "Unverified");
});

test("a missing robots file means no rules, other failures still stop", () => {
  for (const status of [403, 404, 410])
    assert.equal(noRules("/robots.txt", status), true);
  for (const status of [200, 401, 429, 500, 503, undefined])
    assert.equal(noRules("/robots.txt", status), false);
  assert.equal(noRules("/photo.jpg", 403), false);
});
