import { randomBytes } from "node:crypto";
import { getCookie, getHeader, getQuery, getRequestProtocol, setCookie, setResponseHeader, type H3Event } from "h3";
import {
  contentSecurityPolicy,
  DEVICE_COOKIE,
  hardenScripts,
  isExpenseCalendarPath,
  isExpenseTrackerPath,
  SECURE_DOCUMENT_COOKIE,
  SECURE_DOCUMENT_QUERY,
} from "../../app/lib/secure-document";
import { requestDomain } from "../utils/product-domain";

const DEVICE_SECRET = /^[A-Za-z0-9+/]{43}=$/;
const THIRTY_DAYS = 30 * 24 * 60 * 60;

/**
 * Only for a page the browser is navigating to. A script elsewhere on the site could otherwise
 * fetch or frame this page and read the secret; it cannot forge `Sec-Fetch-Dest`.
 */
function deviceSecret(event: H3Event) {
  if (getHeader(event, "sec-fetch-dest") !== "document") return null;
  const known = getCookie(event, DEVICE_COOKIE);
  const secret = known && DEVICE_SECRET.test(known) ? known : randomBytes(32).toString("base64");
  setCookie(event, DEVICE_COOKIE, secret, {
    httpOnly: true,
    secure: getRequestProtocol(event, { xForwardedProto: true }) === "https",
    sameSite: "lax",
    path: "/",
    maxAge: THIRTY_DAYS,
  });
  return secret;
}

/** Serves vault owners an Expense Tracker page that no third-party script can run on. */
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook("request", (event) => {
    const asked =
      getQuery(event)[SECURE_DOCUMENT_QUERY] !== undefined ||
      getCookie(event, SECURE_DOCUMENT_COOKIE) === "1";
    if (event.path.startsWith("/api/")) return;
    // The calendar with amounts exists only for vault owners, so it is always protected.
    if (isExpenseCalendarPath(event.path)) {
      event.context.secureDocument = true;
      return;
    }
    if (!asked) return;
    const { context } = requestDomain(event);
    if (isExpenseTrackerPath(event.path, context.product))
      event.context.secureDocument = true;
  });
  nitro.hooks.hook("render:html", (html, { event }) => {
    if (!event.context.secureDocument) return;
    const nonce = randomBytes(16).toString("base64");
    setResponseHeader(
      event,
      "Content-Security-Policy",
      contentSecurityPolicy(nonce, import.meta.dev),
    );
    // Also keeps browsers from restoring a decrypted page out of their back/forward cache.
    setResponseHeader(event, "Cache-Control", "private, no-store");
    setResponseHeader(event, "Referrer-Policy", "no-referrer");
    // Cuts the link to a page that opened this one, which could otherwise read it directly.
    setResponseHeader(event, "Cross-Origin-Opener-Policy", "same-origin");
    html.htmlAttrs.push('data-secure-document=""');
    const secret = deviceSecret(event);
    if (secret) html.htmlAttrs.push(`data-vault-device="${secret}"`);
    for (const section of ["head", "bodyPrepend", "body", "bodyAppend"] as const)
      html[section] = html[section].map((part) => hardenScripts(part, section === "body" ? null : nonce));
  });
});
