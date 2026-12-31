/**
 * The production studio from a pasted script to a game package, in a real browser against a production build.
 * Build first (see docs/VOICE_STUDIO.md), then: node tests/e2e/voice-production.e2e.mjs
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { unzipSync } from "fflate";
import { chromium } from "playwright-core";

const root = resolve(import.meta.dirname, "../..");
const work = join(root, ".tmp/voice-production");
const output = process.env.VOICE_E2E_BUILD ?? join(work, "output");
const shots = join(work, "shots");
mkdirSync(shots, { recursive: true });
const apiPort = 3331;
const webPort = 3332;
const origin = `http://localhost:${webPort}`;
const page_ = `${origin}/tools/text-to-voice`;

const children = [
  spawn(join(root, "api/node_modules/.bin/ts-node"), ["--transpile-only", "test/voice-production-api.ts"], {
    cwd: join(root, "api"),
    env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(apiPort) },
  }),
  spawn(process.execPath, [join(output, "server/index.mjs")], {
    env: { PATH: process.env.PATH, NODE_ENV: "production", PORT: String(webPort), HOST: "127.0.0.1", NUXT_AUTH_API_BASE_URL: `http://127.0.0.1:${apiPort}` },
  }),
];
let log = "";
for (const child of children) for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => (log += data));
async function until(check, message, timeout = 20_000) {
  const end = Date.now() + timeout;
  if (children.some((child) => child.exitCode !== null)) throw new Error("A server stopped");
  while (!(await Promise.resolve().then(check).catch(() => false))) {
    if (Date.now() > end || children.some((child) => child.exitCode !== null)) throw new Error(message);
    await new Promise((done) => setTimeout(done, 100));
  }
}
const calls = async () => (await fetch(`http://127.0.0.1:${apiPort}/calls`)).json();
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = `${encode({ alg: "none" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 86_400 })}.x`;

const script = `ជំពូកទី ១
ឈុតទី ១
យប់នោះ ភ្លៀងធ្លាក់ខ្លាំង។
ពូសៅ: ឯងមករកបន្ទប់ជួលមែនទេ?
តួឯក: បាទពូ! នៅមានបន្ទប់ទំនេរទេ?
ពូសៅ: មាន... តែបន្ទប់លេខ ១៣។
ឈុតទី ២
យាយ: ក្មួយអើយ កុំទៅបន្ទប់នោះ!
ក្មេងស្រី (ខ្សឹប): បងមកលេងជាមួយខ្ញុំទេ?
ខ្មោច: ទ្វារបិទហើយ...`;

let browser;
const steps = [];
async function step(name, work) {
  const at = Date.now();
  await work();
  steps.push(name);
  console.log(`ok   ${name} (${((Date.now() - at) / 1000).toFixed(1)}s)`);
}
let page;
try {
  await until(() => log.includes("ready"), "API did not start");
  await until(async () => (await fetch(`${origin}/api/auth/me`)).status === 401, "Web server did not start");
  browser = await chromium.launch();
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await context.addCookies([
    { name: "chlatwork_access_token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
    { name: "app-locale", value: "en", url: origin },
  ]);
  // Analytics and sign-in widgets are not part of this journey.
  await context.route((url) => !["localhost"].includes(url.hostname) && url.protocol.startsWith("http"), (route) => route.abort());
  context.setDefaultTimeout(8_000);
  page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => /\[Vue warn\]|Hydration/.test(message.text()) && problems.push(message.text()));
  const button = (name) => page.getByRole("button", { name });
  const states = () => page.locator(".vp-clip.is-missing").count();
  const allReady = () => until(async () => (await button(/^Generate all · 0$/).count()) === 1, "Lines were not generated");
  const download = async (click) => {
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), click()]);
    return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
  };

  await step("create a story project from a blank start", async () => {
    await page.goto(page_, { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: "Story & Animation" }).click();
    await page.locator('[data-template="khmer-story"]').waitFor();
    // The cookie notice covers the bottom controls until it is answered.
    await page.getByRole("button", { name: /^(×|Close|Dismiss)/ }).last().click();
    await page.screenshot({ path: join(shots, "home.png") });
    await page.locator('[data-template="blank"]').click();
    await page.getByLabel("Project title").fill("Room 13");
  });
  await step("paste a script with six speakers and cast them", async () => {
    await button("Paste a script").click();
    await page.getByLabel("Script", { exact: true }).last().fill(script);
    await page.getByText("6 speakers · 7 lines").waitFor();
    assert.equal(await page.locator("[data-speaker]").count(), 6);
    assert.match(await page.locator('[data-speaker="យាយ"]').innerText(), /Yeay Phal/, "the suggestion must be visible");
    const row = page.locator('[data-speaker="ខ្មោច"]');
    await row.getByRole("button", { name: /Voice for/ }).click();
    await page.getByRole("combobox").last().fill("Bopha");
    await page.keyboard.press("Enter");
    assert.match(await row.innerText(), /Bopha/);
    await page.screenshot({ path: join(shots, "import.png") });
    await button("Use this script").click();
    assert.deepEqual(
      await page.locator(".vp-cast li .min-w-0 small").allInnerTexts(),
      ["Charon", "Fenrir", "Puck", "Aoede", "Leda", "Aoede"],
      "the cast must be what the dialog showed",
    );
    assert.equal((await calls()).length, 0, "nothing may be generated before it is asked for");
  });
  await step("generate every line with its own voice", async () => {
    await button(/^Generate all · 7$/).click();
    await allReady();
    const made = await calls();
    assert.equal(made.length, 7);
    assert.ok(new Set(made.map((call) => call.voice)).size >= 5);
    assert.equal(made.find((call) => call.text.startsWith("បងមកលេង")).emotion, "whispering");
  });
  await step("change one emotion and regenerate only that line", async () => {
    await page.locator(".vp-side .vp-pick").first().click();
    await page.locator(".vp-line").nth(1).locator("textarea").click();
    await page.locator(".vp-inspector").getByRole("button", { name: /^Emotion/ }).click();
    await page.getByRole("option", { name: "Angry" }).click();
    await button(/^Generate all · 1$/).waitFor();
    assert.equal(await states(), 1);
    await button(/^Generate all · 1$/).click();
    await allReady();
    const made = (await calls()).slice(7);
    assert.deepEqual(made.map((call) => [call.text, call.emotion]), [["ឯងមករកបន្ទប់ជួលមែនទេ?", "angry"]]);
    assert.equal(await page.locator(".vp-takes li").count(), 2);
  });
  await step("choose an earlier take, then go back, without a request", async () => {
    const takes = page.locator(".vp-takes li");
    await takes.nth(0).getByRole("button", { name: "Use" }).click();
    await until(async () => (await takes.nth(0).getAttribute("class")).includes("is-active"), "take not chosen");
    await takes.nth(1).getByRole("button", { name: "Use" }).click();
    assert.equal((await calls()).length, 8);
  });
  await step("preview the complete scene", async () => {
    await button("Preview scene").click();
    await until(() => page.evaluate(() => {
      const audio = [...document.querySelectorAll(".vp-bar audio")][0];
      return audio && audio.duration > 3 && audio.currentTime > 0.2;
    }), "scene does not play");
    assert.equal(await page.evaluate(() => [...document.querySelectorAll("audio")].filter((audio) => !audio.paused).length), 1);
    await page.screenshot({ path: join(shots, "workspace.png") });
  });
  await step("reload without losing work", async () => {
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await allReady();
    assert.equal(await page.getByLabel("Project title").inputValue(), "Room 13");
    await page.locator(".vp-line").nth(1).locator("textarea").click();
    assert.equal(await page.locator(".vp-takes li").count(), 2);
    assert.equal((await calls()).length, 8);
  });
  await step("export the package, combined audio, subtitles and project", async () => {
    await button("Export").click();
    const zip = await download(() => button(/^Full package/).click());
    assert.equal(zip.name, "room-13.zip");
    writeFileSync(join(work, "room-13.zip"), zip.bytes);
    const files = unzipSync(new Uint8Array(zip.bytes));
    const manifest = JSON.parse(Buffer.from(files["room-13/manifest.json"]).toString());
    const lines = manifest.chapters.flatMap((chapter) => chapter.scenes).flatMap((scene) => scene.lines);
    assert.equal(lines.length, 7);
    for (const line of lines) {
      const wav = Buffer.from(files["room-13/" + line.file]);
      assert.equal(wav.subarray(0, 4).toString(), "RIFF");
      assert.equal(Math.round((wav.length - 44) / 48), line.durationMs);
    }
    assert.match(lines[1].file, /^chapter-01\/scene-01\/002-pusao\.wav$/);
    assert.match(lines[4].file, /^chapter-01\/scene-02\/001-/);
    assert.equal(Buffer.from(files["room-13/subtitles.srt"]).toString().match(/-->/g).length, 7);
    assert.ok(files["room-13/full.wav"] && files["room-13/chapter-01/scene-02/scene.wav"]);
    assert.equal((await download(() => button("Whole project").click())).bytes.subarray(0, 4).toString(), "RIFF");
    assert.match((await download(() => button("SRT").click())).bytes.toString(), /00:00:00,000 --> /);
    assert.equal(JSON.parse((await download(() => button("Project JSON").click())).bytes).title, "Room 13");
    await page.locator("dialog[open]").getByRole("button", { name: /^Format/ }).click();
    await page.getByRole("option", { name: /MP3/ }).click();
    const mp3 = await download(() => button("This scene").click());
    assert.ok(mp3.name.endsWith(".mp3") && mp3.bytes[0] === 0xff);
    await page.screenshot({ path: join(shots, "export.png") });
    await page.locator("dialog[open]").getByRole("button", { name: "Close" }).click();
  });
  await step("a reload in the middle of a job collects it instead of paying again", async () => {
    const before = (await calls()).length;
    await page.locator(".vp-line").nth(0).locator("textarea").fill("យឺតៗ ភ្លៀងនៅតែធ្លាក់។");
    await button(/^Generate all · 1$/).click();
    await until(async () => (await calls()).length === before + 1, "job did not start");
    await page.reload({ waitUntil: "domcontentloaded" });
    await allReady();
    assert.equal((await calls()).length, before + 1);
  });
  await step("a failed line is shown and retried alone, and cancel stops the run", async () => {
    const first = page.locator(".vp-line").nth(0);
    await first.locator("textarea").fill("បរាជ័យ");
    await button(/^Generate all · 1$/).click();
    await first.getByText("Failed", { exact: true }).waitFor();
    await first.locator("textarea").fill("បរាជ័យ ជួសជុល");
    await button(/^Generate all · 1$/).click();
    await allReady();
    await first.locator("textarea").fill("យឺតណាស់");
    await button(/^Generate all · 1$/).click();
    await button("Cancel").click();
    await button(/^Generate all · 1$/).waitFor();
    await until(async () => button(/^Generate all · 1$/).isEnabled(), "still busy after cancelling");
  });
  await step("a second tab cannot overwrite newer work", async () => {
    await page.getByText("Saved", { exact: true }).waitFor();
    const other = await context.newPage();
    await other.goto(page_, { waitUntil: "domcontentloaded" });
    await other.getByRole("tab", { name: "Story & Animation" }).click();
    await other.locator(".vp-project").first().click();
    await other.getByLabel("Project title").fill("Room 13 newer");
    await other.getByText("Saved", { exact: true }).waitFor();
    await page.getByLabel("Project title").fill("Room 13 older");
    await page.getByText(/Open in another tab/).waitFor();
    await other.close();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByLabel("Project title").waitFor();
    assert.equal(await page.getByLabel("Project title").inputValue(), "Room 13 newer");
  });
  await step("game template: branches, dark theme, Khmer and phone layout", async () => {
    const before = (await calls()).length;
    await page.getByRole("tab", { name: "Game Dialogue" }).click();
    await page.locator('[data-template="horror-game"]').click();
    await page.locator(".vp-side .vp-pick").nth(1).click();
    await page.locator(".vp-line").first().locator("textarea").click();
    assert.equal(await page.getByLabel("Event key").inputValue(), "door.choice");
    assert.equal(await page.getByRole("button", { name: /^Remove branch/ }).count(), 2);
    await page.getByLabel("Dialogue ID").fill("door ask");
    await page.getByLabel("Dialogue ID").press("Tab");
    assert.equal(await page.getByLabel("Dialogue ID").inputValue(), "door-ask");
    assert.equal((await calls()).length, before);
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.evaluate(() => localStorage.setItem("chlatwork-color-mode", "dark"));
    await context.addCookies([{ name: "app-locale", value: "km", url: origin }]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".vp-line").first().waitFor();
    await page.locator(".vp-line").first().locator("textarea").click();
    await page.screenshot({ path: join(shots, "game-dark-km.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: join(shots, "phone.png") });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 0, `page is ${overflow}px too wide on a phone`);
    const bar = (await page.locator(".vp-bar").boundingBox()).height;
    assert.ok(bar < 190, `the fixed bar covers ${bar}px of the script on a phone`);
  });
  await step("earlier multi-voice JSON opens as a project", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const actor = { id: "a0", name: "សុខា", gender: "male", ageGroup: "adult", provider: "gemini", voiceId: "Charon", language: "km", accent: "", texture: "", tone: "", speed: 1, pitch: 0, defaultEmotion: "natural", speakingStyle: "casual conversation", instructions: "" };
    const segment = { id: "s0", actorId: "a0", sceneId: "1", spokenText: "សួស្តី", emotion: "", actingInstructions: "", pauseBeforeMs: 0, pauseAfterMs: 0, trimStartMs: 0, trimEndMs: 0, confirmed: true, take: "" };
    await page.locator(".studio-tabs button").first().click();
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "old.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ original: "x", mode: "multi", actors: [actor], segments: [segment], notes: [], dictionary: [], trim: false, compress: false, verify: false })),
    });
    await page.locator(".vp-line").first().waitFor();
    assert.equal(await page.locator(".vp-line textarea").first().inputValue(), "សួស្តី");
  });
  assert.deepEqual(problems, []);
  console.log(`\n${steps.length} journeys passed. Screenshots in ${shots}`);
} catch (error) {
  console.error(`\nfailed after: ${steps.at(-1) ?? "start"}`);
  console.error(error);
  // Every open tab: the one that failed is not always the first.
  for (const [index, tab] of (page?.context().pages() ?? []).entries())
    await tab.screenshot({ path: join(shots, `failure-${index + 1}.png`) }).catch(() => {});
  console.error(log.split("\n").slice(-15).join("\n"));
  process.exitCode = 1;
} finally {
  await browser?.close();
  for (const child of children) child.kill();
}
