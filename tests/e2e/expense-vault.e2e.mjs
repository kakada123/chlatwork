/**
 * Browser journeys for encrypted expenses, run against a production build and a disposable API.
 * See docs/encryption/testing.md for the two commands that have to be running or built first.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, devices } from "playwright-core";

const root = resolve(import.meta.dirname, "../..");
const output = process.env.EXPENSE_VAULT_E2E_BUILD ?? join(root, ".tmp/e2ee/output");
const stack = join(root, ".tmp/expense-vault-serve");
const shots = join(root, ".tmp/e2ee/shots");
const port = 3218;
const origin = `http://localhost:${port}`;
const tracker = `${origin}/tools/expense-tracker`;
const users = JSON.parse(readFileSync(join(stack, "users.json"), "utf8"));
mkdirSync(shots, { recursive: true });

const server = spawn(process.execPath, [join(output, "server/index.mjs")], {
  env: {
    PATH: process.env.PATH, NODE_ENV: "production", PORT: String(port), HOST: "127.0.0.1",
    NUXT_AUTH_API_BASE_URL: "http://127.0.0.1:3302",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
for (const stream of [server.stdout, server.stderr]) stream.on("data", (data) => (serverLog += data));

async function until(check, message, timeout = 30_000) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await check().catch(() => false)) return;
    if (Date.now() > end) throw new Error(message);
    await new Promise((done) => setTimeout(done, 200));
  }
}

const today = new Date().toLocaleDateString("en-CA");
const passphrases = ["correct horse battery staple", "violet lantern orbit meadow", "quiet copper river thunder"];
const rowsFor = (count, label) =>
  Array.from({ length: count }, (_, index) => ({
    type: index % 4 === 3 ? "income" : "expense", date: today,
    category: index % 4 === 3 ? "Salary" : "Food", note: `${label}-legacy-${index}`, showNote: true,
    amount: `${index + 1}.25`,
  }));

async function call(user, method, path, body) {
  const response = await fetch(`${origin}/api/expenses${path}`, {
    method,
    headers: { cookie: `chlatwork_access_token=${user.accessToken}`, "content-type": "application/json", origin },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
async function seed(user, rows) {
  // An earlier run may have left this test account encrypted.
  const { status, vaultId } = (await call(user, "GET", "/vault")).body;
  if (status !== "NONE")
    await call(user, "DELETE", "/vault", { vaultId, action: status === "ACTIVE" ? "ERASE_ENCRYPTED_DATA" : "CANCEL_MIGRATION" });
  return call(user, "PUT", "/state", {
    currency: "USD", rangeMode: "month", budgetPeriod: "monthly", budgetAmount: "5000", raw: "", rows,
    quickExpenseEnabled: true,
  });
}

/** A bundled drag-and-drop library tries `new Function("return this")`, is refused, and uses `window`. */
function isHarmlessGlobalProbe(message) {
  const { url, lineNumber } = message.location();
  if (!/TrustedScript/.test(message.text()) || !url.startsWith(`${origin}/_nuxt/`)) return false;
  const line = readFileSync(join(output, "public", new URL(url).pathname), "utf8").split("\n")[lineNumber] ?? "";
  return /try\{[^}]*new Function\("return this"\)\(\)\}catch/.test(line);
}

