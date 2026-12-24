import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Rejected } from "../src/engine.ts";
import { automation } from "../src/contracts.ts";
import { defaultAutomation, resolvePolicy, summarize } from "../src/policy.ts";
import {
  article,
  channel,
  configure,
  draft,
  source,
  statuses,
  workspace,
} from "./fixture.ts";

const minute = 60000;
/** Control only the clock. Promises and real timers keep working. */
function clock(t: TestContext) {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  return (minutes: number) => t.mock.timers.tick(minutes * minute);
}

test("Scenario A: fully automatic publishing needs no manual step", async () => {
  const { desk, sent } = workspace([article(0)]);
  configure(desk, {
    approval: { required: false },
    publishing: { enabled: true, mode: "immediate" },
  });
  await desk.tick();
  assert.equal(sent.length, 1);
  assert.equal(desk.state().jobs[0].status, "Published");
});

test("Scenario B: discovery and publishing intervals are independent", async (t) => {
  const pass = clock(t);
  const { desk, sent, calls } = workspace(
    [0, 1, 2, 3, 4].map((i) => article(i)),
  );
  configure(desk, {
    discovery: { interval: 15 },
    approval: { required: false },
    publishing: { enabled: true, mode: "interval", interval: 5 },
  });
  await desk.tick();
  assert.deepEqual([calls.feed, sent.length], [1, 1]);
  await desk.tick();
  assert.equal(sent.length, 1);
  for (const [at, feeds, posts] of [
    [5, 1, 2],
    [10, 1, 3],
    [15, 2, 4],
  ]) {
    pass(5);
    await desk.tick();
    assert.deepEqual([calls.feed, sent.length], [feeds, posts], at + " min");
  }
  // Changing one clock leaves the other's next run untouched.
  const before = desk.state().workers.discovery.next;
  configure(desk, { publishing: { interval: 60 } });
  const { workers } = desk.state();
  assert.equal(workers.discovery.next, before);
  assert.equal(Math.round((workers.publishing.next - Date.now()) / minute), 60);
});

test("Scenario C: approval gates automatic publishing in both modes", async () => {
  for (const mode of ["immediate", "interval"] as const) {
    const { desk, sent } = workspace([article(0)]);
    configure(desk, { publishing: { enabled: true, mode } });
    await desk.tick();
    assert.deepEqual([statuses(desk), sent.length], [["Review"], 0]);
    desk.review(1, "approve");
    assert.equal(desk.state().jobs[0].status, "Approved");
    desk.run("DELETE FROM config WHERE name LIKE 'slot:%'");
    await desk.tick();
    assert.equal(sent.length, 1);
  }
});

test("Scenario D: only scheduled posts go out when auto publishing is off", async (t) => {
  const pass = clock(t);
  const { desk, sent } = workspace([article(0), article(1), article(2)]);
  await desk.tick();
  desk.review(1, "schedule", Date.now() + 30 * minute);
  desk.review(2, "approve");
  pass(29);
  await desk.tick();
  assert.equal(sent.length, 0);
  pass(1);
  await desk.tick();
  assert.equal(sent.length, 1);
  assert.equal(desk.state().jobs.find((j) => j.id === 2)?.status, "Approved");
  desk.review(2, "send");
  await desk.deliver(2);
  assert.equal(sent.length, 2);
});

test("Scenario E: drafts are generated and nothing is published", async () => {
  const { desk, sent } = workspace([article(0), article(1)]);
  configure(desk, {
    approval: { required: false },
    schedule: { enabled: false },
  });
  await desk.tick();
  await desk.tick();
  assert.deepEqual(statuses(desk), ["Auto", "Auto"]);
  assert.equal(sent.length, 0);
});

