import { createError, getQuery, getRequestURL, sendRedirect } from "h3";
import { authorizeResponseUrl, parseAuthorizeRequest } from "../../app/lib/sso";
import { clearAuthCookies, requestAuthApi, requestAuthenticatedApi } from "../utils/auth";
import { markCentralSignIn, noStore, requireAuthHost } from "../utils/sso";

// The OpenID Connect authorization endpoint, served only on the central sign-in host. This host's
// own session is the central one: a browser that has it gets a code without seeing a page.
export default defineEventHandler(async (event) => {
  const issuer = requireAuthHost(event);
  noStore(event);
  const query = getQuery(event);
  const clientId = typeof query.client_id === "string" ? query.client_id : "";
  const redirectUri = typeof query.redirect_uri === "string" ? query.redirect_uri : "";

  // Until the redirect URI is confirmed as registered, nothing may be sent to it, errors included.
  await requestAuthApi(event, "/auth/sso/client", {
    query: { client_id: clientId, redirect_uri: redirectUri },
  }).catch((error: { statusCode?: number }) => {
    throw createError(
      error.statusCode === 400
        ? { statusCode: 400, statusMessage: "This application is not registered for ChlatWork sign-in" }
        : { statusCode: 503, statusMessage: "Sign-in is temporarily unavailable" },
    );
  });

  const state = typeof query.state === "string" ? query.state : "";
  const respond = (result: Parameters<typeof authorizeResponseUrl>[3]) =>
    sendRedirect(event, authorizeResponseUrl(redirectUri, issuer, state, result), 302);

  const parsed = parseAuthorizeRequest(query);
  if ("error" in parsed) return await respond(parsed);
  const { request } = parsed;

  try {
    const { code } = await requestAuthenticatedApi<{ code: string }>(event, "/auth/sso/authorize", {
      method: "POST",
      body: {
        clientId,
        redirectUri,
        codeChallenge: request.codeChallenge,
        codeChallengeMethod: "S256",
        ...(request.nonce ? { nonce: request.nonce } : {}),
      },
    });
    // Renews the hint for as long as the central session keeps being used.
    markCentralSignIn(event);
    return await respond({ code });
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode !== 401) {
      return await respond({ error: "server_error" });
    }
  }

  // Not signed in here. Drop any stale cookies so the sign-in page cannot bounce straight back.
  clearAuthCookies(event);
  if (request.silent) return await respond({ error: "login_required" });
  const resume = `/authorize${getRequestURL(event).search}`;
  return await sendRedirect(event, `/login?redirect=${encodeURIComponent(resume)}`, 302);
});
