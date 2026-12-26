import { legacyPath, type Product } from "./product-domains.ts";

/**
 * A "secure document" is the Expense Tracker page served with a strict CSP and without ads,
 * analytics, or any other third-party script. A vault may only be unlocked inside one, because a
 * foreign script on the page could read everything the user sees.
 */
export const SECURE_DOCUMENT_QUERY = "vault";
export const SECURE_DOCUMENT_COOKIE = "chlatwork-expense-vault";
/** HttpOnly half of what keeps a vault open between page loads; see `device-session.ts`. */
export const DEVICE_COOKIE = "chlatwork-expense-device";
const TRACKER_PATH = "/tools/expense-tracker";
/**
 * The calendar as vault owners see it: the same page, served by the Expense Tracker application as
 * a secure document, because decrypted amounts may not appear anywhere else.
 */
export const EXPENSE_CALENDAR_PATH = "/tools/expense-calendar";
/** Sent back to the ordinary calendar, so it stops forwarding here once amounts were turned off. */
export const CALENDAR_MONEY_QUERY = "money";

export const isExpenseTrackerPath = (
  path: string,
  product: Product | null | undefined,
) =>
  legacyPath(product ?? undefined, path.split(/[?#]/, 1)[0]!).replace(/\/+$/, "") ===
  TRACKER_PATH;

export const isExpenseCalendarPath = (path: string) =>
  path.split(/[?#]/, 1)[0]!.replace(/\/+$/, "") === EXPENSE_CALENDAR_PATH;

/** Every page an unlocked vault may be used on. Moving between them needs no new page load. */
export const isVaultPagePath = (path: string, product: Product | null | undefined) =>
  isExpenseTrackerPath(path, product) || isExpenseCalendarPath(path);

export function contentSecurityPolicy(nonce: string, development = false) {
  return [
    "default-src 'none'",
    // WebAssembly is needed for Argon2id; JavaScript eval stays blocked.
    `script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    // Named hosts only: an open image policy would let injected markup send data away in a URL.
    "img-src 'self' data: blob: https://*.googleusercontent.com https://t.me https://*.telegram.org https://*.telesco.pe",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Vite's development client assigns script URLs itself, so this applies to production builds.
    ...(development
      ? []
      : [
          "require-trusted-types-for 'script'",
          "trusted-types vue chlatwork-vault-worker",
        ]),
  ].join("; ");
}

/**
 * Without a nonce only foreign scripts are removed and the policy blocks every inline one. That is
 * for rendered page content, where a script tag could only come from injected markup.
 */
export function hardenScripts(html: string, nonce: string | null) {
  return html.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (tag, attributes: string, content: string) => {
      const source = /\bsrc\s*=\s*["']?([^"'\s>]+)/i.exec(attributes)?.[1];
      if (source && /^(?:https?:)?\/\//i.test(source)) return "";
      // The consent bootstrap only exists to feed Google's script, which is not on this page.
      if (!source && content.includes('gtag("consent"')) return "";
      if (nonce === null) return tag;
      return `<script nonce="${nonce}"${attributes}>${content}</script>`;
    },
  );
}
