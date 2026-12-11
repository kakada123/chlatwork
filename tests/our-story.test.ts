import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import {
  STORY_CHAPTERS,
  STORY_MILESTONE_DAYS,
  isStoryInvite,
  storyInviteFromHash,
  storyTotals,
} from "../app/lib/our-story.ts";
import {
  filterPrepShareTelemetry,
  isPrivateLinkPath,
  prepShareGoogleGuardScript,
} from "../app/lib/prephub-sharing.ts";
import {
  storyCalendar,
  storyTextChunks,
  toKhmerDigits,
} from "../app/lib/our-story-motion.ts";
import { storyContent } from "../server/our-story/content.ts";

test("the story has nine unique chapters and calculates the 200-day milestone", () => {
  assert.equal(STORY_CHAPTERS.length, 9);
  assert.equal(new Set(STORY_CHAPTERS.map(({ id }) => id)).size, 9);
  assert.deepEqual(
    storyTotals(STORY_MILESTONE_DAYS * 86400),
    [200, 4800, 288000, 17280000],
  );
  assert.deepEqual(storyTotals(-1), [0, 0, 0, 0]);
  assert.deepEqual(storyTotals(3661.99), [0, 1, 61, 3661]);
});

test("the story invitation accepts only a full-length URL-safe capability", () => {
  const token = "A".repeat(43);
  assert.ok(isStoryInvite(token));
  assert.equal(storyInviteFromHash(`#invite=${token}`), token);
  for (const hash of [
    "",
    "#invite=abc",
    `#invite=${token}x`,
    `#invite=${token.slice(1)}+`,
    `#other=${token}`,
  ]) {
    assert.equal(storyInviteFromHash(hash), "");
  }
});

test("the Khmer story supplies the ordered memory cards, six hearts and five promises", () => {
  assert.ok(STORY_CHAPTERS.every(({ title }) => /\p{Script=Khmer}/u.test(title)));
  assert.deepEqual(storyContent.memories.map(({ id }) => id), [
    "first-day", "dates", "meals", "movies", "photos", "ordinary", "latest",
  ]);
  for (const { src, title, caption } of storyContent.memories) {
    assert.ok(title && caption);
    if (src) assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), src);
  }
  assert.equal(storyContent.reasons.length, 6);
  assert.equal(storyContent.future.length, 5);
  assert.equal(storyContent.invitation.message.length, 2);
  assert.equal(storyContent.letter.length, 10);
});

test("anniversary invitations are excluded from both Vercel and Google telemetry", () => {
  for (const path of [
    "/our-story",
    "/our-story/",
    "/OUR-STORY#invite=demo",
    "/%6fur-story",
    "/our-story/?x=1#invite=demo",
  ]) {
    assert.ok(isPrivateLinkPath(path));
    assert.equal(
      filterPrepShareTelemetry({ url: `https://chlatwork.com${path}` }),
      null,
    );
  }
  const other = { url: "https://chlatwork.com/our-storytelling" };
  assert.equal(filterPrepShareTelemetry(other), other);

  const browser = {
    location: { pathname: "/our-story/" },
    addEventListener() {},
  } as Record<string, unknown>;
  new Function("window", prepShareGoogleGuardScript("G-DUMMY"))(browser);
  assert.equal(browser["ga-disable-G-DUMMY"], true);
});

test("animated story text keeps every Khmer character and never orphans a mark", () => {
  const texts = [
    ...storyContent.invitation.message,
    ...storyContent.beginning,
    ...storyContent.memoryIntro,
    ...storyContent.time,
    ...storyContent.reasons,
    ...storyContent.growth,
    ...storyContent.ending.message,
    storyContent.ending.hidden,
    ...storyContent.memories.map(({ caption }) => caption),
    ...storyContent.future.map(({ promise }) => promise),
  ];
  for (const text of texts) {
    const chunks = storyTextChunks(text);
    assert.equal(chunks.map((chunk) => chunk.text).join(""), text);
    for (const [index, chunk] of chunks.entries()) {
      assert.ok(chunk.text.length > 0);
      // A leading combining mark or a trailing COENG would split a Khmer cluster.
      assert.doesNotMatch(chunk.text, /^[\p{M}\u200c\u200d]/u, text);
      if (index < chunks.length - 1)
        assert.doesNotMatch(chunk.text, /\u17d2$/u, text);
    }
  }
  const beginning = storyTextChunks(storyContent.beginning[1]!);
  assert.ok(beginning.some(({ text, tone }) => tone === "quote" && text === "«រឿងរបស់យើង»"));
  const ending = storyTextChunks(storyContent.ending.message[0]!);
  assert.ok(ending.some(({ text, tone }) => tone === "date" && text === "ថ្ងៃទី ២៧ ខែឧសភា"));
  const milestone = storyTextChunks(storyContent.ending.message[1]!);
  assert.ok(milestone.some(({ text, tone }) => tone === "number" && text === "200 ថ្ងៃ"));
  assert.ok(storyTextChunks("ស្រឡាញ់អូន។").some(({ tone }) => tone === "love"));
});

test("the beginning calendar opens on May 2026 with the start date", () => {
  // 1 May 2026 is a Friday.
  assert.deepEqual(storyCalendar("2026-05-27"), { day: 27, leading: 5, days: 31 });
  assert.deepEqual(storyCalendar("2024-02-10"), { day: 10, leading: 4, days: 29 });
  assert.equal(toKhmerDigits(27), "២៧");
});
