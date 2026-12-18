import { randomBytes } from "node:crypto";
import { getCookie, getQuery, setResponseHeader } from "h3";
import {
  contentSecurityPolicy,
  hardenScripts,
  isExpenseTrackerPath,
  SECURE_DOCUMENT_COOKIE,
  SECURE_DOCUMENT_QUERY,
} from "../../app/lib/secure-document";
import { requestDomain } from "../utils/product-domain";

/** Serves vault owners an Expense Tracker page that no third-party script can run on. */
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook("request", (event) => {
    const asked =
      getQuery(event)[SECURE_DOCUMENT_QUERY] !== undefined ||
      getCookie(event, SECURE_DOCUMENT_COOKIE) === "1";
    if (!asked || event.path.startsWith("/api/")) return;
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
    html.htmlAttrs.push('data-secure-document=""');
    for (const section of ["head", "bodyPrepend", "body", "bodyAppend"] as const)
      html[section] = html[section].map((part) => hardenScripts(part, section === "body" ? null : nonce));
  });
});
