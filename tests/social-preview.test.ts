import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { SOCIAL_IMAGES } from "../app/data/social-images.ts";
import { SOCIAL_PAGE_PATHS, socialRobot } from "../app/data/social-pages.ts";
import { ALL_TOOL_PAGE_PATHS, INDEXABLE_PAGE_PATHS } from "../app/data/site-routes.ts";
import { hasChlatScene } from "../app/lib/chlat/registry.ts";
import { publicAddress, SOCIAL_FALLBACK, SOCIAL_IMAGE, socialImageFile, socialImageKey, socialImageUrl, socialPolicy, withSocialLanguage } from "../app/lib/social-preview.ts";

const LANGUAGES = ["en", "km"] as const;
const file = (key: string, language: "en" | "km") => new URL(`../public${socialImageFile(key, language)}`, import.meta.url);

/** Reads the frame header, which is what a crawler does before it trusts the declared size. */
function jpegSize(data: Buffer) {
  for (let at = 2; at < data.length;) {
    const marker = data[at + 1]!;
    if (marker >= 0xc0 && marker <= 0xc3) return { height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) };
    at += 2 + data.readUInt16BE(at + 2);
  }
  throw new Error("Not a JPEG");
}

test("every public page has its own current preview image in both languages (npm run og:generate)", () => {
  for (const key of [SOCIAL_FALLBACK, "/m", ...SOCIAL_PAGE_PATHS]) {
    for (const language of LANGUAGES) {
      assert.match(SOCIAL_IMAGES[key]?.[language] ?? "", /^[0-9a-f]{10}$/, `${key} (${language}) has no image yet`);
      const path = file(key, language);
      assert.ok(existsSync(path), `${path.pathname} is missing`);
      assert.deepEqual(jpegSize(readFileSync(path)), { height: SOCIAL_IMAGE.height, width: SOCIAL_IMAGE.width }, key);
      // WhatsApp ignores larger pictures.
      assert.ok(statSync(path).size < 300_000, `${key} (${language}) is too heavy for chat apps`);
    }
  }
  for (const path of INDEXABLE_PAGE_PATHS) assert.ok(SOCIAL_PAGE_PATHS.includes(path), path);
});

test("no two pages share a picture and none is left over", () => {
  const keys = Object.keys(SOCIAL_IMAGES);
  for (const language of LANGUAGES) {
    assert.equal(new Set(keys.map((key) => socialImageFile(key, language))).size, keys.length);
    assert.equal(readdirSync(new URL(`../public/og/${language}/`, import.meta.url)).filter((name) => name.endsWith(".jpg")).length, keys.length);
  }
});

test("every tool is shown by the robot drawn for it", () => {
  for (const path of ALL_TOOL_PAGE_PATHS) {
    const key = path.replace("/tools/", "");
    assert.equal(socialRobot(path), key);
  }
  for (const path of SOCIAL_PAGE_PATHS) assert.ok(hasChlatScene(socialRobot(path)), path);
});

test("personal links and workspaces never put their contents in a card", () => {
  for (const path of ["/i/secret-token", "/prephub/shared/abc", "/account", "/admin/tools", "/bot/groups", "/tasks", "/our-story", "/moments/abc/edit", "/creator/history"]) {
    assert.equal(socialPolicy(path).generic, true, path);
    assert.doesNotMatch(socialImageUrl(path, "en", "https://chlatwork.com"), /secret|abc/);
  }
  for (const path of ["/", "/tools/qr", "/m/birthday", "/creator", "/u/someone", "/invoice"]) assert.equal(socialPolicy(path).generic, false, path);
});

test("addresses are absolute, secure and keep the language", () => {
  assert.equal(socialImageKey("/tools/qr/"), "/tools/qr");
  assert.equal(socialImageKey("/tools/khmer-calendar/date/2026-04-14"), "/tools/khmer-calendar");
  assert.equal(socialImageKey("/no-such-page"), SOCIAL_FALLBACK);
  assert.match(socialImageUrl("/tools/qr", "km", "https://chlatwork.com"), /^https:\/\/chlatwork\.com\/og\/km\/tools--qr\.jpg\?v=[0-9a-f]{10}$/);
  assert.equal(withSocialLanguage("https://chlatwork.com/tools/qr", "en"), "https://chlatwork.com/tools/qr?lang=en");
  assert.equal(withSocialLanguage("https://chlatwork.com/tools/qr", "km"), "https://chlatwork.com/tools/qr");
  assert.equal(publicAddress("http://chlatwork.com/a"), "https://chlatwork.com/a");
  assert.equal(publicAddress("http://localhost:3001/a"), "http://localhost:3001/a");
});
