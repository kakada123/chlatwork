import { getHeader, sendRedirect } from "h3";
import { shouldCheckSilently, SSO_START_PATH } from "../../app/lib/sso";
import { hasAuthCookies } from "../utils/auth";
import { hasSignInHint, noStore, ssoContext, wasCheckedSilently } from "../utils/sso";

// Signs a returning visitor in without a click: when this host has no session but the browser has
// signed in to ChlatWork before, ask the central sign-in host once and come straight back.
export default defineEventHandler((event) => {
  if (!ssoContext(event).isClient) return;
  const check = shouldCheckSilently({
    method: event.method,
    path: event.path,
    fetchDest: getHeader(event, "sec-fetch-dest"),
    fetchMode: getHeader(event, "sec-fetch-mode"),
    signedIn: hasAuthCookies(event),
    hinted: hasSignInHint(event),
    alreadyChecked: wasCheckedSilently(event),
  });
  if (!check) return;
  noStore(event);
  return sendRedirect(event, `${SSO_START_PATH}?silent=1&redirect=${encodeURIComponent(event.path)}`, 302);
});
