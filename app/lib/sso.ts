// Pure single sign-on policy shared by the Nitro routes and their tests. No I/O and no secrets.

/** The one path an application receives authorization codes on. The API registers exactly this. */
export const SSO_CALLBACK_PATH = "/api/auth/sso/callback";
export const SSO_START_PATH = "/api/auth/sso/start";
export const SSO_SCOPE = "openid profile email";

export interface SsoFlow {
  state: string;
  verifier: string;
  nonce: string;
  /** Where the browser was going on this host. Always a same-host path. */
  returnPath: string;
  /** A silent check must never show a sign-in page or an error. */
  silent: boolean;
}

export interface AuthorizeRequest {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  nonce?: string;
  /** prompt=none: answer from the existing session or fail, without showing anything. */
  silent: boolean;
}

const single = (value: unknown) => (typeof value === "string" ? value : "");

export function authorizeUrl(
  authOrigin: string,
  clientOrigin: string,
  flow: Pick<SsoFlow, "state" | "nonce" | "silent">,
  codeChallenge: string,
) {
  const url = new URL("/authorize", authOrigin);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientOrigin,
    redirect_uri: `${clientOrigin}${SSO_CALLBACK_PATH}`,
    scope: SSO_SCOPE,
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    ...(flow.silent ? { prompt: "none" } : {}),
  }).toString();
  return url.toString();
}

/**
 * Checks everything about an authorization request except whether the client is registered, which
 * only the API knows. An error here is reported to the application, so call it only after the
 * client and redirect URI were confirmed.
 */
export function parseAuthorizeRequest(
  query: Record<string, unknown>,
): { request: AuthorizeRequest } | { error: string; description: string } {
  const invalid = (description: string) => ({ error: "invalid_request", description });
  const state = single(query.state);
  // Without state the application could not tell its own request from a forged response.
  if (!/^[A-Za-z0-9._~-]{16,255}$/.test(state)) return invalid("state is required");
  if (single(query.response_type) !== "code") {
    return { error: "unsupported_response_type", description: "Only the code flow is supported" };
  }
  if (!single(query.scope).split(" ").includes("openid")) {
    return { error: "invalid_scope", description: "The openid scope is required" };
  }
  if (single(query.code_challenge_method) !== "S256") return invalid("PKCE with S256 is required");
  const codeChallenge = single(query.code_challenge);
  if (!/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) return invalid("Invalid code_challenge");
  const nonce = single(query.nonce);
  if (nonce.length > 255) return invalid("Invalid nonce");
  return {
    request: {
      clientId: single(query.client_id),
      redirectUri: single(query.redirect_uri),
      state,
      codeChallenge,
      ...(nonce ? { nonce } : {}),
      silent: single(query.prompt).split(" ").includes("none"),
    },
  };
}

/** The authorization response. `iss` lets the application reject a response from another server. */
export function authorizeResponseUrl(
  redirectUri: string,
  issuer: string,
  state: string,
  result: { code: string } | { error: string; description?: string },
) {
  const url = new URL(redirectUri);
  if ("code" in result) url.searchParams.set("code", result.code);
  else {
    url.searchParams.set("error", result.error);
    if (result.description) url.searchParams.set("error_description", result.description);
  }
  if (state) url.searchParams.set("state", state);
  url.searchParams.set("iss", issuer);
  return url.toString();
}

export function encodeFlow(flow: SsoFlow) {
  return JSON.stringify(flow);
}

export function decodeFlow(value: string | undefined): SsoFlow | null {
  if (!value) return null;
  try {
    const flow = JSON.parse(value) as Partial<SsoFlow>;
    return typeof flow.state === "string" && typeof flow.verifier === "string" &&
      typeof flow.nonce === "string" && typeof flow.returnPath === "string" &&
      typeof flow.silent === "boolean"
      ? (flow as SsoFlow)
      : null;
  } catch {
    return null;
  }
}

/** Reads claims from a token received directly from the token endpoint over TLS. */
export function idTokenClaims(idToken: unknown): Record<string, unknown> | null {
  if (typeof idToken !== "string") return null;
  try {
    const payload = idToken.split(".")[1] ?? "";
    const text = atob(payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "="));
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(text, (character) => character.charCodeAt(0)))) as unknown;
    return claims && typeof claims === "object" && !Array.isArray(claims) ? claims as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/**
 * The domain for the sign-in hint cookie, or null when this host is outside it. A browser rejects
 * a cookie whose Domain does not cover the host that sets it, so there is no point sending one.
 */
export function hintCookieDomain(host: string, configured: string) {
  const domain = configured.trim().toLowerCase().replace(/^\./, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return null;
  const name = host.toLowerCase().replace(/:\d+$/, "");
  return name === domain || name.endsWith(`.${domain}`) ? domain : null;
}

/**
 * Whether to ask the sign-in host, without showing anything, if this browser is already signed in.
 * Only real page navigations qualify, and only when the hint says a central session may exist:
 * crawlers and first-time visitors are never redirected.
 */
export function shouldCheckSilently(input: {
  method: string;
  path: string;
  fetchDest?: string;
  fetchMode?: string;
  signedIn: boolean;
  hinted: boolean;
  alreadyChecked: boolean;
}) {
  if (input.method !== "GET" || input.signedIn || !input.hinted || input.alreadyChecked) return false;
  if (input.fetchDest !== "document" || input.fetchMode !== "navigate") return false;
  const path = input.path.split(/[?#]/, 1)[0]!;
  return !/^\/(?:api|_nuxt|__nuxt|_vercel|\.well-known)(?:\/|$)/.test(path) && path !== "/login";
}

/** What the sign-in host itself may show. Everything else belongs to the main site. */
export function isAuthHostPage(path: string) {
  return path.split(/[?#]/, 1)[0]!.replace(/\/+$/, "") === "/login";
}

/** Where an application sends a browser to sign in, or null while single sign-on is off there. */
export function signInUrl(
  authOrigin: string | null | undefined,
  hostKind: string,
  returnPath: string,
) {
  // Preview hosts are not registered applications; they keep their own sign-in.
  if (!authOrigin || (hostKind !== "main" && hostKind !== "product")) return null;
  return `${SSO_START_PATH}?redirect=${encodeURIComponent(returnPath)}`;
}
