import { createError, deleteCookie, getCookie, getRequestHost, setCookie, setHeader, type H3Event } from "h3";
import { decodeFlow, encodeFlow, hintCookieDomain, type SsoFlow } from "../../app/lib/sso";
import { requestDomain, trustedRequestOrigin } from "./product-domain";

const FLOW_COOKIE = "chlatwork_sso_flow";
const CHECKED_COOKIE = "chlatwork_sso_checked";
const HINT_COOKIE = "chlatwork_sso_hint";
const FLOW_MAX_AGE = 10 * 60;
// How long a host waits before asking the sign-in host again after a silent check found nothing.
const CHECKED_MAX_AGE = 10 * 60;
const HINT_MAX_AGE = 30 * 24 * 60 * 60;

export function ssoContext(event: H3Event) {
  const { config, context } = requestDomain(event);
  const authOrigin = config.authOrigin;
  return {
    authOrigin,
    onAuthHost: Boolean(authOrigin) && context.kind === "auth",
    // Only configured hosts are registered applications. Preview hosts keep their own sign-in.
    isClient: Boolean(authOrigin) && (context.kind === "main" || context.kind === "product"),
    kind: context.kind,
  };
}

/** Sign-in responses carry codes and decisions tied to one browser; nothing may cache them. */
export function noStore(event: H3Event) {
  setHeader(event, "Cache-Control", "no-store");
  setHeader(event, "Referrer-Policy", "no-referrer");
}

export function requireSsoClient(event: H3Event) {
  const sso = ssoContext(event);
  if (!sso.isClient || !sso.authOrigin) throw createError({ statusCode: 404, statusMessage: "Not found" });
  return { authOrigin: sso.authOrigin, clientOrigin: trustedRequestOrigin(event) };
}

export function requireAuthHost(event: H3Event) {
  const sso = ssoContext(event);
  if (!sso.onAuthHost || !sso.authOrigin) throw createError({ statusCode: 404, statusMessage: "Not found" });
  return sso.authOrigin;
}

function secure(event: H3Event) {
  return trustedRequestOrigin(event).startsWith("https://");
}

export function setFlow(event: H3Event, flow: SsoFlow) {
  // Host-only and HttpOnly: the state and PKCE verifier never leave this host or reach a script.
  setCookie(event, FLOW_COOKIE, encodeFlow(flow), {
    httpOnly: true, sameSite: "lax", secure: secure(event), path: "/api/auth/sso", maxAge: FLOW_MAX_AGE,
  });
}

export function takeFlow(event: H3Event) {
  const flow = decodeFlow(getCookie(event, FLOW_COOKIE));
  deleteCookie(event, FLOW_COOKIE, { path: "/api/auth/sso" });
  return flow;
}

export const wasCheckedSilently = (event: H3Event) => getCookie(event, CHECKED_COOKIE) === "1";

export function markCheckedSilently(event: H3Event) {
  setCookie(event, CHECKED_COOKIE, "1", {
    httpOnly: true, sameSite: "lax", secure: secure(event), path: "/", maxAge: CHECKED_MAX_AGE,
  });
}

function hintDomain(event: H3Event) {
  return hintCookieDomain(
    getRequestHost(event, { xForwardedHost: false }),
    String(useRuntimeConfig(event).ssoHintCookieDomain || ""),
  );
}

export const hasSignInHint = (event: H3Event) => getCookie(event, HINT_COOKIE) === "1";

/**
 * Marks that a central sign-in may exist, so sibling hosts know a silent check is worth a redirect.
 * The value is a constant: it identifies nobody and grants nothing. Sessions stay host-only.
 */
export function setSignInHint(event: H3Event) {
  const domain = hintDomain(event);
  if (!domain) return;
  setCookie(event, HINT_COOKIE, "1", {
    httpOnly: true, sameSite: "lax", secure: secure(event), path: "/", maxAge: HINT_MAX_AGE, domain,
  });
}

/** Call after a provider sign-in: on the sign-in host, that session is the central one. */
export function markCentralSignIn(event: H3Event) {
  if (ssoContext(event).onAuthHost) setSignInHint(event);
}

export function clearSignInHint(event: H3Event) {
  const domain = hintDomain(event);
  if (domain) deleteCookie(event, HINT_COOKIE, { path: "/", domain });
}
