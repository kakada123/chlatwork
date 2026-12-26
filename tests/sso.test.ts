import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { createDomainConfig, resolveHost, safeReturnPath } from "../app/lib/product-domains.ts";
import { robotsText, sitemapUrls } from "../app/lib/product-seo.ts";
import {
  authorizeResponseUrl,
  authorizeUrl,
  decodeFlow,
  encodeFlow,
  hintCookieDomain,
  idTokenClaims,
  isAuthHostPage,
  parseAuthorizeRequest,
  shouldCheckSilently,
  signInUrl,
  SSO_CALLBACK_PATH,
} from "../app/lib/sso.ts";

const AUTH = "https://auth.chlatwork.com";
const EXPENSE = "https://expense.chlatwork.com";
const read = (path: string) => readFileSync(path, "utf8");
const validQuery = {
  response_type: "code",
  client_id: EXPENSE,
  redirect_uri: `${EXPENSE}${SSO_CALLBACK_PATH}`,
  scope: "openid profile email",
  state: "s".repeat(32),
  nonce: "n".repeat(32),
  code_challenge: "c".repeat(43),
  code_challenge_method: "S256",
};

test("single sign-on stays off until a sign-in host is configured", () => {
  const off = createDomainConfig();
  assert.equal(off.authOrigin, null);
  assert.equal(resolveHost("auth.chlatwork.com", off).kind, "unsupported");
  assert.equal(signInUrl(off.authOrigin, "main", "/account"), null);

  const on = createDomainConfig({ authOrigin: AUTH, enabledProducts: "expense" });
  assert.equal(resolveHost("auth.chlatwork.com", on).kind, "auth");
  assert.equal(resolveHost("AUTH.chlatwork.com", on).kind, "auth");
  assert.equal(resolveHost("chlatwork.com", on).kind, "main");
  assert.equal(resolveHost("expense.chlatwork.com", on).kind, "product");
  assert.equal(signInUrl(on.authOrigin, "product", "/a?b=1"), "/api/auth/sso/start?redirect=%2Fa%3Fb%3D1");
  // The sign-in host signs people in itself, and previews are not registered applications.
  assert.equal(signInUrl(on.authOrigin, "auth", "/"), null);
  assert.equal(signInUrl(on.authOrigin, "preview", "/"), null);
});

test("the sign-in host must be an exact origin on its own host", () => {
  assert.throws(() => createDomainConfig({ authOrigin: "https://chlatwork.com" }), /distinct hosts/);
  assert.throws(() => createDomainConfig({ authOrigin: "https://expense.chlatwork.com" }), /distinct hosts/);
  assert.throws(() => createDomainConfig({ authOrigin: "http://auth.chlatwork.com" }));
  assert.throws(() => createDomainConfig({ authOrigin: "https://auth.chlatwork.com/login" }));
  assert.equal(createDomainConfig({ authOrigin: "http://auth.localhost:3001" }).authOrigin, "http://auth.localhost:3001");
});

test("the sign-in host is never indexed and shows only the sign-in page", () => {
  const config = createDomainConfig({ authOrigin: AUTH });
  const context = resolveHost("auth.chlatwork.com", config);
  assert.deepEqual(sitemapUrls(["/", "/login"], config, context), []);
  assert.equal(robotsText(config, context), "User-agent: *\nDisallow: /\n");
  assert.equal(isAuthHostPage("/login"), true);
  assert.equal(isAuthHostPage("/login/?redirect=%2Fauthorize"), true);
  for (const path of ["/", "/account", "/tools/expense-tracker", "/login/extra"]) assert.equal(isAuthHostPage(path), false);
  const middleware = read("app/middleware/00.product-domain.global.ts");
  assert.match(middleware, /context\.kind === "auth"[\s\S]*isAuthHostPage\(to\.path\)[\s\S]*config\.mainOrigin/);
});