test("Scenario F: every step works by hand while automation is off", async () => {
  const { desk, sent, calls } = workspace([article(0)]);
  desk.settings = { ...desk.settings, running: false };
  configure(desk, {
    discovery: { enabled: false },
    generation: { enabled: false },
    schedule: { enabled: false },
  });
  await desk.tick();
  assert.equal(calls.feed, 0);
  await desk.work("discovery", true);
  assert.deepEqual([calls.feed, calls.ai], [1, 0]);
  await desk.work("generation", true);
  assert.equal(calls.ai, 1);
  desk.edit(1, { ...draft, headline: "ចំណងជើងថ្មី" });
  desk.review(1, "approve");
  desk.review(1, "send");
  await desk.deliver(1);
  assert.match(sent[0].text, /ចំណងជើងថ្មី/);
});

test("a scheduled post is never published early or cancelled by the auto worker", async (t) => {
  const pass = clock(t);
  const { desk, sent } = workspace([article(0)]);
  configure(desk, { publishing: { enabled: true, mode: "immediate" } });
  await desk.tick();
  desk.review(1, "schedule", Date.now() + 60 * minute);
  pass(10);
  await desk.tick();
  configure(desk, { publishing: { enabled: false } });
  await desk.tick();
  assert.deepEqual([statuses(desk), sent.length], [["Scheduled"], 0]);
  // Turning schedules off keeps them and leaves auto publishing alone.
  configure(desk, {
    schedule: { enabled: false },
    publishing: { enabled: true },
    approval: { required: false },
  });
  pass(50);
  desk.insert(article(1));
  await desk.tick();
  assert.deepEqual(statuses(desk), ["Published", "Scheduled"]);
  assert.equal(desk.state().jobs.find((j) => j.id === 1)?.status, "Scheduled");
});

test("one failing workflow does not stop the others", async () => {
  const { desk, sent } = workspace([], {
    feed: async () => {
      throw Error("offline");
    },
    ai: async () => {
      throw Error("offline");
    },
  });
  desk.insert(article(0));
  desk.run("UPDATE stories SET draft=? WHERE id=1", JSON.stringify(draft));
  desk.queue(desk.story(1), false);
  desk.insert(article(1));
  desk.review(1, "schedule", Date.now() + 5);
  await new Promise((r) => setTimeout(r, 10));
  await desk.tick();
  assert.equal(sent.length, 1);
  assert.match(desk.sources[0].error, /Check feed/);
  assert.match(desk.story(2).error, /Creator response/);
});

test("channel overrides stay on their own channel", async () => {
  const { desk, sent } = workspace([article(0)]);
  desk.saveChannel({
    ...channel,
    chat: "@custom_one",
    inherit: false,
    auto: true,
    approval: false,
    mode: "immediate",
    gap: 0,
    template: "{headline}\n{body}\n{source}",
  });
  desk.saveChannel({
    ...channel,
    chat: "@custom_two",
    inherit: false,
    auto: true,
    approval: false,
    mode: "immediate",
    minScore: 100,
  });
  configure(desk, { publishing: { enabled: true } });
  await desk.tick();
  const status = Object.fromEntries(
    desk.state().jobs.map((j) => [j.chat, j.status]),
  );
  assert.deepEqual(status, {
    "@fixture": "Review",
    "@custom_one": "Published",
    "@custom_two": "Auto",
  });
  assert.ok(sent[0].text.startsWith(draft.headline));
  assert.ok(sent[0].text.endsWith("Fixture"));
  const a = desk.automation;
  const before = resolvePolicy(channel, a);
  desk.saveChannel({ ...desk.channels[1], minScore: 5, interval: 999 });
  assert.deepEqual(resolvePolicy(channel, desk.automation), before);
});

test("a channel content format gets its own paid version without touching others", async () => {
  const formats: string[] = [];
  const { desk } = workspace([article(0)], {
    ai: async (_a, _r, options) => {
      formats.push(options.format);
      options.charged?.(3);
      return { ...draft, headline: "ចំណងជើង " + options.format };
    },
  });
  desk.saveChannel({
    ...channel,
    chat: "@facts_only",
    inherit: false,
    contentFormat: "INTERESTING_FACT",
  });
  await desk.tick();
  assert.deepEqual(statuses(desk), ["Preparing", "Review"]);
  await desk.tick();
  assert.deepEqual(formats, ["VIRAL_POST", "INTERESTING_FACT"]);
  assert.equal(desk.creditsUsed, 6);
  const own = desk.state().jobs.find((j) => j.chat === "@facts_only")!;
  assert.match((await desk.prepare(own.id)).text, /INTERESTING_FACT/);
  desk.edit(1, { ...draft, headline: "ចំណងជើងកែ" }, own.id);
  assert.match(desk.story(1).draft!.headline, /VIRAL_POST/);
});

