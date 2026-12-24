import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { Desk, Rejected, caption, similar, type Ports } from "../src/engine.ts";
import {
  command,
  requiresPhoto,
  type Channel,
  type Source,
  type Draft,
} from "../src/contracts.ts";
import { publicUrl, policy, external, articles } from "../src/discover.ts";
import { payload } from "../src/providers.ts";
const edits = readFileSync("migrations/002.sql", "utf8");
const viral = readFileSync("migrations/003.sql", "utf8");
const migration = readFileSync("migrations/001.sql", "utf8");
const source: Source = {
  url: "https://news.example/feed",
  publisher: "Fixture",
  terms: true,
  rights: false,
  enabled: true,
  category: "Cambodia",
};
const channel: Channel = {
  chat: "@fixture",
  enabled: true,
  categories: ["Cambodia"],
  auto: false,
  format: "Photo",
  brand: "News",
  limit: 2,
  interval: 15,
};
const draft: Draft = {
  headline: "ព័ត៌មានសាកល្បង",
  paragraphs: ["នេះជាអត្ថបទសម្រាប់សាកល្បង។", "សូមពិនិត្យព័ត៌មានមុនផ្សាយ។"],
  tags: ["#ព័ត៌មាន"],
  risks: [],
  category: "Cambodia",
  duplicate: 0,
};
function feed() {
  return articles(
    `<rss><channel><item><title>News from the city</title><description><![CDATA[<b>City news</b> ${"public event ".repeat(17)}]]></description><pubDate>${new Date().toUTCString()}</pubDate><link>https://news.example/post?utm_source=test</link><enclosure url="https://news.example/1.jpg"/><media:content url="https://news.example/2.jpg"/></item></channel></rss>`,
    source,
  );
}
async function setup(auto = false, custom: Partial<Ports> = {}) {
  const receipts: string[] = [];
  const ports: Ports = {
    feed: async () => feed(),
    enrich: async (a) => a,
    ai: async () => structuredClone(draft),
    media: async (_a, _c, rights) => {
      assert.equal(rights, false);
      return ["data:image/jpeg;base64,AQ=="];
    },
    has: () => true,
    send: async (_c, text) => {
      receipts.push(text);
      return "40";
    },
    ...custom,
  };
  const db = new DatabaseSync(":memory:");
  const desk = new Desk(db, migration, ports, edits, viral);
  desk.saveChannel({ ...channel, auto });
  desk.saveSource(source);
  desk.settings = { ...desk.settings, running: true };
  const a = desk.automation;
  desk.automation = {
    ...a,
    // The same choices an upgraded News Studio workspace receives.
    generation: { ...a.generation, format: "NEWS_SUMMARY" },
    schedule: { ...a.schedule, missed: "publish" },
    publishing: { ...a.publishing, enabled: auto, hourly: 0 },
  };
  await desk.tick();
  return { desk, ports, db, receipts };
}
test("mocked RSS → Khmer → approval → Telegram and recovery without duplicate posts", async () => {
  const { desk, ports, db, receipts } = await setup();
  assert.equal(desk.state().jobs[0].status, "Review");
  assert.equal(receipts.length, 0);
  const s = desk.story(1);
  assert.equal(s.images.length, 2);
  assert.equal(s.url, "https://news.example/post");
  assert.equal(desk.used, 1);
  const preview = await desk.prepare(1);
  desk.review(1, "schedule", Date.now() + 60000);
  await desk.deliver(1);
  assert.equal(receipts.length, 0);
  desk.run("UPDATE jobs SET due=0");
  const restarted = new Desk(db, migration, ports, edits, viral);
  await restarted.tick();
  await restarted.work("discovery", true);
  await restarted.tick();
  assert.deepEqual(receipts, [preview.text]);
  assert.match(receipts[0], /ប្រភព៖ Fixture/);
  assert.equal(restarted.state().jobs[0].receipt, "40");
  assert.equal(restarted.state().stories.length, 1);
  assert.throws(() => restarted.review(1, "retry"));
  db.exec(readFileSync("migrations/003.down.sql", "utf8"));
  db.exec(readFileSync("migrations/002.down.sql", "utf8"));
  db.exec(readFileSync("migrations/001.down.sql", "utf8"));
  assert.equal(db.prepare("pragma user_version").get()?.user_version, 0);
});
test("auto delivery, holds, conflicts and duplicates", async () => {
  const { desk, receipts } = await setup(true);
  assert.equal(receipts.length, 1);
  desk.insert({ ...feed()[0], url: "https://news.example/again" });
  assert.equal(desk.story(2).duplicate, 1);
  const held = await setup(true, {
    ai: async () => ({ ...draft, risks: ["Conflicting accounts"] }),
  });
  assert.equal(held.desk.state().jobs[0].status, "Review");
  assert.equal(held.receipts.length, 0);
  assert.ok(similar("Hello world today", "Hello World today!"));
});
test("ambiguous responses and interrupted sends never retry automatically", async () => {
  const { desk, db, ports } = await setup(true, {
    send: async () => {
      throw Error();
    },
  });
  assert.equal(desk.state().jobs[0].status, "Uncertain");
  desk.run("UPDATE jobs SET status='Sending'");
  const recovered = new Desk(db, migration, ports, edits, viral);
  await recovered.tick();
  assert.equal(recovered.state().jobs[0].status, "Uncertain");
  recovered.review(1, "confirm");
  assert.equal(recovered.state().jobs[0].status, "Published");
});
test("explicit rate limit defers send, failed AI does not auto post", async () => {
  const { desk } = await setup(true, {
    send: async () => {
      throw new Rejected(600);
    },
  });
  assert.equal(desk.state().jobs[0].status, "Retry");
  assert.ok(desk.state().jobs[0].due > Date.now() + 590000);
  const limited = await setup(true, {
    ai: async () => {
      throw new Rejected(60);
    },
  });
  assert.equal(limited.desk.state().jobs.length, 0);
  await assert.rejects(limited.desk.process(1), /cooldown/);
});
test("rejects unsafe IPC, XML, URLs and private records, respects robots", () => {
  assert.equal(
    command.safeParse({ type: "state", token: "dummy" }).success,
    false,
  );
  assert.equal(
    command.safeParse({ type: "review", action: "send", id: -1 }).success,
    false,
  );
  for (const url of [
    "https://127.1",
    "https://localhost",
    "file:///a",
    "https://[::1]",
    "https://a:b@news.example",
    "http://news.example",
  ])
    assert.throws(() => publicUrl(url));
  for (const addr of [
    "169.254.169.254",
    "::ffff:127.0.0.1",
    "fc00::1",
    "192.168.1.1",
    "100.64.0.1",
    "::1",
  ])
    assert.equal(external(addr), false);
  assert.equal(external("8.8.8.8"), true);
  assert.throws(() => articles("<!DOCTYPE test>", source));
  assert.equal(
    policy("User-agent: *\nDisallow: /f*d$", publicUrl(source.url)).allowed,
    false,
  );
});
test("album includes one caption and cannot overflow Telegram", async () => {
  const { desk } = await setup();
  const s = desk.story(1);
  const { method, form } = payload(channel, caption(s, channel), [
    "data:,AQ==",
    "data:,AQ==",
  ]);
  assert.equal(method, "sendMediaGroup");
  const entries = JSON.parse(String(form.get("media")));
  assert.equal(entries[1].caption, undefined);
  assert.ok(entries[0].caption);
  assert.throws(
    () => caption({ ...s, url: "x".repeat(1100) }, channel),
    /limit/,
  );
});

