/**
 * Story to Soundscape in a real browser against a production build: analysis, review, generation, the
 * multi-track mix and its exports. It also proves the cost promise: an unchanged production never
 * reaches a provider twice. Build first (see docs/VOICE_STUDIO.md), then:
 * node tests/e2e/voice-soundscape.e2e.mjs
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { unzipSync } from "fflate";
import { chromium } from "playwright-core";

const root = resolve(import.meta.dirname, "../..");
const work = join(root, ".tmp/voice-production");
const output = process.env.VOICE_E2E_BUILD ?? join(work, "output");
const shots = join(work, "shots");
mkdirSync(shots, { recursive: true });
const apiPort = 3341;
const webPort = 3342;
const origin = `http://localhost:${webPort}`;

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
  while (!(await Promise.resolve().then(check).catch(() => false))) {
    if (Date.now() > end || children.some((child) => child.exitCode !== null)) throw new Error(message);
    await new Promise((done) => setTimeout(done, 100));
  }
}
const made = async () => (await fetch(`http://127.0.0.1:${apiPort}/sounds`)).json();
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = `${encode({ alg: "none" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 86_400 })}.x`;

const script = `ជំពូកទី ១
ឈុតទី ១
ពូសៅ: ឯងមករកបន្ទប់ជួលមែនទេ?
តួឯក: បាទពូ! នៅមានបន្ទប់ទំនេរទេ?
ឈុតទី ២
ពូសៅ: មាន... តែបន្ទប់លេខ ១៣។
តួឯក: ខ្ញុំយកបន្ទប់នោះ។`;

let browser;
let page;
const steps = [];
async function step(name, run) {
  const at = Date.now();
  await run();
  steps.push(name);
  console.log(`ok   ${name} (${((Date.now() - at) / 1000).toFixed(1)}s)`);
}
try {
  await until(() => log.includes("ready"), "API did not start");
  await until(async () => (await fetch(`${origin}/api/auth/me`)).status === 401, "Web server did not start");
  browser = await chromium.launch();
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await context.addCookies([
    { name: "chlatwork_access_token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
    { name: "app-locale", value: "en", url: origin },
  ]);
  await context.route((url) => !["localhost"].includes(url.hostname) && url.protocol.startsWith("http"), (route) => route.abort());
  context.setDefaultTimeout(8_000);
  page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => /\[Vue warn\]|Hydration/.test(message.text()) && problems.push(message.text()));
  const button = (name) => page.getByRole("button", { name });
  const dialog = (name) => page.getByRole("dialog", { name });
  const download = async (click) => {
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), click()]);
    return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
  };
  const ready = (count) => until(async () => (await page.locator(".vp-cue.is-ready").count()) === count, `expected ${count} ready sounds in the scene`);

  await step("record a two-scene story", async () => {
    await page.goto(`${origin}/tools/text-to-voice`, { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: "Story & Animation" }).click();
    await page.locator('[data-template="blank"]').waitFor();
    await page.getByRole("button", { name: /^(×|Close|Dismiss)/ }).last().click();
    await page.locator('[data-template="blank"]').click();
    await page.getByLabel("Project title").fill("Room 13");
    await button("Paste a script").click();
    await page.getByLabel("Script", { exact: true }).last().fill(script);
    await button("Use this script").click();
    await button(/^Generate all · 4$/).click();
    await until(async () => (await button(/^Generate all · 0$/).count()) === 1, "Lines were not generated");
    // Without sound the scene keeps the single-track timeline.
    assert.equal(await page.locator(".vp-mixer").count(), 0);
  });

  await step("one analysis proposes sounds, and nothing is generated until it is approved", async () => {
    await button("Story to Soundscape").click();
    const plan = dialog("Story to Soundscape");
    await plan.getByText("1 analysis request for 2 new or changed scenes.").waitFor();
    await plan.getByRole("button", { name: "Suggest sounds" }).click();
    await plan.locator(".vp-plan li.is-proposed").nth(3).waitFor();
    // The cue tied to no line was dropped by the API, so each scene has a bed and one effect.
    assert.equal(await plan.locator(".vp-plan li").count(), 4);
    await plan.getByText("Every scene here is already analysed. Nothing to request.").waitFor();
    // Two scenes share one rain bed and one door: four cues, two requests.
    const estimate = plan.locator(".vp-estimate");
    await estimate.waitFor();
    assert.match(await estimate.innerText(), /Requests: 2 · Cost: about \$0\.0\d+ · Reused from library: 0 · Saved: \$0\.0[1-9]/);
    const { sounds, plans } = await made();
    assert.deepEqual([sounds.length, plans.length], [0, 1]);
    await page.screenshot({ path: join(shots, "soundscape-plan.png") });
  });

  await step("generate all: two requests cover four cues", async () => {
    const plan = dialog("Story to Soundscape");
    await plan.getByRole("button", { name: "Generate all" }).click();
    await until(async () => (await plan.locator(".vp-plan li.is-ready").count()) === 4, "Sounds were not generated");
    const { sounds } = await made();
    assert.deepEqual(sounds.map((sound) => sound.kind).sort(), ["ambience", "sfx"]);
    assert.equal(await plan.getByRole("button", { name: "Generate missing · 0" }).isDisabled(), true);
    await plan.getByRole("button", { name: "Close" }).click();
    await ready(2);
  });

  await step("the scene becomes a multi-track mix that plays", async () => {
    const mixer = page.locator(".vp-mixer");
    await mixer.waitFor();
    assert.deepEqual(await mixer.locator(".vp-mixer-names span").allInnerTexts().then((names) => names.slice(1)), ["Voice", "Effects", "Ambience"]);
    assert.equal(await mixer.locator(".vp-lane").nth(0).locator(".vp-clip").count(), 2);
    assert.equal(await mixer.locator(".vp-clip.is-cue svg").count(), 2, "generated sounds must show their waveform");
    await button("Preview scene").click();
    const audio = page.locator(".vp-bar audio");
    await until(async () => (await audio.getAttribute("src"))?.startsWith("blob:"), "The mix was not rendered");
    const info = await page.evaluate(async (src) => {
      const bytes = await (await fetch(src)).arrayBuffer();
      const view = new DataView(bytes);
      const buffer = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes.slice(0));
      const voiceOnly = (buffer.duration * 1000) | 0;
      let low = 0;
      // The 110 Hz rain bed is not in any voice tone. Its energy shows the bed is really in the mix.
      const data = buffer.getChannelData(0);
      for (let i = 0; i < 44100 && i < data.length; i++) low += data[i] * Math.sin((2 * Math.PI * 110 * i) / 44100);
      return { channels: view.getUint16(22, true), rate: view.getUint32(24, true), ms: voiceOnly, bed: Math.abs(low) / 44100 };
    }, await audio.getAttribute("src"));
    assert.deepEqual([info.channels, info.rate], [2, 44100]);
    assert.ok(info.ms > 2000, "the mix is too short: " + info.ms);
    assert.ok(info.bed > 0.01, "the ambience bed is missing from the mix: " + info.bed);
    await page.screenshot({ path: join(shots, "soundscape-mixer.png") });
  });

  await step("placement, volume and speed are local: no request, and undo works", async () => {
    const before = (await made()).sounds.length;
    await page.locator(".vp-cue.is-ready .vp-cue-pick").nth(1).click();
    const offset = page.getByLabel("Offset (ms)");
    assert.equal(await offset.inputValue(), "-200");
    await offset.fill("450");
    await offset.press("Tab");
    await page.getByLabel(/^Volume/).fill("0.4");
    await page.getByLabel(/^Speed and pitch/).fill("1.3");
    await ready(2);
    // Dragging the clip on its track moves it in time.
    const clip = page.locator(".vp-lane .vp-clip.is-cue").first();
    const box = await clip.boundingBox();
    await page.mouse.move(box.x + 4, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 94, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    assert.equal(await offset.inputValue(), "2450");
    await page.locator(".vp-mixer-names").click();
    await page.keyboard.press("Control+z");
    assert.equal(await offset.inputValue(), "450");
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await offset.inputValue(), "2450");
    assert.equal((await made()).sounds.length, before);
  });

  await step("the same sound asked for again comes from the library", async () => {
    const before = (await made()).sounds.length;
    await button("Add Effect").click();
    await page.locator(".vp-inspector").getByLabel(/^Sound description/).fill("old wooden DOOR  creaks");
    // The same words at another length would be a different sound.
    await page.getByLabel("Generated length (s)").fill("2");
    await page.getByLabel("Generated length (s)").press("Tab");
    await page.getByText("Already in your library. No request needed.").waitFor();
    await page.locator(".vp-inspector").getByRole("button", { name: "Generate", exact: true }).click();
    await ready(3);
    assert.equal((await made()).sounds.length, before);
    // A reload keeps every sound, and asks no provider for anything.
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await ready(3);
    await button("Story to Soundscape").click();
    const plan = dialog("Story to Soundscape");
    await plan.getByText("Every scene here is already analysed. Nothing to request.").waitFor();
    assert.equal(await plan.getByRole("button", { name: "Generate missing · 0" }).isDisabled(), true);
    await plan.getByRole("button", { name: "Close" }).click();
    const after = await made();
    assert.deepEqual([after.sounds.length, after.plans.length], [before, 1]);
  });

  await step("a failed sound is reported and the library manages what exists", async () => {
    await button("Add Effect").click();
    await page.locator(".vp-inspector").getByLabel(/^Sound description/).fill("refuse this sound");
    await page.getByText(/^1 request · about \$/).waitFor();
    await page.locator(".vp-inspector").getByRole("button", { name: "Generate", exact: true }).click();
    // Four attempts with backoff would take minutes. The first failure already shows as waiting to retry.
    await until(async () => (await page.locator(".vp-cue.is-pending").count()) === 1, "The failed sound did not stay queued");
    await page.locator(".vp-inspector").getByRole("button", { name: "Cancel" }).click();
    await page.locator(".vp-inspector").getByRole("button", { name: "Remove" }).click();
    await button("Library").click();
    const library = dialog("Sound library");
    await library.locator(".vp-assets li").nth(1).waitFor();
    assert.equal(await library.locator(".vp-assets li").count(), 2);
    assert.equal(await library.locator(".vp-asset-wave").count(), 2);
    await library.getByLabel("Search").fill("rain");
    assert.equal(await library.locator(".vp-assets li").count(), 1);
    await library.getByRole("button", { name: "Favourite", exact: true }).click();
    await library.getByLabel("Collection", { exact: true }).last().fill("Weather");
    await library.getByLabel("Collection", { exact: true }).last().press("Tab");
    await library.getByText(/^Spent today: \$0\.0[1-9]/).waitFor();
    await page.screenshot({ path: join(shots, "soundscape-library.png") });
    const file = await download(() => library.getByRole("button", { name: "Download" }).click());
    assert.equal(file.bytes.subarray(0, 4).toString(), "RIFF");
    await library.getByRole("button", { name: "Close" }).click();
  });

  await step("export: timeline JSON, stems and a package another tool can rebuild", async () => {
    await button("Export").click();
    const exporter = dialog("Export");
    const timeline = JSON.parse((await download(() => exporter.getByRole("button", { name: "Timeline JSON" }).click())).bytes.toString());
    assert.equal(timeline.format, "chlatwork-audio-timeline");
    assert.deepEqual(timeline.tracks.map((track) => [track.id, track.clips.length]), [["voice", 4], ["sfx", 3], ["ambience", 1], ["music", 0]]);
    const bed = timeline.tracks[2].clips[0];
    assert.ok(bed.loop && bed.durationMs > 4000 && bed.path.startsWith("sounds/ambience/"), JSON.stringify(bed));
    const voice = timeline.tracks[0].clips[0];
    assert.match(voice.id, /^dlg-\d{4}$/);
    assert.ok(voice.actor && voice.sceneId && voice.path.endsWith(".wav"));
    const moved = timeline.tracks[1].clips.find((clip) => clip.volume === 0.4);
    assert.deepEqual([moved.rate, moved.startMs], [1.3, 2450]);

    const zip = unzipSync(new Uint8Array((await download(() => exporter.getByRole("button", { name: /^Full package/ }).click())).bytes));
    const names = Object.keys(zip).map((name) => name.replace(/^[^/]+\//, ""));
    for (const name of ["timeline.json", "manifest.json", "subtitles.srt", "full.wav", "stems/voice.wav", "stems/sound.wav", bed.path, voice.path])
      assert.ok(names.includes(name), `${name} is missing from ${names.join(", ")}`);
    const full = zip[Object.keys(zip).find((name) => name.endsWith("/full.wav"))];
    assert.equal(new DataView(full.buffer, full.byteOffset).getUint32(24, true), 44100);
    assert.equal((await made()).sounds.length, 3, "exporting may not request anything");
  });

  assert.deepEqual(problems, []);
  console.log(`\n${steps.length} journeys passed. Screenshots in ${shots}`);
} catch (error) {
  console.error(`\nfailed after: ${steps.at(-1) ?? "start"}`);
  console.error(error);
  for (const [index, tab] of (page?.context().pages() ?? []).entries())
    await tab.screenshot({ path: join(shots, `failure-sound-${index + 1}.png`) }).catch(() => {});
  console.error(log.split("\n").slice(-15).join("\n"));
  process.exitCode = 1;
} finally {
  await browser?.close();
  for (const child of children) child.kill();
}
