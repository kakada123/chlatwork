import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { FIREWORKS, MESSAGES, STORY_END, compose, createClock, messageProgress, sample } from "../app/lib/christmas/cinematic-timeline.ts";
import { socialPolicy } from "../app/lib/social-preview.ts";

const read = (path: string) => readFileSync(path, "utf8");

test("the private words are kept exactly as they were written", () => {
  const words = read("app/components/christmas/RomanticMessage.vue").replace(/<br>/g, "\n").replace(/<[^>]+>/g, "");
  for (const line of [
    "Our First Christmas", "27 May 2026", "ថ្ងៃដែលយើងបានជួបគ្នា\nហើយឥឡូវនេះ យើងនៅទីនេះ។", "25 December 2026", "Christmas ដំបូងរបស់យើង។ 🎄",
    "បងមិនដឹងថាយើងនឹងបានឆ្លងកាត់\nChristmas ជាមួយគ្នាប៉ុន្មានដងទេ", "តែបើឲ្យបងជ្រើសរើស", "បងចង់ឲ្យគ្រប់ Christmas\nដែលនៅសល់ក្នុងជីវិតបង", "សុទ្ធតែមានអូន។ ❤️",
    "Merry Christmas,", "O Neth ❤️", "ពៅមាស ប្រពន្ធរបស់ប្ដី", "Forever your B Kakada.",
  ]) assert.ok(words.includes(line), line);
});

test("messages take turns, and the last greeting stays for good", () => {
  for (let time = 0; time < 120; time += 0.1) {
    assert.ok(messageProgress(time).filter((lines) => lines > 0).length <= 1, `two messages at ${time}`);
  }
  assert.deepEqual(messageProgress(0), [0, 0, 0, 0, 0]);
  assert.deepEqual(messageProgress(3600), [-1, -1, -1, -1, 4]);
  assert.ok(MESSAGES.at(-1)!.lines.at(-1)! < STORY_END);
  assert.equal(FIREWORKS.filter((work) => work.kind === "heart").length, 1);
});

test("the camera moves smoothly on phones and wide screens", () => {
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]] as const) {
    const { shot } = compose(width, height);
    for (const track of [shot.x, shot.y, shot.zoom]) {
      const values = track.map(([, value]) => value);
      for (let time = 0; time < 60; time += 0.05) {
        const value = sample(track, time);
        assert.ok(value >= Math.min(...values) - 1e-6 && value <= Math.max(...values) + 1e-6);
        assert.ok(Math.abs(sample(track, time + 0.05) - value) < 12);
      }
    }
  }
});

test("time spent in a hidden tab does not skip the story", () => {
  const clock = createClock();
  clock.tick(0);
  clock.tick(50);
  clock.pause();
  clock.tick(60_000);
  clock.tick(60_050);
  assert.ok(Math.abs(clock.time - 0.1) < 1e-9);
});

test("one touch starts the film and its music together", () => {
  const experience = read("app/components/christmas/ChristmasExperience.vue");
  assert.match(experience, /function begin\(\) \{[\s\S]*music\.value\?\.start\(\);[\s\S]*stage\.begin\(\)/);
  // Web Audio is silenced by an iPhone's ring switch; a plain audio element is not.
  assert.doesNotMatch(read("app/components/christmas/MusicController.vue"), /AudioContext/);
});

test("the page is unlisted, isolated and shares its own card without the private message", () => {
  const page = read("app/pages/merry-christmas/o-neth.vue");
  assert.match(page, /layout: false, blankCanvas: true, localOnly: true/);
  assert.match(page, /noindex, nofollow, noarchive/);
  assert.match(page, /<LazyChristmasExperience/);
  assert.doesNotMatch(page, /[\u1780-\u17ff]/);
  assert.match(read("nuxt.config.ts"), /"\/merry-christmas\/\*\*"[\s\S]{0,120}noarchive/);
  assert.doesNotMatch(read("app/data/site-routes.ts"), /merry-christmas/);
  assert.equal(socialPolicy("/merry-christmas/o-neth").ownImage, true);
  assert.ok(existsSync("public/images/love/merry-christmas-share.jpg"));
  assert.ok(existsSync("public/audio/christmas.mp3"));
});