test("saving a channel never buys versions for the backlog", async () => {
  const { desk, calls } = workspace([article(0), article(1)]);
  await desk.tick();
  desk.saveChannel({
    ...channel,
    chat: "@late_joiner",
    inherit: false,
    contentFormat: "CAPTION",
  });
  await desk.tick();
  assert.equal(calls.ai, 2);
});

test("hourly, daily and gap limits apply per channel", async (t) => {
  const pass = clock(t);
  const { desk, sent } = workspace([0, 1, 2, 3, 4].map((i) => article(i)));
  configure(desk, {
    approval: { required: false },
    discovery: { interval: 10000 },
    publishing: { mode: "immediate", hourly: 2, daily: 3 },
  });
  await desk.tick();
  configure(desk, { publishing: { enabled: true } });
  await desk.tick();
  // One post per cycle, even with a full queue.
  assert.equal(sent.length, 1);
  await desk.tick();
  await desk.tick();
  assert.equal(sent.length, 2);
  pass(61);
  await desk.tick();
  await desk.tick();
  assert.equal(sent.length, 3);
  pass(120);
  await desk.tick();
  assert.equal(sent.length, 3);
});

test("batches, score threshold, order and quiet hours shape the queue", async (t) => {
  const pass = clock(t);
  const { desk, sent } = workspace([]);
  configure(desk, {
    publishing: {
      enabled: true,
      mode: "interval",
      interval: 30,
      batch: 2,
      minScore: 50,
      order: "viral",
    },
    approval: { required: false },
  });
  for (const [i, score] of [60, 90, 20, 70].entries()) {
    desk.insert(article(i));
    desk.run(
      "UPDATE stories SET draft=?,data=json_set(data,'$.score',?) WHERE id=?",
      JSON.stringify({ ...draft, headline: "ចំណងជើង" + score }),
      score,
      i + 1,
    );
    // The number is trusted here, so skip the evidence check that would hold it.
    desk.run(
      "INSERT INTO jobs(story,chat,status,due,approved) VALUES(?,'@fixture','Approved',0,1)",
      i + 1,
    );
  }
  desk.run("UPDATE jobs SET status='Auto' WHERE id=3");
  await desk.tick();
  await desk.tick();
  await desk.tick();
  assert.deepEqual(
    sent.map((p) => p.text.match(/ចំណងជើង(\d+)/)![1]),
    ["90", "70"],
  );
  configure(desk, { publishing: { days: [(new Date().getUTCDay() + 3) % 7] } });
  pass(31);
  await desk.tick();
  assert.equal(sent.length, 2);
  assert.ok(
    desk.state().workers.publishing.next > Date.now() + 24 * 60 * minute,
  );
  configure(desk, { publishing: { days: [0, 1, 2, 3, 4, 5, 6] } });
  await desk.tick();
  await desk.tick();
  assert.equal(sent.length, 3);
  assert.equal(desk.state().jobs.find((j) => j.id === 3)?.status, "Auto");
});

test("missed schedules are held, or spaced out when catching up", async (t) => {
  for (const missed of ["hold", "publish"] as const) {
    const pass = clock(t);
    const { desk, sent, start } = workspace([0, 1, 2].map((i) => article(i)));
    await desk.tick();
    desk.scheduleMany([1, 2, 3], Date.now() + 10 * minute, 1);
    configure(desk, { schedule: { missed } });
    pass(300);
    const restarted = start();
    await restarted.tick();
    await restarted.tick();
    if (missed === "hold") {
      assert.deepEqual(
        [statuses(restarted), sent.length],
        [Array(3).fill("Review"), 0],
      );
      assert.match(restarted.state().jobs[0].error, /Missed schedule/);
    } else {
      assert.equal(sent.length, 1);
      pass(1);
      await restarted.tick();
      assert.equal(sent.length, 2);
    }
    t.mock.timers.reset();
  }
});

