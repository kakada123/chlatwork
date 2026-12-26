import { readBody } from "h3";
import { clearAuthCookies, requestAuthenticatedApi } from "../../utils/auth";
import { clearSignInHint } from "../../utils/sso";

// Ends every sign-in for the account. keepCurrent leaves this browser signed in.
export default defineEventHandler(async (event) => {
  const body = await readBody<{ keepCurrent?: unknown }>(event).catch(() => null);
  const result = await requestAuthenticatedApi<{ revoked: number; current: boolean }>(event, "/auth/logout-all", {
    method: "POST",
    body: { keepCurrent: body?.keepCurrent === true },
  });
  if (result.current) {
    clearAuthCookies(event);
    clearSignInHint(event);
  }
  return result;
});