test("an authorization request carries PKCE, state and a nonce to the exact callback", () => {
  const url = new URL(authorizeUrl(AUTH, EXPENSE, { state: "st", nonce: "no", silent: false }, "challenge"));
  assert.equal(url.origin + url.pathname, `${AUTH}/authorize`);
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    response_type: "code",
    client_id: EXPENSE,
    redirect_uri: `${EXPENSE}/api/auth/sso/callback`,
    scope: "openid profile email",
    state: "st",
    nonce: "no",
    code_challenge: "challenge",
    code_challenge_method: "S256",
  });
  const silent = new URL(authorizeUrl(AUTH, EXPENSE, { state: "st", nonce: "no", silent: true }, "challenge"));
  assert.equal(silent.searchParams.get("prompt"), "none");
});

test("the authorization endpoint accepts only the code flow with S256", () => {
  const ok = parseAuthorizeRequest(validQuery);
  assert.ok("request" in ok);
  assert.deepEqual(ok.request, {
    clientId: EXPENSE,
    redirectUri: `${EXPENSE}/api/auth/sso/callback`,
    state: validQuery.state,
    codeChallenge: validQuery.code_challenge,
    nonce: validQuery.nonce,
    silent: false,
  });
  const silent = parseAuthorizeRequest({ ...validQuery, prompt: "none" });
  assert.ok("request" in silent && silent.request.silent);

  const errors: Array<[Record<string, unknown>, string]> = [
    [{ response_type: "token" }, "unsupported_response_type"],
    [{ response_type: "id_token" }, "unsupported_response_type"],
    [{ scope: "profile" }, "invalid_scope"],
    [{ code_challenge_method: "plain" }, "invalid_request"],
    [{ code_challenge_method: undefined }, "invalid_request"],
    [{ code_challenge: "short" }, "invalid_request"],
    [{ code_challenge: undefined }, "invalid_request"],
    [{ state: "" }, "invalid_request"],
    [{ state: "has space and <script>".padEnd(32, "x") }, "invalid_request"],
    [{ state: ["a".repeat(32), "b".repeat(32)] }, "invalid_request"],
    [{ nonce: "n".repeat(256) }, "invalid_request"],
  ];
  for (const [change, error] of errors) {
    const result = parseAuthorizeRequest({ ...validQuery, ...change });
    assert.ok("error" in result, JSON.stringify(change));
    assert.equal(result.error, error, JSON.stringify(change));
  }
});

test("authorization responses name the issuer and keep existing query order safe", () => {
  const redirect = `${EXPENSE}/api/auth/sso/callback`;
  const success = new URL(authorizeResponseUrl(redirect, AUTH, "st", { code: "c0de" }));
  assert.equal(success.origin + success.pathname, redirect);
  assert.deepEqual(Object.fromEntries(success.searchParams), { code: "c0de", state: "st", iss: AUTH });
  const failure = new URL(authorizeResponseUrl(redirect, AUTH, "st", { error: "login_required" }));
  assert.deepEqual(Object.fromEntries(failure.searchParams), { error: "login_required", state: "st", iss: AUTH });
  // A hostile state value stays a parameter; it cannot add or replace one.
  const hostile = new URL(authorizeResponseUrl(redirect, AUTH, "x&code=evil#frag", { error: "access_denied" }));
  assert.equal(hostile.searchParams.get("code"), null);
  assert.equal(hostile.hash, "");
});

test("flow state survives its cookie, and damaged cookies are rejected", () => {
  const flow = { state: "s", verifier: "v", nonce: "n", returnPath: "/tools/x?q=a%20b&r=%2F#top", silent: true };
  assert.deepEqual(decodeFlow(encodeFlow(flow)), flow);
  for (const value of [undefined, "", "not-json", "{}", JSON.stringify({ ...flow, silent: "yes" }), JSON.stringify({ ...flow, state: 1 })]) {
    assert.equal(decodeFlow(value), null);
  }
});

test("ID token claims are read without trusting malformed input", () => {
  const token = (claims: unknown) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
  assert.deepEqual(idTokenClaims(token({ nonce: "n", name: "សុខា" })), { nonce: "n", name: "សុខា" });
  for (const value of [undefined, 42, "", "one-part", "a.!!!.c", token([1, 2]), token("text"), token(null)]) {
    assert.equal(idTokenClaims(value), null);
  }
});