test("restart or sleep does not replay missed publishing slots", async (t) => {
  const pass = clock(t);
  const { desk, sent, start } = workspace([0, 1, 2, 3].map((i) => article(i)));
  configure(desk, {
    approval: { required: false },
    publishing: { enabled: true, mode: "interval", interval: 5 },
  });
  await desk.tick();
  assert.equal(sent.length, 1);
  pass(600);
  const restarted = start();
  await restarted.tick();
  await restarted.tick();
  assert.equal(sent.length, 2);
});

test("restart keeps settings and never repeats interrupted work", async () => {
  const { desk, sent, calls, start } = workspace([article(0), article(1)]);
  await desk.tick();
  configure(desk, { discovery: { interval: 7 } });
  desk.run("UPDATE jobs SET status='Sending' WHERE id=1");
  desk.run("UPDATE jobs SET status='Generating' WHERE id=2");
  const restarted = start();
  configure(restarted, { publishing: { enabled: true, mode: "immediate" } });
  await restarted.tick();
  assert.deepEqual(statuses(restarted), ["Failed", "Uncertain"]);
  assert.equal(restarted.automation.discovery.interval, 7);
  assert.deepEqual([calls.ai, sent.length], [2, 0]);
});

test("concurrent workers and clicks deliver a post once", async () => {
  const { desk, sent } = workspace([article(0)]);
  await desk.tick();
  desk.review(1, "send");
  await Promise.all([
    desk.deliver(1),
    desk.deliver(1),
    desk.tick(),
    desk.work("schedule"),
  ]);
  assert.equal(sent.length, 1);
  desk.queue(desk.story(1), true);
  assert.equal(desk.state().jobs.length, 1);
});

test("an edit during preparation cancels the send", async () => {
  let prepared = () => {};
  const { desk, sent } = workspace([article(0)], {
    media: () =>
      new Promise((resolve) => (prepared = () => resolve(["data:,AQ=="]))),
  });
  await desk.tick();
  desk.review(1, "send");
  const delivery = desk.deliver(1);
  await new Promise((r) => setTimeout(r, 5));
  desk.edit(1, { ...draft, headline: "ចំណងជើងកែ" });
  desk.review(1, "send");
  prepared();
  await delivery;
  assert.equal(sent.length, 0);
  assert.equal(desk.state().jobs[0].status, "Queued");
});

test("Telegram rate limits pause every channel and keep the post", async (t) => {
  const pass = clock(t);
  let limited = true;
  const sent: string[] = [];
  const { desk } = workspace([article(0)], {
    send: async (c) => {
      if (limited) throw new Rejected(600);
      sent.push(c.chat);
      return "1";
    },
  });
  desk.saveChannel({ ...channel, chat: "@second_one" });
  configure(desk, {
    approval: { required: false },
    publishing: { enabled: true, mode: "immediate" },
  });
  await desk.tick();
  limited = false;
  pass(5);
  await desk.tick();
  assert.equal(sent.length, 0);
  pass(6);
  await desk.tick();
  assert.deepEqual(sent.sort(), ["@fixture", "@second_one"]);
});

test("turning approval off does not bypass safeguards", async () => {
  const cases = [
    { ai: { ...draft, risks: ["Conflicting accounts"] } },
    { item: article(0, { content: "Too thin" }) },
    { item: article(0, { title: "Attack reported near the market" }) },
    { item: article(0, { url: "https://elsewhere.example/1" }) },
    { item: article(0, { category: "Viral" }) },
    { ai: { ...draft, headline: "មនុស្ស 500 នាក់" } },
  ];
  for (const { ai, item } of cases) {
    const { desk, sent } = workspace(
      [item || article(0)],
      ai ? { ai: async () => ai } : {},
    );
    configure(desk, {
      approval: { required: false },
      publishing: { enabled: true, mode: "immediate" },
    });
    await desk.tick();
    assert.deepEqual([statuses(desk), sent.length], [["Review"], 0]);
  }
});

