import { readBody, setHeader, setResponseStatus } from "h3";
import { apiBaseUrl } from "../utils/auth";
import { requireAuthHost } from "../utils/sso";

// The OpenID Connect token endpoint named in the discovery document. ChlatWork's own applications
// redeem codes server-to-server; this public route exists for standard client libraries, so it
// passes the API's status and OAuth error body through unchanged.
export default defineEventHandler(async (event) => {
  requireAuthHost(event);
  setHeader(event, "Cache-Control", "no-store");
  const body = await readBody<Record<string, unknown>>(event);
  const response = await $fetch.raw<Record<string, unknown>>(`${apiBaseUrl(event)}/auth/sso/token`, {
    method: "POST",
    body,
    ignoreResponseError: true,
  }).catch(() => null);
  if (!response) {
    setResponseStatus(event, 503);
    return { error: "temporarily_unavailable" };
  }
  setResponseStatus(event, response.status);
  const data = response._data ?? {};
  // Validation failures use the framework's shape; standard clients expect an OAuth error code.
  return response.ok || typeof data.error === "string" && !("statusCode" in data)
    ? data
    : { error: "invalid_request" };
});