test("the sign-in hint is only offered to hosts inside its configured domain", () => {
  assert.equal(hintCookieDomain("auth.chlatwork.com", ".chlatwork.com"), "chlatwork.com");
  assert.equal(hintCookieDomain("chlatwork.com", "chlatwork.com"), "chlatwork.com");
  assert.equal(hintCookieDomain("EXPENSE.chlatwork.com:443", "chlatwork.com"), "chlatwork.com");
  for (const [host, configured] of [
    ["anotherdomain.com", "chlatwork.com"],
    ["evilchlatwork.com", "chlatwork.com"],
    ["chlatwork.com.evil.example", "chlatwork.com"],
    ["auth.chlatwork.com", ""],
    ["auth.chlatwork.com", "com"],
    ["localhost:3001", "localhost"],
    ["auth.chlatwork.com", "chlatwork.com; Path=/"],
  ]) assert.equal(hintCookieDomain(host!, configured!), null, `${host} / ${configured}`);
});

test("only a hinted, signed-out page navigation triggers a silent check", () => {
  const visit = { method: "GET", path: "/tools/expense-tracker?tab=1", fetchDest: "document", fetchMode: "navigate", signedIn: false, hinted: true, alreadyChecked: false };
  assert.equal(shouldCheckSilently(visit), true);
  const never: Array<Partial<typeof visit>> = [
    { hinted: false },          // first-time visitors and crawlers are never redirected
    { signedIn: true },
    { alreadyChecked: true },   // no redirect loop after a check that found nothing
    { method: "POST" },
    { fetchDest: "empty" },     // fetch() and XHR
    { fetchDest: "iframe" },
    { fetchDest: undefined },   // browsers and bots that do not send fetch metadata
    { fetchMode: "cors" },
    { path: "/api/auth/me" },
    { path: "/api/auth/sso/callback?code=x" },
    { path: "/_nuxt/entry.js" },
    { path: "/login?redirect=%2Faccount" },
    { path: "/.well-known/openid-configuration" },
  ];
  for (const change of never) assert.equal(shouldCheckSilently({ ...visit, ...change }), false, JSON.stringify(change));
});

