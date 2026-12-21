import { _electron } from "playwright-core";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
  page.on("pageerror", (e) => console.error(e.message));
  await page
    .getByRole("heading", { name: "Dashboard" })
    .waitFor({ timeout: 6000 });
  assert.equal(await page.locator(".nav").count(), 12);
  await page.screenshot({ path: resolve("../.tmp/news.png") });
  for (const b of await page.locator(".nav").all()) {
    const title = (await b.innerText()).replace(/1$/, "").trim();
    await b.click();
    assert.equal(await page.locator("h1").innerText(), title);
  }
  await page.locator(".nav").nth(4).click();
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
  await page.getByText("Approve & publish", { exact: true }).waitFor();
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
  await page.locator(".drawer button").first().click();
  await page.getByText("News Sources", { exact: true }).first().click();
  await page
    .getByPlaceholder("https://publisher.example/rss")
    .fill("https://publisher.example/rss");
  await page.getByLabel("Publisher", { exact: true }).fill("Fixture");
  await page.getByText("I checked", { exact: false }).click();
  await page.getByText("Save source").click();
  await page.getByText("Source saved").waitFor({ timeout: 4000 });
  await page.locator(".nav").nth(10).click();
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
  await page.locator(".nav").nth(8).click();
  await page.getByPlaceholder("@channel").fill("@tamtornkh");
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
  await page
    .getByText("Approve & publish", { exact: true })
    .click({ timeout: 5000 });
  await page
    .getByRole("status")
    .filter({ hasText: "Published" })
    .waitFor({ timeout: 5000 });
  await page.locator(".nav").nth(10).click();
  await page.getByText("Disconnect ChlatWork", { exact: true }).click();
  await page
    .getByText("Sign in to ChlatWork", { exact: true })
    .waitFor({ timeout: 5000 });
  console.log("Mock ChlatWork login and disconnect passed");
  console.log("Electron sandbox, navigation and source persistence passed");
} finally {
  await app.close();
}
