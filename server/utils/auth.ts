import {
  createError,
  deleteCookie,
  getCookie,
  getHeader,
  readBody,
  setCookie,
  getRequestURL,
  type H3Event,
} from "h3";

const ACCESS_TOKEN_COOKIE = "chlatwork_access_token";
const REFRESH_TOKEN_COOKIE = "chlatwork_refresh_token";
const ACCESS_TOKEN_MAX_AGE = 15 * 60;
const REFRESH_TOKEN_MAX_AGE = 30 * 24 * 60 * 60;

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  avatarUrl: string | null;
  role: string;
  providers: Array<"GOOGLE" | "TELEGRAM">;
}

export interface AuthTokenResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

interface ApiErrorBody {
  code?: unknown;
  message?: string | string[];
  error?: string;
}

function cookieOptions(event: H3Event, maxAge: number) {
  const forwardedProto = getHeader(event, "x-forwarded-proto")?.split(",")[0]?.trim();
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: forwardedProto === "https" || getRequestURL(event).protocol === "https:",
    path: "/",
    maxAge,
  };
}

export function apiBaseUrl(event: H3Event) {
  const value = useRuntimeConfig(event).authApiBaseUrl;
  if (!value) {
    throw createError({ statusCode: 503, statusMessage: "Authentication service is not configured" });
  }
  return value.replace(/\/$/, "");
}

export async function readAuthBody<T>(event: H3Event) {
  return await readBody<T>(event);
}

export async function requestAuthApi<T>(
  event: H3Event,
  path: string,
  options: Parameters<typeof $fetch<T>>[1] = {},
): Promise<T> {
  try {
    return (await $fetch(`${apiBaseUrl(event)}${path}`, options)) as T;
  } catch (error) {
    const fetchError = error as {
      statusCode?: number;
      response?: { status?: number; _data?: ApiErrorBody };
    };
    if (fetchError.statusCode && !fetchError.response) {
      throw error;
    }
    const body = fetchError.response?._data;
    const message = Array.isArray(body?.message)
      ? body.message.join(", ")
      : body?.message || body?.error || "Authentication request failed";
    const statusCode = fetchError.response?.status ?? 502;
    // Forward only recognized public codes on their own routes, never provider diagnostics.
    const data =
      statusCode === 502 &&
      path.startsWith("/youtube-downloader/") &&
      body?.code === "UPSTREAM_AUTH_REQUIRED"
        ? { code: "UPSTREAM_AUTH_REQUIRED" }
        : statusCode === 503 &&
            path.startsWith("/food/") &&
            body?.code === "FOOD_PLACES_RATE_LIMITED"
          ? { code: "FOOD_PLACES_RATE_LIMITED" }
          : undefined;
    throw createError({ statusCode, statusMessage: message, data });
  }
}

export const getAccessToken = (event: H3Event) => {
  const auth = getHeader(event, "authorization");
  if (auth && /^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, "").trim();
  }
  return getCookie(event, ACCESS_TOKEN_COOKIE);
};
export const getRefreshToken = (event: H3Event) => getCookie(event, REFRESH_TOKEN_COOKIE);
export const hasAuthCookies = (event: H3Event) =>
  Boolean(getCookie(event, ACCESS_TOKEN_COOKIE) || getCookie(event, REFRESH_TOKEN_COOKIE));

/** The browser's User-Agent, forwarded so the API can name the device in the session list. */
export function deviceHeaders(event: H3Event): Record<string, string> {
  const userAgent = getHeader(event, "user-agent");
  return userAgent ? { "User-Agent": userAgent.slice(0, 512) } : {};
}

export async function getFreshAccessToken(event: H3Event) {
  let accessToken = getAccessToken(event);
  if (!accessToken || tokenExpiresSoon(accessToken)) {
    accessToken = (await refreshAuthCookies(event).catch(() => null))?.accessToken;
  }
  if (!accessToken) {
    clearAuthCookies(event);
    throw createError({ statusCode: 401, statusMessage: "Authentication required" });
  }
  return accessToken;
}