test("discovery-only sources cannot be generated, approved or published", async () => {
  const { desk, calls } = workspace([article(0)]);
  await desk.tick();
  desk.saveSource({ ...source, usage: "signal" });
  assert.throws(() => desk.review(1, "send"), /limited to discovery/);
  assert.equal(desk.state().jobs[0].status, "Blocked");
  desk.insert(article(1));
  await desk.tick();
  assert.equal(calls.ai, 1);
  await assert.rejects(desk.process(2), /limited to discovery/);
  desk.saveSource(source);
  desk.review(1, "approve");
  assert.equal(desk.state().jobs[0].status, "Approved");
});

test("generation respects score, request and credit limits", async () => {
  const { desk, calls } = workspace(
    [0, 1, 2, 3].map((i) => article(i)),
    {
      ai: async (_a, _r, options) => {
        calls.ai++;
        options.charged?.(5);
        return structuredClone(draft);
      },
    },
  );
  configure(desk, { generation: { minScore: 100 } });
  await desk.tick();
  assert.equal(calls.ai, 0);
  configure(desk, { generation: { minScore: 0, credits: 10 } });
  await desk.tick();
  assert.equal(calls.ai, 2);
  assert.match(desk.state().workers.generation.error, /credit budget/);
  configure(desk, { generation: { credits: 0, concurrency: 3 } });
  desk.settings = { ...desk.settings, quota: 3 };
  await desk.tick();
  assert.equal(calls.ai, 3);
});

test("generation on its own interval ignores the discovery clock", async (t) => {
  const pass = clock(t);
  const { desk, calls } = workspace([0, 1, 2].map((i) => article(i)));
  configure(desk, {
    discovery: { interval: 1 },
    generation: { timing: "interval", interval: 30, max: 1 },
  });
  await desk.tick();
  pass(5);
  await desk.tick();
  assert.deepEqual([calls.feed, calls.ai], [2, 1]);
  pass(25);
  await desk.tick();
  assert.equal(calls.ai, 2);
});

test("regenerate, reject, cancel and delete follow the lifecycle", async () => {
  const revisions: (number | undefined)[] = [];
  const { desk } = workspace([article(0), article(1)], {
    ai: async (a) => {
      revisions.push(a.revision);
      return structuredClone(draft);
    },
  });
  await desk.tick();
  desk.review(1, "schedule", Date.now() + minute);
  await desk.process(1, { again: true });
  assert.deepEqual(revisions, [undefined, undefined, 1]);
  assert.equal(desk.state().jobs.find((j) => j.id === 1)?.status, "Review");
  desk.review(1, "schedule", Date.now() + minute);
  desk.review(1, "cancel");
  assert.equal(desk.state().jobs.find((j) => j.id === 1)?.status, "Review");
  assert.throws(() => desk.review(1, "cancel"), /Nothing to cancel/);
  desk.remove(1);
  assert.equal(desk.state().stories.length, 1);
  desk.insert(article(0));
  assert.equal(desk.state().stories.length, 1);
  desk.review(2, "send");
  await desk.deliver(2);
  assert.throws(() => desk.remove(2), /history/);
  await assert.rejects(desk.process(2, { again: true }), /locked/);
});

test("bulk scheduling is all or nothing", async () => {
  const { desk } = workspace([article(0), article(1)]);
  await desk.tick();
  desk.review(2, "dismiss");
  assert.throws(() => desk.scheduleMany([1, 2], Date.now() + minute, 5));
  assert.deepEqual(statuses(desk), ["Dismissed", "Review"]);
});

