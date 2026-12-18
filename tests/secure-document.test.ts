import assert from "node:assert/strict";
import test from "node:test";
import {
  contentSecurityPolicy,
  hardenScripts,
  isExpenseTrackerPath,
} from "../app/lib/secure-document.ts";

test("only the Expense Tracker page can become a secure document", () => {
  for (const path of ["/tools/expense-tracker", "/tools/expense-tracker/", "/tools/expense-tracker?vault=unlock#top"])
    assert.equal(isExpenseTrackerPath(path, null), true, path);
  assert.equal(isExpenseTrackerPath("/?vault=setup", "expense"), true);
  for (const path of ["/", "/account", "/tools/expense-tracker-guide", "/tools"])
    assert.equal(isExpenseTrackerPath(path, null), false, path);
  assert.equal(isExpenseTrackerPath("/", "tasks"), false);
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
