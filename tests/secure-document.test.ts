import assert from "node:assert/strict";
import test from "node:test";
import {
  contentSecurityPolicy,
  EXPENSE_CALENDAR_PATH,
  hardenScripts,
  isExpenseCalendarPath,
  isExpenseTrackerPath,
  isVaultPagePath,
} from "../app/lib/secure-document.ts";
import { createDomainConfig, destinationUrl, productForPath } from "../app/lib/product-domains.ts";
import { readFileSync } from "node:fs";

test("only the Expense Tracker page can become a secure document", () => {
  for (const path of ["/tools/expense-tracker", "/tools/expense-tracker/", "/tools/expense-tracker?vault=unlock#top"])
    assert.equal(isExpenseTrackerPath(path, null), true, path);
  assert.equal(isExpenseTrackerPath("/?vault=setup", "expense"), true);
  for (const path of ["/", "/account", "/tools/expense-tracker-guide", "/tools"])
    assert.equal(isExpenseTrackerPath(path, null), false, path);
  assert.equal(isExpenseTrackerPath("/", "tasks"), false);
});

test("the calendar with amounts belongs to the Expense Tracker application and is always protected", () => {
  assert.equal(EXPENSE_CALENDAR_PATH, "/tools/expense-calendar");
  for (const path of ["/tools/expense-calendar", "/tools/expense-calendar/", "/tools/expense-calendar?date=2026-11-04"])
    assert.equal(isExpenseCalendarPath(path), true, path);
  for (const path of ["/tools/khmer-calendar", "/date/2026-11-04", "/tools/expense-calendar/x", "/"])
    assert.equal(isExpenseCalendarPath(path), false, path);
  assert.equal(isVaultPagePath("/tools/expense-calendar", "expense"), true);
  assert.equal(isVaultPagePath("/tools/expense-tracker", null), true);
  assert.equal(isVaultPagePath("/tools/khmer-calendar", "calendar"), false, "the ordinary calendar never holds an open vault");

  assert.equal(productForPath("/tools/expense-calendar"), "expense");
  assert.equal(productForPath("/tools/khmer-calendar"), "calendar");
  const config = createDomainConfig({ enabledProducts: "expense,calendar", canonicalProducts: "expense,calendar" });
  assert.equal(destinationUrl("/tools/expense-calendar?date=2026-11-04", config), "https://expense.chlatwork.com/tools/expense-calendar?date=2026-11-04");

  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const plugin = read("server/plugins/secure-document.ts");
  assert.match(plugin, /if \(isExpenseCalendarPath\(event\.path\)\) \{\s*event\.context\.secureDocument = true;/, "no query or cookie is needed to protect it");
  const page = read("app/pages/tools/expense-calendar.vue");
  assert.match(page, /<KhmerCalendar v-if="open" \/>/, "the calendar is only mounted while the vault is open");
  assert.match(page, /const open = computed\(\(\) => signedIn\.value && vault\.status\.value === "unlocked"\)/);
  assert.match(page, /robots: "noindex, nofollow"/);
  const calendar = read("app/pages/tools/khmer-calendar/index.vue");
  assert.match(calendar, /const vaultCalendar = inject\(VAULT_CALENDAR, null\)/);
  assert.match(calendar, /status === "encrypted" && !vaultCalendar/, "only the ordinary calendar forwards");
  assert.doesNotMatch(calendar, /useExpenseVault|lib\/encryption/, "the public calendar never loads the vault or its keys");
  const leaving = read("app/plugins/expense-vault.client.ts");
  assert.match(leaving, /isVaultPagePath\(to\.path, product\)/);
});

test("the policy blocks foreign code, inline code without a nonce, framing, and data leaks", () => {
  const policy = contentSecurityPolicy("abc123");
  const directives = new Map(
    policy.split("; ").map((part) => [part.split(" ")[0], part.split(" ").slice(1)]),
  );
  assert.deepEqual(directives.get("default-src"), ["'none'"]);
  assert.deepEqual(directives.get("script-src"), ["'self'", "'nonce-abc123'", "'wasm-unsafe-eval'"]);
  assert.deepEqual(directives.get("connect-src"), ["'self'"]);
  assert.deepEqual(directives.get("frame-ancestors"), ["'none'"]);
  assert.deepEqual(directives.get("base-uri"), ["'none'"]);
  assert.deepEqual(directives.get("require-trusted-types-for"), ["'script'"]);
  for (const name of ["script-src", "connect-src", "img-src", "worker-src"])
    assert.ok(!directives.get(name)?.some((source) => ["*", "https:", "'unsafe-eval'"].includes(source)), name);
  assert.ok(!directives.get("script-src")?.includes("'unsafe-inline'"));
});

test("third-party scripts are removed and the remaining ones get the nonce", () => {
  const html = [
    '<script src="https://telegram.org/js/telegram-web-app.js?63"></script>',
    "<script async src='//www.googletagmanager.com/gtag/js?id=G-TEST'></script>",
    '<script>window.dataLayer=[];gtag("consent","default",{})</script>',
    '<script>document.documentElement.classList.add("dark")</script>',
    '<script type="module" src="/_nuxt/entry.js" crossorigin></script>',
    '<script type="application/json" id="__NUXT_DATA__">[{"a":1}]</script>',
  ].join("\n");
  const hardened = hardenScripts(html, "n0nce");
  assert.doesNotMatch(hardened, /telegram\.org|googletagmanager|consent/);
  assert.equal(hardened.match(/<script nonce="n0nce"/g)?.length, 3);
  assert.match(hardened, /<script nonce="n0nce" type="module" src="\/_nuxt\/entry\.js"/);
  assert.match(hardened, /\[\{"a":1\}\]/);
});

test("a script injected into page content never receives the nonce", () => {
  const injected = '<p>note</p><script>fetch("/steal")</script><script src="//evil.example/x.js"></script>';
  const hardened = hardenScripts(injected, null);
  assert.doesNotMatch(hardened, /nonce=|evil\.example/);
  assert.match(hardened, /<script>fetch/);
});