const browser = await chromium.launch();
/** Everything that must never leave the browser, and everything that would mean it did. */
async function device(user, options) {
  const context = await browser.newContext({ ...options, locale: "en-US" });
  await context.addCookies([
    { name: "chlatwork_access_token", value: user.accessToken, url: origin, httpOnly: true, sameSite: "Lax" },
    { name: "app-locale", value: "en", url: origin },
  ]);
  const seen = { requests: [], foreign: [], problems: [], secrets: new Set() };
  context.on("request", (request) => {
    const url = request.url();
    if (url.startsWith("blob:") || url.startsWith("data:")) return;
    seen.requests.push(`${request.method()} ${url} ${request.postData() ?? ""}`);
    if (!url.startsWith(origin)) seen.foreign.push({ url, page: request.frame()?.url?.() ?? "" });
  });
  context.on("response", (response) => {
    if (response.status() === 429) console.log(`     rate limited: ${new URL(response.url()).pathname}`);
  });
  context.on("console", (message) => {
    if (isHarmlessGlobalProbe(message)) return;
    if (/Content Security Policy|TrustedScript|Trusted Type/i.test(message.text()))
      seen.problems.push(`${message.text()} at ${message.location().url}:${message.location().lineNumber}:${message.location().columnNumber} on ${message.page()?.url()}`);
  });
  context.on("weberror", (error) => seen.problems.push(String(error.error())));
  return { context, seen, page: await context.newPage() };
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const unlocked = (page) => page.getByText("End-to-end encrypted. Only you can read these entries.");
const locked = (page) => page.getByRole("heading", { name: "Your expenses are locked" });
async function unlock(page, passphrase) {
  await page.getByLabel("Passphrase", { exact: true }).fill(passphrase);
  await button(page, "Unlock").click();
}
async function saveRecoveryKey(page, submit) {
  await page.locator("[data-recovery-key]").waitFor();
  const groups = await page.locator("[data-recovery-key] li span:last-child").allInnerTexts();
  assert.equal(groups.length, 14);
  await button(page, "I saved it").click();
  const inputs = page.locator("[data-recovery-group]");
  await inputs.nth(0).fill("0000");
  await inputs.nth(1).fill("0000");
  await button(page, submit).click();
  await page.getByText("Those groups do not match").waitFor();
  for (const index of [0, 1])
    await inputs.nth(index).fill(groups[Number(await inputs.nth(index).getAttribute("data-recovery-group"))]);
  await button(page, submit).click();
  return groups.join("-");
}
async function setUp(page, passphrase) {
  await page.goto(tracker);
  await button(page, "Turn on encryption").click();
  await page.waitForURL(/vault=setup/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Passphrase", { exact: true }).fill("short");
  await dialog.getByLabel("Repeat passphrase").fill("short");
  await dialog.getByRole("checkbox").check();
  await button(page, "Continue").click();
  await page.getByText("Use at least 12 characters").waitFor();
  await dialog.getByLabel("Passphrase", { exact: true }).fill(passphrase);
  await dialog.getByLabel("Repeat passphrase").fill(passphrase);
  await button(page, "Continue").click();
  return saveRecoveryKey(page, "Encrypt my expenses");
}
async function addExpense(page, amount, note) {
  await button(page, "Add expense").locator("visible=true").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[name=amount]").fill(amount);
  // Phones fold the note away behind a button; wider screens always show it.
  const noteToggle = dialog.getByRole("button", { name: /add (a )?note/i }).locator("visible=true");
  if (await noteToggle.count()) await noteToggle.first().click();
  const field = dialog.getByPlaceholder("What was this for?").locator("visible=true");
  // Wider screens group the note and date under a disclosure.
  if (!(await field.count())) await dialog.locator("summary").filter({ hasText: /note/i }).locator("visible=true").first().click();
  await field.first().fill(note);
  await dialog.locator("button[type=submit]").locator("visible=true").first().click();
  await dialog.waitFor({ state: "hidden" });
}
const visibleText = (page, text) => page.getByText(text, { exact: false }).locator("visible=true").first();
function databaseDump() {
  const [, , , dbPort] = readFileSync(join(stack, "pg/postmaster.pid"), "utf8").split("\n");
  const bin = ["/Applications/Postgres.app/Contents/Versions/latest/bin", "/opt/homebrew/opt/postgresql@17/bin", "/usr/lib/postgresql/17/bin"];
  const tool = [process.env.PG_BIN, ...bin].filter(Boolean).map((path) => join(path, "pg_dump"));
  for (const path of tool)
    try {
      return execFileSync(path, ["--data-only", `postgresql://vault_test@127.0.0.1:${dbPort}/expense_vault_test`], { encoding: "utf8", maxBuffer: 1e9 });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  throw new Error("pg_dump was not found");
}

async function fullJourney(label, user, options) {
  const step = async (name, work) => {
    const started = performance.now();
    await work();
    console.log(`ok   ${label}: ${name} (${Math.round(performance.now() - started)} ms)`);
  };
  const main = await device(user, options);
  const { page, seen } = main;
  const open = [main];
  let recoveryKey = "";
  try {
    await step("existing plaintext is seeded", async () => {
      assert.equal((await seed(user, rowsFor(60, label))).status, 200);
      assert.ok(databaseDump().includes(`${label}-legacy-0`));
    });
    await step("setup encrypts and verifies every existing entry", async () => {
      recoveryKey = await setUp(page, passphrases[0]);
      await unlocked(page).waitFor({ timeout: 60_000 });
      await visibleText(page, `${label}-legacy-`).waitFor();
      assert.equal((await call(user, "GET", "/vault")).body.status, "ACTIVE");
    });
    const afterMigration = seen.requests.length;
    await step("the database keeps no readable copy", async () => {
      const dump = databaseDump();
      assert.ok(dump.includes(user.id));
      assert.ok(!dump.includes(`${label}-legacy-`));
    });
    await step("the page is protected and contacts no other host", async () => {
      const response = await page.request.get(page.url());
      const policy = response.headers()["content-security-policy"];
      assert.match(policy, /default-src 'none'/);
      assert.match(policy, /require-trusted-types-for 'script'/);
      assert.deepEqual(seen.foreign.filter((item) => item.page.includes("vault=")), []);
    });
    await step("new entries are saved encrypted and survive a reload", async () => {
      await addExpense(page, "42.42", `${label}-private-lunch`);
      await visibleText(page, `${label}-private-lunch`).waitFor();
      await page.reload();
      await visibleText(page, `${label}-private-lunch`).waitFor();
      await page.locator('a[href$="/tools"]').locator("visible=true").first().click();
      await page.waitForURL(/\/tools$/);
      // What an ad or analytics script on an ordinary page could try.
      const stolen = await page.evaluate(async (url) => {
        const fetched = await (await fetch(url)).text();
        const frame = document.createElement("iframe");
        frame.src = url;
        const framed = new Promise((done) => (frame.onload = done));
        document.body.append(frame);
        await framed;
        const inside = (() => { try { return frame.contentDocument?.documentElement.outerHTML ?? ""; } catch { return ""; } })();
        frame.remove();
        return { secure: fetched.includes("data-secure-document"), leaked: /data-vault-device/.test(fetched + inside) };
      }, tracker);
      assert.deepEqual(stolen, { secure: true, leaked: false });
      // The refused frame above is reported once, and it is the only violation allowed in this journey.
      await until(async () => seen.problems.length > 0, "the frame was not refused");
      assert.match(seen.problems.splice(0).join(), /^Refused to frame [^,]*"frame-ancestors 'none'"[^,]*$/);
      const [popup, reached] = await Promise.all([
        page.waitForEvent("popup"),
        page.evaluate(async (url) => {
          const opened = window.open(url);
          await new Promise((done) => setTimeout(done, 3_000));
          return opened.closed ? "severed" : "reachable";
        }, tracker),
      ]);
      assert.equal(reached, "severed", "a page that opens the tracker cannot read it");
      await unlocked(popup).waitFor();
      assert.equal(await popup.evaluate(() => document.documentElement.dataset.vaultDevice), undefined);
      await popup.close();
      await page.goto(tracker);
      await visibleText(page, `${label}-private-lunch`).waitFor();
      await button(page, "Lock").click();
      await page.reload();
      await locked(page).waitFor();
      assert.ok(!(await page.locator("body").innerText()).includes(label), "a locked page shows no entry");
      await unlock(page, "wrong passphrase entirely");
      await page.getByText("That passphrase is not correct.").waitFor();
      await unlock(page, passphrases[0]);
      await unlocked(page).waitFor();
      await visibleText(page, `${label}-private-lunch`).waitFor();
    });
    await step("a second device sees changes, and manual lock hides everything", async () => {
      const other = await device(user, options);
      open.push(other);
      await other.page.goto(tracker);
      await locked(other.page).waitFor();
      await unlock(other.page, passphrases[0]);
      await unlocked(other.page).waitFor();
      await addExpense(other.page, "7.77", `${label}-second-device`);
      await button(page, "This month").last().click();
      await visibleText(page, `${label}-second-device`).waitFor();
      await button(other.page, "Lock").click();
      await locked(other.page).waitFor();
      assert.ok(!(await other.page.content()).includes(label), "locking removes decrypted entries from the page");
    });
    await step("an entry can be edited and deleted", async () => {
      await button(page, "This month").last().click();
      page.once("dialog", (dialog) => dialog.accept());
      const row = page.locator("tr, li, article").filter({ hasText: `${label}-second-device` }).locator("visible=true").last();
      await row.getByRole("button", { name: /^Delete/ }).click();
      await visibleText(page, `${label}-second-device`).waitFor({ state: "hidden" });
      const lunch = page.locator("tr, li, article").filter({ hasText: `${label}-private-lunch` }).locator("visible=true").last();
      await lunch.getByRole("button", { name: /^Edit/ }).click();
      const dialog = page.getByRole("dialog");
      await dialog.locator("input[name=amount]").fill("43.43");
      await dialog.locator("button[type=submit]").locator("visible=true").first().click();
      await dialog.waitFor({ state: "hidden" });
      await visibleText(page, "43.43").waitFor();
    });
    await step("changing the passphrase retires the old one", async () => {
      await button(page, "Encryption settings").click();
      await button(page, "Change passphrase").click();
      await page.getByLabel("Current passphrase").fill(passphrases[0]);
      await page.getByLabel("New passphrase").fill(passphrases[1]);
      await page.getByLabel("Repeat passphrase").fill(passphrases[1]);
      await button(page, "Continue").click();
      await page.getByText("Passphrase changed.").waitFor();
      await button(page, "Close").click();
      await button(page, "Lock").click();
      await unlock(page, passphrases[0]);
      await page.getByText("That passphrase is not correct.").waitFor();
      await unlock(page, passphrases[1]);
      await unlocked(page).waitFor();
    });
    let replacementKey = "";
    await step("a new recovery key revokes the old one", async () => {
      await button(page, "Encryption settings").click();
      await button(page, "Get a new recovery key").click();
      await page.getByLabel("Current passphrase").fill(passphrases[1]);
      await button(page, "Continue").click();
      replacementKey = await saveRecoveryKey(page, "Use the new key");
      await page.getByText("New recovery key saved.").waitFor();
      await button(page, "Close").click();
      await button(page, "Lock").click();
      await button(page, "Use my recovery key").click();
      const attempt = async (key) => {
        await page.getByLabel("Recovery key", { exact: true }).fill(key);
        await page.getByLabel("New passphrase").fill(passphrases[2]);
        await page.getByLabel("Repeat passphrase").fill(passphrases[2]);
        await button(page, "Recover").click();
      };
      await attempt(recoveryKey);
      await page.getByText("That recovery key does not open these expenses.").waitFor();
      await attempt(replacementKey);
      await unlocked(page).waitFor();
      await visibleText(page, `${label}-private-lunch`).waitFor();
    });
    await step("a passkey opens the vault, and a refused one leaves the passphrase", async () => {
      const devtools = await main.context.newCDPSession(page);
      await devtools.send("WebAuthn.enable");
      const { authenticatorId } = await devtools.send("WebAuthn.addVirtualAuthenticator", { options: {
        protocol: "ctap2", ctap2Version: "ctap2_1", transport: "internal", hasResidentKey: true,
        hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true,
      } });
      await button(page, "Encryption settings").click();
      await button(page, "Unlock with Face ID or passkey").click();
      await page.getByLabel("Current passphrase").fill(passphrases[2]);
      await button(page, "Continue").click();
      await page.getByText("Passkey added.").waitFor();
      await page.screenshot({ path: join(shots, `${label}-passkey-settings.png`) });
      await button(page, "Close").click();
      await button(page, "Lock").click();
      await page.reload();
      await locked(page).waitFor();
      const start = button(page, "Unlock with Face ID, Touch ID or passkey");
      await start.waitFor();
      await page.screenshot({ path: join(shots, `${label}-passkey-locked.png`) });
      await start.click();
      await unlocked(page).waitFor();
      await visibleText(page, `${label}-private-lunch`).waitFor();
      // Last, because the virtual authenticator stays blocked after one failed verification.
      await button(page, "Lock").click();
      await devtools.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
      await start.click();
      await page.getByText("The passkey was cancelled").waitFor();
      await unlock(page, passphrases[2]);
      await unlocked(page).waitFor();
    });
    let rotatedKey = "";
    await step("replacing the keys re-encrypts every entry", async () => {
      await button(page, "Encryption settings").click();
      await button(page, "Replace encryption keys").click();
      await page.getByLabel("Current passphrase").fill(passphrases[2]);
      await button(page, "Continue").click();
      rotatedKey = await saveRecoveryKey(page, "Use the new key");
      await until(async () => (await call(user, "GET", "/vault")).body.keyVersion === 2, "keys were not replaced");
      await unlocked(page).waitFor({ timeout: 60_000 });
      const { body } = await call(user, "GET", "/vault/records?since=0");
      assert.ok(body.records.filter((item) => !item.deleted).every((item) => item.keyVersion === 2));
      await visibleText(page, `${label}-private-lunch`).waitFor();
    });
    await step("the account page shows no amounts, and signing out locks other tabs", async () => {
      const account = await main.context.newPage();
      await account.goto(`${origin}/account`);
      // Wide screens keep the expense summary in its own account section.
      const section = account.locator("nav button, aside button").filter({ hasText: "Expense" }).locator("visible=true");
      if (await section.count()) await section.first().click();
      await visibleText(account, "Your expenses are end-to-end encrypted.").waitFor();
      assert.ok(!(await account.content()).includes(`${label}-private-lunch`));
      await account.evaluate(async () => {
        const app = document.querySelector("#__nuxt").__vue_app__;
        // The test API has no refresh tokens, so this ends the session the way `logout` does.
        app.$nuxt.payload.state["$sauth:user"] = null;
      });
      await locked(page).waitFor();
      await account.close();
    });
    await step("inactivity locks the vault", async () => {
      await page.clock.install();
      await page.goto(tracker);
      await unlock(page, passphrases[2]);
      await unlocked(page).waitFor();
      await page.clock.fastForward("14:00");
      assert.ok(await unlocked(page).isVisible());
      await page.clock.fastForward("02:00");
      await locked(page).waitFor();
      await page.reload();
      await locked(page).waitFor();
      await button(page, "Unlock").last().waitFor();
    });
    await step("no secret and no entry ever left a browser in readable form", async () => {
      const everything = open.flatMap((item) => item.seen.requests);
      const keys = [recoveryKey, replacementKey, rotatedKey];
      for (const secret of [...passphrases, ...keys, ...keys.map((key) => key.replaceAll("-", ""))])
        for (const form of [secret, encodeURIComponent(secret), Buffer.from(secret).toString("base64").replace(/=+$/, "")])
          assert.ok(!everything.some((request) => request.includes(form)), "a secret was sent");
      const later = [...seen.requests.slice(afterMigration), ...open.slice(1).flatMap((item) => item.seen.requests)];
      assert.ok(!later.some((request) => request.includes(`${label}-`)), "an entry was sent in plaintext");
      const dump = databaseDump();
      assert.ok(!dump.includes(`${label}-`) && !serverLog.includes(`${label}-`));
      for (const { page: view } of open) {
        const stored = await view.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }) + document.cookie);
        for (const secret of [...passphrases, ...keys, `${label}-`]) assert.ok(!stored.includes(secret));
      }
      assert.deepEqual(open.flatMap((item) => item.seen.problems), []);
    });
  } catch (error) {
    for (const [index, { page: view }] of open.entries())
      await view.screenshot({ path: join(shots, `${label}-failure-${index}.png`) }).catch(() => undefined);
    console.error(`FAIL ${label}:`, error.message, open.flatMap((item) => item.seen.problems).slice(0, 5));
    throw error;
  } finally {
    for (const { context } of open) await context.close();
  }
}

