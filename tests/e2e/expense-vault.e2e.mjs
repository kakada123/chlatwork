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

/**
 * The API allows 60 requests a minute on one route, counted for every journey together because
 * they all arrive through the same web server. Steps that load many pages start with a fresh minute.
 */
const freshRateLimit = () => new Promise((done) => setTimeout(done, 61_000));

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
const unlocked = (page) => page.getByText("Private. Only you can read these entries.");
const locked = (page) => page.getByRole("heading", { name: "Your expenses are locked" });
const passkeyButton = (page) => button(page, "Unlock with Face ID or fingerprint");
/** Typing is tucked away wherever one tap can open the expenses. */
async function showOtherWays(page) {
  await page.getByText("Trust this device").waitFor();
  const more = button(page, "Other ways to unlock");
  if (await more.count()) await more.click();
}
async function unlock(page, passphrase) {
  await showOtherWays(page);
  await page.getByLabel("Password", { exact: true }).fill(passphrase);
  await page.locator("form button[type=submit]").filter({ hasText: /^\s*(Unlock|Continue)\s*$/ }).click();
}
async function saveRecoveryKey(page, submit) {
  await page.locator("[data-recovery-key]").waitFor();
  const groups = await page.locator("[data-recovery-key] li span:last-child").allInnerTexts();
  assert.equal(groups.length, 14);
  assert.ok(await button(page, submit).isDisabled(), "nothing may depend on a key that was not saved");
  await page.getByLabel("I wrote it down").check();
  await button(page, submit).click();
  return groups.join("-");
}
async function virtualAuthenticator(context, page) {
  const devtools = await context.newCDPSession(page);
  await devtools.send("WebAuthn.enable");
  const { authenticatorId } = await devtools.send("WebAuthn.addVirtualAuthenticator", { options: {
    protocol: "ctap2", ctap2Version: "ctap2_1", transport: "internal", hasResidentKey: true,
    hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true,
  } });
  return { devtools, authenticatorId };
}
const keyKinds = async (user) =>
  [...new Set((await call(user, "GET", "/vault")).body.keys.map((key) => key.kind))].sort();