test("reviewed media is frozen, excluded channels and posting limits hold", async () => {
  let prepared = 0;
  const { desk, receipts } = await setup(false, {
    media: async () => ["data:image/jpeg;base64," + ++prepared],
  });
  const preview = await desk.prepare(1);
  assert.deepEqual((await desk.prepare(1)).media, preview.media);
  desk.review(1, "send");
  await desk.deliver(1);
  assert.equal(prepared, 1);
  desk.saveChannel({ ...channel, chat: "@elsewhere", categories: ["Sports"] });
  assert.equal(desk.state().jobs.length, 1);
  desk.insert({
    ...feed()[0],
    title: "School holiday",
    content: "Second",
    url: "https://news.example/new",
  });
  desk.run("UPDATE stories SET draft=? WHERE id=2", JSON.stringify(draft));
  desk.queue(desk.story(2), false);
  const job = desk.state().jobs[0];
  desk.review(job.id, "send");
  await desk.deliver(job.id);
  assert.equal(receipts.length, 1);
  assert.ok(desk.state().jobs[0].due >= Date.now() + 14 * 60000);
  desk.saveChannel({ ...channel, limit: 1 });
  desk.review(job.id, "send");
  await desk.deliver(job.id);
  assert.ok(desk.state().jobs[0].due >= Date.now() + 23 * 3600000);
});

test("AI daily budget and explicit risk flags cannot be bypassed by auto mode", async () => {
  const { desk, receipts } = await setup(true, {
    feed: async () => [{ ...feed()[0], content: "Very little evidence" }],
  });
  assert.equal(receipts.length, 0);
  assert.equal(desk.state().jobs[0].status, "Review");
  desk.settings = { ...desk.settings, quota: 1 };
  desk.insert({
    ...feed()[0],
    title: "Next report",
    url: "https://news.example/next",
  });
  await assert.rejects(desk.process(2), /Daily AI cap/);
});