test("applications keep host-only HttpOnly sessions and never a shared session cookie", () => {
  const auth = read("server/utils/auth.ts");
  const sso = read("server/utils/sso.ts");
  // Session cookies: no Domain attribute anywhere in the options that carry tokens.
  const cookieOptions = auth.slice(auth.indexOf("function cookieOptions"), auth.indexOf("export function apiBaseUrl"));
  assert.match(cookieOptions, /httpOnly: true/);
  assert.doesNotMatch(cookieOptions, /domain/i);
  // State and the PKCE verifier are HttpOnly, host-only and limited to the sign-in routes.
  const flow = sso.slice(sso.indexOf("export function setFlow"), sso.indexOf("export function takeFlow"));
  assert.match(flow, /httpOnly: true/);
  assert.match(flow, /path: "\/api\/auth\/sso"/);
  assert.doesNotMatch(flow, /domain/);
  // The only cookie with a Domain is the hint, whose value is a constant.
  assert.equal(sso.match(/\bdomain,?\s*\n?\s*\}/g)?.length, 2);
  assert.match(sso, /setCookie\(event, HINT_COOKIE, "1",/);
  // Other tests load auth.ts in plain Node, where it may import nothing but h3.
  assert.deepEqual([...auth.matchAll(/from "([^"]+)"/g)].map((match) => match[1]), ["h3"]);
  for (const file of ["server/api/auth/google.post.ts", "server/api/auth/telegram.post.ts", "server/api/auth/telegram/callback.get.ts", "server/routes/authorize.get.ts"]) {
    assert.match(read(file), /markCentralSignIn\(event\)/, file);
  }
  assert.doesNotMatch(sso, /HINT_COOKIE,\s*(?!"1")[a-z]/);
});

test("the callback binds the response to this browser's request before opening a session", () => {
  const callback = read("server/api/auth/sso/callback.get.ts");
  assert.match(callback, /const flow = takeFlow\(event\)/);
  assert.match(callback, /query\.state !== flow\.state/);
  assert.match(callback, /query\.iss !== authOrigin/);
  assert.match(callback, /code_verifier: flow\.verifier/);
  assert.match(callback, /claims\?\.nonce !== flow\.nonce \|\| claims\.aud !== clientOrigin/);
  assert.ok(callback.indexOf("claims?.nonce") < callback.indexOf("setAuthCookies(event"));
  // A silent check that fails must not show an error or sign anyone out.
  const fail = callback.slice(callback.indexOf("function fail"), callback.indexOf("// Finishes"));
  assert.ok(fail.indexOf("flow?.silent") < fail.indexOf("clearAuthCookies"));
  assert.match(fail, /markCheckedSilently\(event\)/);
  // Tokens stay on the server.
  assert.doesNotMatch(callback, /return \{[^}]*(access_token|refresh_token)/);
});

test("the authorization endpoint confirms the client before it redirects anywhere", () => {
  const authorize = read("server/routes/authorize.get.ts");
  assert.match(authorize, /requireAuthHost\(event\)/);
  const check = authorize.indexOf('"/auth/sso/client"');
  assert.ok(check > 0 && check < authorize.indexOf("sendRedirect(event, authorizeResponseUrl"));
  assert.ok(check < authorize.indexOf("parseAuthorizeRequest(query)"));
  assert.match(authorize, /request\.silent\) return await respond\(\{ error: "login_required" \}\)/);
  assert.match(authorize, /clearAuthCookies\(event\);\n\s*if \(request\.silent\)/);
  // Resuming after sign-in goes through the same checks again, as a same-host relative path.
  assert.equal(safeReturnPath("/authorize?client_id=https%3A%2F%2Fexpense.chlatwork.com&state=abc"), "/authorize?client_id=https%3A%2F%2Fexpense.chlatwork.com&state=abc");
  assert.equal(safeReturnPath("//evil.example/authorize"), "/account");
});

test("provider endpoints exist only on the sign-in host, and client routes only on applications", () => {
  for (const file of ["server/routes/authorize.get.ts", "server/routes/token.post.ts", "server/routes/userinfo.get.ts", "server/routes/.well-known/openid-configuration.get.ts", "server/routes/.well-known/jwks.json.get.ts"]) {
    assert.ok(existsSync(file), file);
    assert.match(read(file), /requireAuthHost\(event\)/, file);
  }
  for (const file of ["server/api/auth/sso/start.get.ts", "server/api/auth/sso/callback.get.ts"]) {
    assert.match(read(file), /requireSsoClient\(event\)/, file);
  }
  assert.doesNotMatch(read("server/routes/userinfo.get.ts"), /requestAuthenticatedApi|getAccessToken/);
});

test("signing out ends the shared session and tells sibling hosts there is nothing to join", () => {
  for (const file of ["server/api/auth/logout.post.ts", "server/api/auth/logout-all.post.ts", "server/api/auth/sessions/[id].delete.ts"]) {
    const source = read(file);
    assert.match(source, /clearAuthCookies\(event\)/, file);
    assert.match(source, /clearSignInHint\(event\)/, file);
  }
  const service = read("api/src/auth/auth.service.ts");
  assert.match(service, /if \(stored\?\.sessionId\) await this\.endSessions\(\{ id: stored\.sessionId \}\)/);
});

test("the Telegram Mini App keeps signing in on its own host", () => {
  const buttons = read("app/components/auth/SocialAuthButtons.vue");
  // Mini App data exists only on the host Telegram opened, so it is handled before any redirect.
  assert.ok(buttons.indexOf("telegram?.initData") < buttons.indexOf("centralSignInUrl.value) {"));
  assert.match(buttons, /props\.autoRedirect && !route\.query\.sso/);
});
