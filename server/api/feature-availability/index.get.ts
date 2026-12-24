import { setResponseHeader } from "h3";
import { apiBaseUrl } from "../../utils/auth";

type Availability = { disabled: string[] };

/**
 * Every page render asks for this one small public list, all from the same server address, and the API allows
 * 60 requests a minute from one address. Without a short memory a busy minute answered pages, and the chat apps
 * reading them for a link preview, with an error.
 */
const FRESH_MS = 5_000;
/** During an API outage the last answer stays usable this long; after that, tools report the problem. */
const LAST_ANSWER_MS = 60_000;
let known: { value: Availability; at: number } | null = null;
let pending: Promise<Availability> | null = null;

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  if (known && Date.now() - known.at < FRESH_MS) return known.value;
  // Public status never needs browser session cookies or bearer tokens, so none are passed on.
  pending ??= $fetch<Availability>(`${apiBaseUrl(event)}/feature-availability`, { retry: 0, timeout: 5_000 })
    .then((value) => { known = { value, at: Date.now() }; return value; })
    .finally(() => { pending = null; });
  try {
    return await pending;
  } catch {
    if (known && Date.now() - known.at < LAST_ANSWER_MS) return known.value;
    throw createError({ statusCode: 503, statusMessage: "Tool availability is unavailable" });
  }
});