test("Atom alternate links, missing date and tracking removal", () => {
  const result = articles(
    '<feed><entry><title>Report</title><link rel="alternate" href="/world?utm_campaign=sample"/><summary>Reported text</summary></entry></feed>',
    source,
  );
  assert.equal(result[0].url, "https://news.example/world");
  assert.equal(result[0].date, 0);
  assert.equal(result[0].content, "Reported text");
});

test("compact post keeps photo and Khmer text together through approval", async () => {
  const { desk, receipts } = await setup();
  desk.saveChannel({ ...channel, format: "Compact" });
  const preview = await desk.prepare(1);
  assert.equal(preview.text, draft.paragraphs.join(" "));
  assert.equal(preview.media.length, 1);
  desk.review(1, "schedule", Date.now() + 60000);
  const caption = "នេះជាអត្ថបទខ្លីសម្រាប់សាកល្បង។";
  desk.updatePost(1, { caption });
  desk.updatePost(1, { photo: "data:image/jpeg;base64,AQ==" });
  assert.equal(desk.state().jobs[0].status, "Review");
  const saved = await desk.prepare(1);
  const { method, form } = payload(channel, saved.text, saved.media);
  assert.equal(method, "sendPhoto");
  assert.equal(form.get("caption"), caption);
  assert.ok(form.get("photo"));
  desk.review(1, "send");
  await desk.deliver(1);
  assert.deepEqual(receipts, [caption]);
  assert.throws(() => desk.updatePost(1, { caption }));
});

test("a long photo caption drops extras but keeps the text and source", async () => {
  const { desk } = await setup();
  const base = desk.story(1);
  const post = (length: number) =>
    caption(
      {
        ...base,
        draft: {
          ...base.draft!,
          format: "VIRAL_POST",
          hook: "Hook line",
          headline: "Headline line",
          paragraphs: ["a".repeat(length), "Last caveat."],
          cta: "Call to action",
          tags: ["#tag"],
        },
      },
      channel,
    );
  const rest = post(100).length - 100;
  assert.match(post(1024 - rest), /Call to action[^]*#tag/);

  const trimmed = post(1024 - rest + 1);
  assert.doesNotMatch(trimmed, /Call to action/);
  assert.match(trimmed, /#tag/);

  const shortest = post(1024 - rest + 30);
  assert.ok(shortest.length <= 1024);
  assert.match(shortest, /^Hook line/);
  assert.doesNotMatch(shortest, /Headline line|#tag/);
  assert.match(shortest, /Last caveat\./);
  assert.ok(shortest.includes(base.url));

  assert.throws(() => post(1024), /Telegram limit/);
});

test("the link can be left out but the source name stays", async () => {
  const { desk } = await setup();
  const s = desk.story(1);
  const quiet = { ...channel, hideLink: true };
  assert.ok(caption(s, channel).includes(s.url));
  assert.ok(!caption(s, quiet).includes(s.url));
  assert.ok(caption(s, quiet).includes(s.publisher));
  const wiki = caption({ ...s, kind: "wikipedia" }, quiet);
  assert.doesNotMatch(wiki, /https?:/);
  assert.match(wiki, /CC BY-SA/);

  for (const format of ["Photo", "Compact"] as const)
    for (const kind of ["rss", "wikipedia"] as const) {
      const bare = caption(
        { ...s, kind },
        { ...channel, format, hideSource: true },
      );
      assert.doesNotMatch(bare, /ប្រភព|https?:/);
      assert.ok(bare.includes(s.draft!.paragraphs[0]));
    }
});

test("only sources with photos are held for a real picture", () => {
  const strict = { ...channel, realPhoto: true };
  assert.equal(requiresPhoto(strict, {}), true);
  assert.equal(requiresPhoto(strict, { kind: "wikipedia" }), true);
  assert.equal(requiresPhoto(strict, { kind: "trends" }), false);
  assert.equal(requiresPhoto(strict, { kind: "hackernews" }), false);
  assert.equal(requiresPhoto(channel, {}), false);
});

test("Khmer hashtags are left out because Telegram breaks them", async () => {
  const { desk } = await setup();
  const base = desk.story(1);
  const s = {
    ...base,
    draft: { ...base.draft!, tags: ["#ជីវិតពិត", "#Cambodia"] },
  };
  for (const template of [undefined, "{body}\n\n{hashtags}"]) {
    const text = caption(s, { ...channel, template });
    assert.doesNotMatch(text, /#ជី/);
    assert.match(text, /#Cambodia$/);
  }
});