/** Interrupting the move at its last step, cancelling, finishing later, and starting over. */
async function interruptedJourney(user) {
  const label = "interrupted";
  const { context, page } = await device(user, devices["Desktop Chrome"]);
  try {
    await seed(user, rowsFor(25, label));
    await page.route("**/api/expenses/vault/commit", (route) => route.abort());
    await setUp(page, passphrases[0]);
    await page.getByRole("heading", { name: "Finish encrypting your expenses" }).waitFor();
    await button(page, "Cancel and keep expenses unencrypted").waitFor({ timeout: 60_000 });
    assert.ok(databaseDump().includes(`${label}-legacy-24`), "plaintext stays until the move is verified");
    const blocked = await call(user, "POST", "/quick-entry", {
      date: today, category: "Food", note: "", amount: "1",
    });
    assert.equal(blocked.status, 409, "nothing may change while entries are being moved");
    await button(page, "Cancel and keep expenses unencrypted").click();
    await visibleText(page, `${label}-legacy-`).waitFor();
    console.log("ok   interrupted: cancelling keeps every entry");

    await setUp(page, passphrases[1]);
    await button(page, "Cancel and keep expenses unencrypted").waitFor({ timeout: 60_000 });
    await page.unroute("**/api/expenses/vault/commit");
    await page.reload();
    await page.getByLabel("Passphrase", { exact: true }).fill(passphrases[1]);
    await button(page, "Continue").click();
    await unlocked(page).waitFor({ timeout: 60_000 });
    const { body } = await call(user, "GET", "/vault/records?since=0");
    assert.equal(body.records.filter((item) => item.recordType === "entry" && !item.deleted).length, 25);
    assert.ok(!databaseDump().includes(`${label}-legacy-`));
    console.log("ok   interrupted: the move resumes without loss or duplicates");

    await button(page, "Lock").click();
    await button(page, "Use my recovery key").click();
    await button(page, "I lost my passphrase and recovery key").click();
    await page.getByLabel(/Type ERASE/).fill("ERASE");
    await button(page, "Erase my encrypted expenses").click();
    await button(page, "Turn on encryption").waitFor();
    assert.equal((await call(user, "GET", "/vault")).body.status, "NONE");
    console.log("ok   interrupted: erasing needs a typed confirmation and starts over");

    await setUp(page, passphrases[0]);
    await unlocked(page).waitFor({ timeout: 60_000 });
    // The vault disappears from the server without this device being involved.
    const { vaultId } = (await call(user, "GET", "/vault")).body;
    await call(user, "DELETE", "/vault", { vaultId, action: "ERASE_ENCRYPTED_DATA" });
    const writes = [];
    page.on("request", (request) => request.method() !== "GET" && /\/api\/expenses/.test(request.url()) && writes.push(request.url()));
    await page.goto(tracker);
    await page.getByRole("heading", { name: "Your encrypted expenses changed" }).waitFor();
    assert.equal(await button(page, "Turn on encryption").count(), 0);
    assert.deepEqual(writes, [], "nothing may be saved unencrypted before the user decides");
    await button(page, "I made this change, continue").click();
    await button(page, "Turn on encryption").waitFor();
    console.log("ok   interrupted: a vault that vanished from the server is questioned, not replaced by plaintext");
  } catch (error) {
    await page.screenshot({ path: join(shots, `${label}-failure.png`) }).catch(() => undefined);
    console.error(`FAIL ${label}:`, error.message);
    throw error;
  } finally {
    await context.close();
  }
}

try {
  await until(async () => (await fetch(`${origin}/robots.txt`)).ok, "The web server did not start");
  // Separate accounts and browser contexts, so the journeys cannot affect each other.
  const results = await Promise.allSettled([
    fullJourney("qzdesktop", users[0], devices["Desktop Chrome"]),
    fullJourney("qzmobile", users[1], devices["Pixel 7"]),
    interruptedJourney(users[2]),
  ]);
  const failed = results.filter(({ status }) => status === "rejected").length;
  console.log(failed ? `${failed} of ${results.length} journeys failed` : "All journeys passed");
  process.exitCode = failed ? 1 : 0;
} finally {
  await browser.close();
  server.kill("SIGTERM");
}
