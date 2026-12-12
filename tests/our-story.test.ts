import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  STORY_CHAPTERS,
  STORY_MILESTONE_DAYS,
  STORY_PARTS,
  STORY_SECRET_CHAPTERS,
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
import {
  StoryTextError,
  mergeStoryText,
  serializeStoryContent,
} from "../server/our-story/story-text.ts";

test("the story has four pages, five final moments and calculates the 200-day milestone", () => {
  assert.equal(STORY_CHAPTERS.length, 4);
  assert.equal(new Set(STORY_CHAPTERS.map(({ id }) => id)).size, 4);
  assert.equal(STORY_PARTS.length, 5);
  assert.ok(STORY_SECRET_CHAPTERS.every((chapter) => chapter > 0 && chapter < STORY_CHAPTERS.length));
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

test("the Khmer story supplies album memories, six hearts and five promises", () => {
  assert.ok(STORY_CHAPTERS.every(({ title }) => /\p{Script=Khmer}/u.test(title)));
  const albums = storyContent.albums.map(({ id }) => id);
  assert.deepEqual(albums, ["together", "from-her", "her-cooking", "videos"]);
  assert.equal(new Set(storyContent.memories.map(({ id }) => id)).size, storyContent.memories.length);
  for (const album of albums)
    assert.ok(storyContent.memories.some((memory) => memory.album === album), album);
  const collages = new Set(
    storyContent.albums.filter(({ message }) => message).map(({ id }) => id),
  );
  assert.deepEqual([...collages], ["from-her", "her-cooking"]);
  for (const { src, video, title, caption, album, finale } of storyContent.memories) {
    assert.ok(albums.includes(album));
    // Captioned cards need words; collage photos are described by their album's one line.
    if (collages.has(album)) assert.ok(!title && !caption && !finale, src);
    else assert.ok(title && caption, src);
    // Every card needs a still image: the photo itself, or a video's poster frame.
    assert.ok(src, title);
    for (const file of [src, video].filter(Boolean))
      assert.ok(existsSync(new URL(`../public${file}`, import.meta.url)), file);
  }
  const cover = storyContent.invitation.cover;
  assert.ok(cover && existsSync(new URL(`../public${cover.src}`, import.meta.url)));
  // The finale sky lays its stars out on a four-column grid.
  const stars = storyContent.memories.filter(({ finale }) => finale).length;
  assert.ok(stars >= 4 && stars <= 8, `${stars} finale stars`);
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
    ...storyContent.memories.flatMap(({ caption }) => caption ?? []),
    ...storyContent.albums.flatMap(({ message }) => message ?? []),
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
  // Fixed samples: the story's own wording is edited freely, so highlights are checked here.
  const quote = storyTextChunks("យើងមានរឿងមួយដែលហៅថា «រឿងរបស់យើង»។");
  assert.ok(quote.some(({ text, tone }) => tone === "quote" && text === "«រឿងរបស់យើង»"));
  const date = storyTextChunks("បើអាចត្រឡប់ទៅថ្ងៃទី ២៧ ខែឧសភា ម្តងទៀត");
  assert.ok(date.some(({ text, tone }) => tone === "date" && text === "ថ្ងៃទី ២៧ ខែឧសភា"));
  const milestone = storyTextChunks("200 ថ្ងៃកន្លងផុតទៅ");
  assert.ok(milestone.some(({ text, tone }) => tone === "number" && text === "200 ថ្ងៃ"));
  assert.ok(storyTextChunks("ស្រឡាញ់អូន។").some(({ tone }) => tone === "love"));
});

test("the beginning calendar opens on May 2026 with the start date", () => {
  // 1 May 2026 is a Friday.
  assert.deepEqual(storyCalendar("2026-05-27"), { day: 27, leading: 5, days: 31 });
  assert.deepEqual(storyCalendar("2024-02-10"), { day: 10, leading: 4, days: 29 });
  assert.equal(toKhmerDigits(27), "២៧");
});

test("the story editor saves wording only and round-trips the content file", () => {
  const draft = structuredClone(storyContent) as unknown as Record<string, any>;
  draft.memories[0].caption = "ថ្មី";
  draft.memories[0].src = "/elsewhere.webp";
  draft.memories[0].finale = true;
  draft.letter.push({ text: "បន្ថែម", at: 99 });
  const merged = mergeStoryText(storyContent, draft);
  assert.equal(merged.memories[0]!.caption, "ថ្មី");
  // Media, flags and voice cues are never taken from the editor.
  assert.equal(merged.memories[0]!.src, storyContent.memories[0]!.src);
  assert.equal(merged.memories[0]!.finale, storyContent.memories[0]!.finale);
  assert.deepEqual(merged.letter.at(-1), { text: "បន្ថែម" });

  for (const broken of [
    { ...draft, reasons: draft.reasons.slice(1) },
    { ...draft, memories: draft.memories.toReversed() },
    { ...draft, beginning: [] },
    { ...draft, extraLetter: 42 },
    null,
  ])
    assert.throws(() => mergeStoryText(storyContent, broken), StoryTextError);

  const source = readFileSync(new URL("../server/our-story/content.ts", import.meta.url), "utf8");
  assert.equal(serializeStoryContent(mergeStoryText(storyContent, storyContent)), source);
});
