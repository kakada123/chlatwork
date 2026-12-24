import { _electron } from "playwright-core";
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import electron from "electron";
import assert from "node:assert/strict";
delete process.env.ELECTRON_RUN_AS_NODE;
const profile = mkdtempSync(resolve("../.tmp/news-profile-"));
const db = new DatabaseSync(resolve(profile, "news.sqlite"));
db.exec(readFileSync("migrations/001.sql", "utf8"));
const source = {
  url: "https://fixture.example/feed",
  publisher: "Fixture",
  category: "Cambodia",
  terms: true,
  rights: false,
  enabled: true,
};
const story = {
  title: "Local fixture",
  publisher: "Fixture",
  feed: source.url,
  url: "https://fixture.example/story",
  category: "Cambodia",
  date: Date.now(),
  content: "Fixture content",
  images: [],
  score: 80,
};
const draft = {
  headline: "ព័ត៌មានថ្មីប្រចាំថ្ងៃនៅកម្ពុជា",
  paragraphs: ["នេះជាអត្ថបទសម្រាប់សាកល្បង។", "សូមពិនិត្យព័ត៌មានមុនផ្សាយ។"],
  tags: ["#ព័ត៌មាន"],
  risks: [],
  category: "Cambodia",
  duplicate: 0,
};
const channel = {
  chat: "@fixture",
  enabled: true,
  categories: ["Cambodia"],
  auto: false,
  format: "Compact",
  brand: "ChlatWork News Studio",
  limit: 2,
  interval: 15,
};
db.prepare("INSERT INTO sources(url,data) VALUES(?,?)").run(
  source.url,
  JSON.stringify(source),
);
db.prepare("INSERT INTO channels VALUES(?,?)").run(
  channel.chat,
  JSON.stringify(channel),
);
db.prepare("INSERT INTO stories(url,data,draft) VALUES(?,?,?)").run(
  story.url,
  JSON.stringify(story),
  JSON.stringify(draft),
);
db.exec(
  "INSERT INTO jobs(story,chat,status,due) VALUES(1,'@fixture','Review',0)",
);
db.close();
const app = await _electron.launch({
  executablePath: process.argv[2] || electron,
  args: ["--user-data-dir=" + profile, ...(process.argv[2] ? [] : ["."])],
  timeout: 18000,
});
try {
  const page = await app.firstWindow({ timeout: 12000 });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => console.error(e.message));
  await page
    .getByRole("heading", { name: "Dashboard" })
    .waitFor({ timeout: 6000 });
  assert.equal(await page.locator(".nav").count(), 13);
  // The v1 fixture was upgraded in place with a restorable copy beside it.
  assert.ok(existsSync(resolve(profile, "news-before-v3.sqlite")));
  assert.equal(await page.title(), "ChlatWork Viral Content Studio");
  await page.screenshot({ path: resolve("../.tmp/viral-dashboard.png") });
  for (const b of await page.locator(".nav").all()) {
    const title = (await b.innerText()).replace(/1$/, "").trim();
    await b.click();
    assert.equal(await page.locator("h1").innerText(), title);
  }
  const background = () =>
    page
      .locator(".shell")
      .evaluate((shell) => getComputedStyle(shell).backgroundColor);
  await page.emulateMedia({ colorScheme: "light" });
  const light = await background();
  await page.emulateMedia({ colorScheme: "dark" });
  assert.notEqual(await background(), light);
  await page.emulateMedia({ colorScheme: null });
  await page.locator(".nav").nth(4).click();
  const all = page.getByLabel("Select all");
  const one = page.getByLabel("Select post 1", { exact: true });
  await all.check();
  assert.ok(await one.isChecked());
  await page.getByText("Schedule 1 post", { exact: true }).waitFor();
  await page.screenshot({ path: resolve("../.tmp/viral-select.png") });
  await one.uncheck();
  assert.equal(await all.isChecked(), false);
  assert.equal(await page.getByText("Schedule 1 post").count(), 0);
  await page.locator("button.line").first().click();
  await page.locator(".telegram img").waitFor({ timeout: 9000 });
  const data = await page.locator(".telegram img").getAttribute("src");
  writeFileSync(
    resolve("../.tmp/news-card.jpg"),
    Buffer.from(data.split(",")[1], "base64"),
  );
  assert.equal(
    await page.locator(".post-text").innerText(),
    draft.paragraphs.join(" "),
  );
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [path],
    });
  }, resolve("../.tmp/news-card.jpg"));
  const initial = await page.locator(".telegram img").getAttribute("src");
  await page.getByText("Choose photo", { exact: true }).click();
  await page.waitForFunction(
    (src) => {
      const img = document.querySelector(".telegram img");
      return img && img.src !== src;
    },
    initial,
    { timeout: 6000 },
  );
  await page.locator(".drawer textarea").fill("នេះជាអត្ថបទខ្លីសម្រាប់សាកល្បង។");
  await page.getByText("Save caption", { exact: true }).click();
  await page.getByText("Publish now", { exact: true }).waitFor();
  await page.waitForFunction(
    () => !document.querySelector(".drawer .primary").disabled,
    undefined,
    { timeout: 6000 },
  );
  assert.equal(
    await page.locator(".post-text").innerText(),
    "នេះជាអត្ថបទខ្លីសម្រាប់សាកល្បង។",
  );
  await page
    .locator(".telegram")
    .screenshot({ path: resolve("../.tmp/compact.png") });
  // Schedule in the configured timezone, inspect the calendar, then cancel.
  await page
    .locator('.drawer input[type="datetime-local"]')
    .fill(new Date(Date.now() + 31 * 3600000).toISOString().slice(0, 16));
  await page.getByText("Schedule", { exact: true }).click();
  await page.locator(".drawer").waitFor({ state: "detached", timeout: 4000 });
  await page.locator(".nav").nth(6).click();
  await page.getByText("Calendar", { exact: true }).click();
  const entry = page.locator(".calendar button").first();
  if (!(await entry.count())) await page.getByLabel("Next month").click();
  await entry.waitFor({ timeout: 4000 });
  await page.screenshot({ path: resolve("../.tmp/viral-calendar.png") });
  await entry.click();
  await page.getByText("Cancel schedule", { exact: true }).click();
  await page.locator(".drawer").waitFor({ state: "detached", timeout: 4000 });

  // Conditional fields, live summary and persistence of automation settings.
  await page.locator(".nav").nth(12).click();
  const summary = page.getByTestId("summary");
  assert.match(await summary.innerText(), /Nothing is published automatically/);
  assert.ok(await page.getByLabel("Publishing mode").isDisabled());
  await page.getByLabel("Enable auto publish").check();
  await page.getByLabel("Publishing interval", { exact: true }).waitFor();
  await page
    .getByLabel("Publishing interval", { exact: true })
    .selectOption("custom");
  await page.getByLabel("Publishing interval in minutes").fill("7");
  assert.match(await summary.innerText(), /every 7 minutes/);
  await page.screenshot({
    path: resolve("../.tmp/viral-automation.png"),
    fullPage: true,
  });
  await page.getByLabel("Publishing mode").selectOption("immediate");
  assert.equal(
    await page.getByLabel("Publishing interval", { exact: true }).count(),
    0,
  );
  await page.getByText("Save automation", { exact: true }).click();
  await page.getByText("Automation saved.").waitFor({ timeout: 4000 });
  assert.match(await summary.innerText(), /What happens now/i);
  await page.getByLabel("Enable auto publish").uncheck();
  await page.getByText("Save automation", { exact: true }).click();
  await page.getByText("Unsaved changes").waitFor({ state: "detached" });
  await page.getByText("Content Sources", { exact: true }).first().click();
  await page
    .getByPlaceholder("https://publisher.example/rss")
    .fill("https://publisher.example/rss");
  await page.getByLabel("Publisher", { exact: true }).fill("Fixture");
  await page.getByText("I checked", { exact: false }).click();
  await page.getByText("Save source").click();
  await page.getByText("Source saved").waitFor({ timeout: 4000 });
  const terms = page.getByLabel(/I checked the publisher/);
  if (await terms.isChecked()) throw Error("New source starts confirmed");
  await page.locator("button.line").first().click();
  if (!(await terms.isChecked())) throw Error("Saved confirmation is lost");
  await page.getByText("Cancel", { exact: true }).click();
  await page.locator(".nav").nth(11).click();
  await page
    .getByText("Sign in to ChlatWork", { exact: true })
    .waitFor({ timeout: 5000 });
  assert.equal(
    await page.getByText("Import Gemini key from clipboard").count(),
    0,
  );
  await app.evaluate(({ session }) => {
    const profile = session.fromPartition("persist:creator-hosted");
    profile.protocol.handle(
      "https",
      () =>
        new Response("<html>Fixture</html>", {
          headers: { "content-type": "text/html" },
        }),
    );
    profile.fetch = async (url, opts) => {
      if (
        String(url).endsWith("/telegram/check") &&
        JSON.parse(opts.body).chat === "@tamtornkh"
      )
        return Response.json({ channelId: "-10012345678" });
      if (
        String(url).endsWith("/telegram/publish") &&
        opts.body.get("chat") === "-10012345678" &&
        opts.body.get("text") === "នេះជាអត្ថបទខ្លីសម្រាប់សាកល្បង។" &&
        opts.body.get("photos")?.type === "image/jpeg"
      )
        return Response.json({ receipt: "456" });

      if (!String(url).endsWith("/api/auth/me"))
        throw Error("Unexpected request");
      return Response.json({ user: { id: "fixture" } });
    };
  });
  await page.getByText("Sign in to ChlatWork", { exact: true }).click();
  await page
    .getByText("Disconnect ChlatWork", { exact: true })
    .waitFor({ timeout: 9000 });
  await page.locator(".nav").nth(9).click();
  await page.getByPlaceholder("@channel").fill("@tamtornkh");
  assert.equal(await page.getByText("Require manual approval").count(), 0);
  await page.getByLabel("Automation settings").selectOption({ index: 1 });
  await page.getByText("Require manual approval").waitFor();
  await page.screenshot({
    path: resolve("../.tmp/viral-channel.png"),
    fullPage: true,
  });
  await page.getByLabel("Automation settings").selectOption({ index: 0 });
  await page.getByText("Test connection", { exact: true }).click();
  await page
    .getByText("Bot can publish to @tamtornkh")
    .waitFor({ timeout: 4000 });
  await page.getByText("Save channel", { exact: true }).click();
  await page
    .getByText("Channel saved.", { exact: false })
    .waitFor({ timeout: 4000 });
  await page.locator(".nav").nth(4).click();
  await page.locator("button.line").filter({ hasText: "@tamtornkh" }).click();
  await page.locator(".telegram img").waitFor({ timeout: 6000 });
  await page.locator(".drawer textarea").fill("នេះជាអត្ថបទខ្លីសម្រាប់សាកល្បង។");
  await page.getByText("Save caption", { exact: true }).click();
  await page.getByText("Publish now", { exact: true }).click({ timeout: 5000 });
  await page
    .getByRole("status")
    .filter({ hasText: "Published" })
    .waitFor({ timeout: 5000 });
  await page.locator(".nav").nth(11).click();
  await page.getByText("Disconnect ChlatWork", { exact: true }).click();
  await page
    .getByText("Sign in to ChlatWork", { exact: true })
    .waitFor({ timeout: 5000 });
  console.log("Mock ChlatWork login and disconnect passed");
  console.log("Electron sandbox, navigation and source persistence passed");
} finally {
  await app.close();
}
