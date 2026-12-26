import { getQuery, sendRedirect, type H3Event } from "h3";
import { idTokenClaims, SSO_CALLBACK_PATH, type SsoFlow } from "../../../../app/lib/sso";
import { clearAuthCookies, requestAuthApi, setAuthCookies, type AuthUser } from "../../../utils/auth";
import { clearSignInHint, markCheckedSilently, noStore, requireSsoClient, takeFlow } from "../../../utils/sso";

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  id_token: string;
  user: AuthUser;
}

function fail(event: H3Event, flow: SsoFlow | null) {
  if (flow?.silent) {
    // Nobody asked to sign in, so stay quiet: continue as a visitor and stop re-checking for a while.
    markCheckedSilently(event);
    clearSignInHint(event);
    return sendRedirect(event, flow.returnPath, 302);
  }
  clearAuthCookies(event);
  const redirect = flow ? `&redirect=${encodeURIComponent(flow.returnPath)}` : "";
  return sendRedirect(event, `/login?sso=failed${redirect}`, 302);
}

// Finishes the authorization code flow: checks the response belongs to the request this browser
// started, redeems the code with the PKCE verifier, and opens this host's own HttpOnly session.
export default defineEventHandler(async (event) => {
  const { authOrigin, clientOrigin } = requireSsoClient(event);
  noStore(event);
  const query = getQuery(event);
  const flow = takeFlow(event);
  const code = typeof query.code === "string" ? query.code : "";
  if (
    !flow || !code || query.state !== flow.state ||
    // RFC 9207: a response naming another issuer was not produced by our sign-in host.
    (typeof query.iss === "string" && query.iss !== authOrigin)
  ) {
    return await fail(event, flow);
  }

  try {
    const tokens = await requestAuthApi<TokenResponse>(event, "/auth/sso/token", {
      method: "POST",
      body: {
        grant_type: "authorization_code",
        code,
        code_verifier: flow.verifier,
        client_id: clientOrigin,
        redirect_uri: `${clientOrigin}${SSO_CALLBACK_PATH}`,
      },
    });
    const claims = idTokenClaims(tokens.id_token);
    // The token came straight from the API over TLS; these checks bind it to this exact request.
    if (
      claims?.nonce !== flow.nonce || claims.aud !== clientOrigin ||
      claims.iss !== authOrigin || claims.sub !== tokens.user.id
    ) {
      return await fail(event, flow);
    }
    setAuthCookies(event, {
      user: tokens.user,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
    });
    return await sendRedirect(event, flow.returnPath, 302);
  } catch {
    return await fail(event, flow);
  }
});