test("layout changes return posts to review, timing changes keep schedules", async () => {
  const { desk } = workspace([article(0)]);
  await desk.tick();
  desk.review(1, "schedule", Date.now() + minute);
  desk.saveChannel({ ...channel, interval: 99, limit: 9 });
  assert.deepEqual(statuses(desk), ["Scheduled"]);
  desk.saveChannel({ ...channel, format: "Text" });
  assert.deepEqual(statuses(desk), ["Review"]);
});

test("shutdown waits for the receipt of a post in flight", async () => {
  let finish = () => {};
  const { desk } = workspace([article(0)], {
    send: () => new Promise((resolve) => (finish = () => resolve("9"))),
  });
  await desk.tick();
  desk.review(1, "send");
  void desk.work("schedule");
  await new Promise((r) => setTimeout(r, 10));
  const stopping = desk.stop();
  finish();
  await stopping;
  assert.equal(desk.state().jobs[0].receipt, "9");
});

test("settings are validated and the summary matches the behavior", () => {
  const a = defaultAutomation();
  assert.ok(automation.safeParse(a).success);
  for (const bad of [
    { ...a, timezone: "Mars/Base" },
    { ...a, discovery: { ...a.discovery, interval: 0 } },
    { ...a, publishing: { ...a.publishing, days: [] } },
    { ...a, extra: true },
  ])
    assert.equal(automation.safeParse(bad).success, false);
  const text = (x: typeof a, running = true) =>
    summarize(x, { running, quota: 25 }, []).join(" ");
  assert.match(text(a, false), /paused/);
  assert.match(text(a), /Nothing is published automatically/);
  a.approval.required = false;
  a.publishing.enabled = true;
  assert.match(text(a), /up to 1 post every 30 minutes/);
  a.publishing.mode = "immediate";
  assert.match(text(a), /as soon as it is ready/);
});

test("a channel can require a real picture", async () => {
  const photo = "data:image/jpeg;base64,AQ==";
  let online = true;
  const images = ["https://news.example/1.jpg"];
  const { desk, sent } = workspace(
    [article(0), article(1, { images }), article(2, { images })],
    {
      media: async (s) => (s.images.length && online ? [photo] : []),
    },
  );
  desk.saveSource({ ...source, rights: true });
  desk.saveChannel({ ...channel, realPhoto: true });
  configure(desk, {
    approval: { required: false },
    publishing: { enabled: true, mode: "immediate" },
  });
  await desk.work("discovery", true);
  await desk.process(1);
  await desk.work("publishing");
  const job = (id: number) => desk.state().jobs.find((j) => j.id === id)!;

  // No photo at the source: held, and no action can push it through.
  assert.equal(job(1).status, "Review");
  assert.equal(job(1).noPhoto, true);
  for (const action of ["approve", "send"])
    assert.throws(() => desk.review(1, action), /no picture/);
  assert.throws(
    () => desk.review(1, "schedule", Date.now() + 60000),
    /no picture/,
  );
  assert.equal(sent.length, 0);

  // A chosen photo releases it, in a layout other than the short caption too.
  desk.updatePost(1, { photo });
  assert.equal(job(1).noPhoto, false);
  desk.review(1, "send");
  await desk.deliver(1);
  assert.equal(job(1).status, "Published");

  await desk.process(2);
  await desk.work("publishing");
  assert.equal(job(2).status, "Published");

  // A download failure is held for a person, then works once it recovers.
  online = false;
  await desk.process(3);
  await desk.work("publishing");
  assert.equal(job(3).status, "Review");
  assert.match(job(3).error, /No picture/);
  assert.equal(sent.length, 2);
  online = true;
  desk.review(3, "send");
  await desk.deliver(3);
  assert.equal(sent.length, 3);
});

test("photo rights still apply when a real picture is required", async () => {
  const { desk } = workspace([
    article(0, { images: ["https://news.example/1.jpg"] }),
  ]);
  desk.saveChannel({ ...channel, realPhoto: true });
  await desk.work("discovery", true);
  await desk.process(1);
  assert.equal(desk.state().jobs[0].noPhoto, true);
});