async function setUp(page, passphrase) {
  await page.goto(tracker);
  await button(page, "Protect my expenses").click();
  await page.waitForURL(/vault=setup/);
  const dialog = page.getByRole("dialog");
  // Chromium can use passkeys, so the dialog starts with one tap and the password is the other way.
  await button(page, "Use a password instead").click();
  assert.equal(await dialog.getByRole("checkbox").count(), 0);
  await dialog.getByLabel("Password", { exact: true }).fill("short");
  await dialog.getByLabel("Repeat password").fill("short");
  await button(page, "Continue").click();
  await page.getByText("Use at least 12 characters").waitFor();
  await dialog.getByLabel("Password", { exact: true }).fill(passphrase);
  await dialog.getByLabel("Repeat password").fill(passphrase);
  await button(page, "Continue").click();
  return saveRecoveryKey(page, "Turn on");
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
      await page.getByText("That password is not correct.").waitFor();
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
    await step("changing the password retires the old one", async () => {
      await button(page, "Privacy and lock").click();
      await button(page, "Change password").click();
      await page.getByLabel("Current password").fill(passphrases[0]);
      await page.getByLabel("New password").fill(passphrases[1]);
      await page.getByLabel("Repeat password").fill(passphrases[1]);
      await button(page, "Continue").click();
      await page.getByText("Password saved.").waitFor();
      await button(page, "Close").click();
      await button(page, "Lock").click();
      await unlock(page, passphrases[0]);
      await page.getByText("That password is not correct.").waitFor();
      await unlock(page, passphrases[1]);
      await unlocked(page).waitFor();
    });
    let replacementKey = "";
    await step("a new recovery key revokes the old one", async () => {
      await button(page, "Privacy and lock").click();
      await button(page, "Get a new recovery key").click();
      await page.getByLabel("Current password").fill(passphrases[1]);
      await button(page, "Continue").click();
      replacementKey = await saveRecoveryKey(page, "Use the new key");
      await page.getByText("New recovery key saved.").waitFor();
      await button(page, "Close").click();
      await button(page, "Lock").click();
      await showOtherWays(page);
      await button(page, "Use my recovery key").click();
      await page.getByText("Set a new password").click();
      const attempt = async (key) => {
        await page.getByLabel("Recovery key", { exact: true }).fill(key);
        await page.getByLabel("New password").fill(passphrases[2]);
        await page.getByLabel("Repeat password").fill(passphrases[2]);
        await button(page, "Unlock").click();
      };
      await attempt(recoveryKey);
      await page.getByText("That recovery key does not open these expenses.").waitFor();
      await attempt(replacementKey);
      await unlocked(page).waitFor();
      await visibleText(page, `${label}-private-lunch`).waitFor();
    });
    await step("after a typed unlock one tap adds a passkey, and a refused one leaves the password", async () => {
      const { devtools, authenticatorId } = await virtualAuthenticator(main.context, page);
      // The recovery key was typed just now, so nothing has to be entered again.
      const offer = page.locator("[data-passkey-offer]");
      await offer.screenshot({ path: join(shots, `${label}-passkey-offer.png`) });
      await offer.getByRole("button", { name: "Turn on" }).click();
      await offer.waitFor({ state: "hidden" });
      assert.deepEqual(await keyKinds(user), ["PASSKEY", "PASSPHRASE", "RECOVERY"]);
      await button(page, "Lock").click();
      await page.reload();
      await locked(page).waitFor();
      const start = passkeyButton(page);
      await start.waitFor();
      assert.equal(await page.getByLabel("Password", { exact: true }).count(), 0, "one tap comes before typing");
      await page.screenshot({ path: join(shots, `${label}-passkey-locked.png`) });
      await start.click();
      await unlocked(page).waitFor();
      assert.equal(await offer.count(), 0, "a vault that has a passkey does not offer another");
      await visibleText(page, `${label}-private-lunch`).waitFor();
      // Last, because the virtual authenticator stays blocked after one failed verification.
      await button(page, "Lock").click();
      await devtools.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
      await start.click();
      await page.getByText("That was cancelled or did not open your expenses.").waitFor();
      await unlock(page, passphrases[2]);
      await unlocked(page).waitFor();
    });
    let rotatedKey = "";
    await step("replacing the keys re-encrypts every entry", async () => {
      await button(page, "Privacy and lock").click();
      await page.getByText("More options").click();
      await button(page, "Replace all keys").click();
      await page.getByLabel("Current password").fill(passphrases[2]);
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
      await visibleText(account, "Your expenses are private.").waitFor();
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
      // A person's own device stays open; locking after a while is the app lock they can turn on.
      await page.getByLabel("Trust this device").uncheck();
      await page.getByText("Asks to unlock again when this tab is closed.").waitFor();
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
    await step("only a trusted device stays open after the tab closes, and signing out ends that too", async () => {
      await freshRateLimit();
      const fresh = async () => {
        const view = await main.context.newPage();
        await view.goto(tracker);
        return view;
      };
      const first = await fresh();
      await unlock(first, passphrases[2]);
      await unlocked(first).waitFor();
      await first.reload();
      await unlocked(first).waitFor();
      await first.close();
      const second = await fresh();
      await locked(second).waitFor();
      await second.getByLabel("Trust this device").check();
      await second.getByText("Opens straight away on this device for 7 days.").waitFor();
      await unlock(second, passphrases[2]);
      await unlocked(second).waitFor();
      await second.close();
      const third = await fresh();
      await unlocked(third).waitFor();
      await visibleText(third, `${label}-private-lunch`).waitFor();
      // Signing out, here or in another ChlatWork app, withdraws the server's half of the kept keys.
      assert.equal((await third.request.post(`${origin}/api/auth/logout`, { headers: { origin } })).status(), 200);
      await main.context.addCookies([
        { name: "chlatwork_access_token", value: user.accessToken, url: origin, httpOnly: true, sameSite: "Lax" },
      ]);
      await third.close();
      const fourth = await fresh();
      await locked(fourth).waitFor();
      assert.ok(!(await fourth.locator("body").innerText()).includes(label), "signing in again does not reopen the expenses");
      open.push({ context: main.context, seen, page: fourth });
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
    await page.getByRole("heading", { name: "Finish protecting your expenses" }).waitFor();
    await button(page, "Cancel and keep expenses as they were").waitFor({ timeout: 60_000 });
    assert.ok(databaseDump().includes(`${label}-legacy-24`), "plaintext stays until the move is verified");
    const blocked = await call(user, "POST", "/quick-entry", {
      date: today, category: "Food", note: "", amount: "1",
    });
    assert.equal(blocked.status, 409, "nothing may change while entries are being moved");
    await button(page, "Cancel and keep expenses as they were").click();
    await visibleText(page, `${label}-legacy-`).waitFor();
    console.log("ok   interrupted: cancelling keeps every entry");

    await setUp(page, passphrases[1]);
    await button(page, "Cancel and keep expenses as they were").waitFor({ timeout: 60_000 });
    await page.unroute("**/api/expenses/vault/commit");
    await page.reload();
    await unlock(page, passphrases[1]);
    await unlocked(page).waitFor({ timeout: 60_000 });
    const { body } = await call(user, "GET", "/vault/records?since=0");
    assert.equal(body.records.filter((item) => item.recordType === "entry" && !item.deleted).length, 25);
    assert.ok(!databaseDump().includes(`${label}-legacy-`));
    console.log("ok   interrupted: the move resumes without loss or duplicates");

    await button(page, "Lock").click();
    await showOtherWays(page);
    await button(page, "Use my recovery key").click();
    await button(page, "I lost my recovery key and cannot unlock").click();
    await page.getByLabel(/Type ERASE/).fill("ERASE");
    await button(page, "Erase my locked expenses").click();
    await button(page, "Protect my expenses").waitFor();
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
    await page.getByRole("heading", { name: "Your protected expenses changed" }).waitFor();
    assert.equal(await button(page, "Protect my expenses").count(), 0);
    assert.deepEqual(writes, [], "nothing may be saved unencrypted before the user decides");
    await button(page, "I made this change, continue").click();
    await button(page, "Protect my expenses").waitFor();
    console.log("ok   interrupted: a vault that vanished from the server is questioned, not replaced by plaintext");

    await setUp(page, passphrases[1]);
    await unlocked(page).waitFor({ timeout: 60_000 });
    await addExpense(page, "5", `${label}-kept-after-off`);
    assert.ok(!databaseDump().includes(`${label}-kept-after-off`));
    const turnOff = async () => {
      await button(page, "Privacy and lock").click();
      await page.locator("summary").filter({ hasText: "More options" }).click();
      await page.locator("[data-vault-turn-off]").click();
      await page.getByLabel("Current password").fill(passphrases[1]);
      await button(page, "Turn off protection").click();
    };
    // A request that never arrives leaves everything protected.
    await page.route("**/api/expenses/vault/plaintext", (route) => route.abort());
    await turnOff();
    await page.getByRole("alert").waitFor();
    assert.equal((await call(user, "GET", "/vault")).body.status, "ACTIVE");
    assert.ok(!databaseDump().includes(`${label}-kept-after-off`), "nothing readable is stored before the switch");
    await page.unroute("**/api/expenses/vault/plaintext");
    await button(page, "Close").click();

    await turnOff();
    await button(page, "Protect my expenses").waitFor();
    await visibleText(page, `${label}-kept-after-off`).waitFor();
    assert.equal((await call(user, "GET", "/vault")).body.status, "NONE");
    assert.ok(databaseDump().includes(`${label}-kept-after-off`));
    // Ordinary again: a reload asks for nothing, and new entries are saved the ordinary way.
    await page.reload();
    await visibleText(page, `${label}-kept-after-off`).waitFor();
    assert.equal(await locked(page).count(), 0);
    await addExpense(page, "6", `${label}-ordinary-again`);
    await until(async () => databaseDump().includes(`${label}-ordinary-again`), "the new entry was not saved as an ordinary expense");
    console.log("ok   interrupted: protection can be turned off, keeping every entry, and a failed attempt changes nothing");
  } catch (error) {
    await page.screenshot({ path: join(shots, `${label}-failure.png`) }).catch(() => undefined);
    console.error(`FAIL ${label}:`, error.message);
    throw error;
  } finally {
    await context.close();
  }
}

/** The everyday path on a phone or laptop with Face ID, Touch ID or a fingerprint: no password at all. */
async function passkeyJourney(user) {
  const label = "passkeyonly";
  const { context, page, seen } = await device(user, devices["Desktop Chrome"]);
  const ok = (name) => console.log(`ok   ${label}: ${name}`);
  try {
    await seed(user, rowsFor(12, label));
    await virtualAuthenticator(context, page);
    await page.goto(tracker);
    await button(page, "Protect my expenses").click();
    await page.waitForURL(/vault=setup/);
    const dialog = page.getByRole("dialog");
    assert.equal(await dialog.locator("input[type=password]").count(), 0, "setup asks for no password");
    await page.screenshot({ path: join(shots, `${label}-setup.png`) });
    await button(page, "Continue with Face ID or fingerprint").click();
    await page.locator("[data-recovery-key]").waitFor();
    await page.screenshot({ path: join(shots, `${label}-recovery-key.png`) });
    assert.equal((await call(user, "GET", "/vault")).body.status, "NONE", "nothing exists before the key was saved");
    const recoveryKey = await saveRecoveryKey(page, "Turn on with Face ID or fingerprint");
    await unlocked(page).waitFor({ timeout: 60_000 });
    await visibleText(page, `${label}-legacy-`).waitFor();
    assert.deepEqual(await keyKinds(user), ["PASSKEY", "RECOVERY"]);
    assert.ok(!databaseDump().includes(`${label}-legacy-`));
    ok("setup takes one tap and a saved recovery key");

    // Watches every frame of the reload: a device that reopens by itself must never flash a lock
    // or a full-screen loading message on the way to the dashboard.
    const watchScreens = (view) => view.addInitScript(() => {
      window.__vaultScreens = [];
      new MutationObserver(() => {
        // The lock screen and its loading state share one element; the outline is another.
        for (const [screen, selector] of [["lock screen", "#vault-gate-title"], ["outline", "[data-vault-opening]"]])
          if (document.querySelector(selector) && !window.__vaultScreens.includes(screen)) window.__vaultScreens.push(screen);
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    await watchScreens(page);
    await page.reload();
    await unlocked(page).waitFor();
    assert.deepEqual(await page.evaluate(() => window.__vaultScreens), ["outline"]);
    const again = await context.newPage();
    await watchScreens(again);
    await again.goto(tracker);
    await unlocked(again).waitFor();
    assert.deepEqual(await again.evaluate(() => window.__vaultScreens), ["outline"], "a new tab on this device opens without asking");
    await again.close();
    await button(page, "Privacy and lock").click();
    assert.equal(await page.getByLabel("App lock").isChecked(), false, "app lock is a separate choice, off by default");
    await button(page, "Close").click();
    await button(page, "Lock").click();
    await locked(page).waitFor();
    await page.screenshot({ path: join(shots, `${label}-locked.png`) });
    assert.equal(await page.locator("input[type=password]").count(), 0);
    await passkeyButton(page).click();
    await unlocked(page).waitFor();
    assert.equal(await page.locator("[data-passkey-offer]").count(), 0);
    ok("a reload stays open, and a locked vault opens with one tap");

    await button(page, "Privacy and lock").click();
    await page.screenshot({ path: join(shots, `${label}-settings.png`) });
    assert.equal(await button(page, "Stop using Face ID or fingerprint").count(), 0, "the only daily way in cannot be removed");
    await button(page, "Add a password").waitFor();
    await button(page, "Get a new recovery key").click();
    await button(page, "Confirm with Face ID or fingerprint").click();
    const replacementKey = await saveRecoveryKey(page, "Use the new key");
    await page.getByText("New recovery key saved.").waitFor();
    await button(page, "Close").click();
    await button(page, "Lock").click();
    await showOtherWays(page);
    await button(page, "Use my recovery key").click();
    assert.equal(await page.getByText("Set a new password").count(), 0);
    await page.getByLabel("Recovery key", { exact: true }).fill(recoveryKey);
    await button(page, "Unlock").click();
    await page.getByText("That recovery key does not open these expenses.").waitFor();
    await page.getByLabel("Recovery key", { exact: true }).fill(replacementKey);
    await button(page, "Unlock").click();
    await unlocked(page).waitFor();
    await visibleText(page, `${label}-legacy-`).waitFor();
    ok("the recovery key alone opens the expenses on a device without the passkey");

    await button(page, "Privacy and lock").click();
    await button(page, "Add a password").click();
    await page.getByLabel("New password").fill(passphrases[0]);
    await page.getByLabel("Repeat password").fill(passphrases[0]);
    await button(page, "Confirm with Face ID or fingerprint").click();
    await page.getByText("Password saved.").waitFor();
    assert.deepEqual(await keyKinds(user), ["PASSKEY", "PASSPHRASE", "RECOVERY"]);
    await button(page, "Close").click();
    await button(page, "Lock").click();
    await unlock(page, passphrases[0]);
    await unlocked(page).waitFor();
    ok("a password can be added later without ever having had one");

    const calendar = `${origin}/tools/expense-calendar?lang=en`;
    const served = await page.goto(calendar);
    assert.match(served.headers()["content-security-policy"], /default-src 'none'/);
    assert.match(served.headers()["cache-control"], /no-store/);
    await visibleText(page, "Total expense").waitFor();
    await page.screenshot({ path: join(shots, `${label}-calendar.png`) });
    await page.locator(".finance-summary-add").locator("visible=true").first().click();
    const entry = page.locator("dialog[open]");
    await entry.locator("input[name=amount]").fill("321.09");
    await entry.locator("button[type=submit]").locator("visible=true").first().click();
    await entry.waitFor({ state: "hidden" });
    assert.ok(!databaseDump().includes("321.09"), "an entry added from the calendar is stored encrypted");
    await page.goto(tracker);
    await unlocked(page).waitFor();
    await visibleText(page, "321.09").waitFor();
    ok("the protected calendar shows the month and saves a new entry through the vault");

    await page.goto(`${origin}/tools/khmer-calendar?lang=en`);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.secureDocument), undefined);
    await page.locator(".finance-toggle").click();
    await page.waitForURL(/\/tools\/expense-calendar/);
    await visibleText(page, "Total expense").waitFor();
    await page.locator(".finance-toggle").click();
    await page.waitForURL((url) => url.pathname === "/tools/khmer-calendar" && !url.searchParams.has("money"));
    await page.waitForTimeout(2_000);
    assert.equal(new URL(page.url()).pathname, "/tools/khmer-calendar", "hiding amounts does not forward back");
    assert.ok(!(await page.locator("body").innerText()).includes("Total expense"));
    ok("the ordinary calendar hands a vault owner over, and never shows an amount itself");

    await page.goto(tracker);
    await unlocked(page).waitFor();
    await button(page, "Lock").click();
    await page.goto(calendar);
    await locked(page).waitFor();
    assert.ok(!(await page.locator("body").innerText()).includes("Total expense"), "a locked calendar shows no amount");
    await passkeyButton(page).click();
    await visibleText(page, "Total expense").waitFor();
    assert.deepEqual(seen.foreign.filter((item) => item.page.includes("expense-calendar")), []);
    ok("the calendar stays locked until the vault is opened, then needs one tap");

    for (const secret of [recoveryKey, replacementKey, passphrases[0]])
      assert.ok(!seen.requests.some((request) => request.includes(secret)), "a secret was sent");
    assert.deepEqual(seen.problems, []);
  } catch (error) {
    await page.screenshot({ path: join(shots, `${label}-failure.png`) }).catch(() => undefined);
    console.error(`FAIL ${label}:`, error.message, seen.problems.slice(0, 5));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  await until(async () => (await fetch(`${origin}/robots.txt`)).ok, "The web server did not start");
  // Separate accounts and browser contexts, so the journeys cannot affect each other.
  // EXPENSE_VAULT_E2E_ONLY=passkey or =interrupted runs one short journey alone while working on it.
  const only = process.env.EXPENSE_VAULT_E2E_ONLY;
  const results = only
    ? []
    : await Promise.allSettled([
        fullJourney("qzdesktop", users[0], devices["Desktop Chrome"]),
        fullJourney("qzmobile", users[1], devices["Pixel 7"]),
        interruptedJourney(users[2]),
      ]);
  if (!only) await freshRateLimit();
  if (only === "interrupted") results.push(...(await Promise.allSettled([interruptedJourney(users[2])])));
  else results.push(...(await Promise.allSettled([passkeyJourney(users[3])])));
  const failed = results.filter(({ status }) => status === "rejected").length;
  console.log(failed ? `${failed} of ${results.length} journeys failed` : "All journeys passed");
  process.exitCode = failed ? 1 : 0;
} finally {
  await browser.close();
  server.kill("SIGTERM");
}