export function setAuthCookies(event: H3Event, tokens: AuthTokenResponse) {
  // Tokens remain inaccessible to client-side scripts; the Nuxt server owns refresh and forwarding.
  setCookie(event, ACCESS_TOKEN_COOKIE, tokens.accessToken, cookieOptions(event, ACCESS_TOKEN_MAX_AGE));
  setCookie(event, REFRESH_TOKEN_COOKIE, tokens.refreshToken, cookieOptions(event, REFRESH_TOKEN_MAX_AGE));
}

/**
 * The half of an open Expense Tracker vault that only this server can hand to a page; see
 * `DEVICE_COOKIE` in `app/lib/secure-document.ts`. Named again here because this file is loaded by
 * tests that cannot resolve application imports.
 */
export const VAULT_DEVICE_COOKIE = "chlatwork-expense-device";

export function clearAuthCookies(event: H3Event) {
  deleteCookie(event, ACCESS_TOKEN_COOKIE, { path: "/" });
  deleteCookie(event, REFRESH_TOKEN_COOKIE, { path: "/" });
  // A vault must stay locked after sign-out, also one that ended in another ChlatWork app. Without
  // this secret the keys a trusted browser kept can no longer be opened, so the next sign-in has
  // to unlock again.
  deleteCookie(event, VAULT_DEVICE_COOKIE, { path: "/" });
}

export async function refreshAuthCookies(event: H3Event) {
  const refreshToken = getRefreshToken(event);
  if (!refreshToken) return null;

  const tokens = await requestAuthApi<AuthTokenResponse>(event, "/auth/refresh", {
    method: "POST",
    body: { refreshToken },
  });
  setAuthCookies(event, tokens);
  return tokens;
}

export async function requestAuthenticatedApi<T>(
  event: H3Event,
  path: string,
  options: Parameters<typeof $fetch<T>>[1] = {},
): Promise<T> {
  let accessToken = getAccessToken(event);

  if (!accessToken) {
    const refreshed = await refreshAuthCookies(event).catch(() => null);
    accessToken = refreshed?.accessToken;
  }

  if (!accessToken) {
    clearAuthCookies(event);
    throw createError({ statusCode: 401, statusMessage: "Authentication required" });
  }

  const send = (token: string) => {
    const headers = new Headers(options.headers as HeadersInit | undefined);
    headers.set("Authorization", `Bearer ${token}`);
    return requestAuthApi<T>(event, path, {
      ...options,
      headers,
    });
  };

  try {
    return await send(accessToken);
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode !== 401) throw error;
    const refreshed = await refreshAuthCookies(event).catch(() => null);
    if (!refreshed) {
      clearAuthCookies(event);
      throw createError({ statusCode: 401, statusMessage: "Authentication required" });
    }
    return await send(refreshed.accessToken);
  }
}

export async function requestOptionallyAuthenticatedApi<T>(
  event: H3Event,
  path: string,
  options: Parameters<typeof $fetch<T>>[1] = {},
): Promise<T> {
  let accessToken = getAccessToken(event);
  if (!accessToken && getRefreshToken(event)) {
    accessToken = (await refreshAuthCookies(event).catch(() => null))?.accessToken;
  }
  if (!accessToken) return requestAuthApi<T>(event, path, options);

  const headers = new Headers(options.headers as HeadersInit | undefined);
  headers.set("Authorization", `Bearer ${accessToken}`);
  return requestAuthApi<T>(event, path, { ...options, headers });
}

function tokenExpiresSoon(token: string) {
  try {
    const encoded = (token.split(".")[1] ?? "")
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const payload = JSON.parse(
      atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")),
    ) as { exp?: unknown };
    return typeof payload.exp !== "number" || payload.exp * 1000 < Date.now() + 30_000;
  } catch {
    return true;
  }
}
