import assert from "node:assert/strict";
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
