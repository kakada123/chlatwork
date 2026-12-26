import { createError, getRouterParam } from "h3";
import { clearAuthCookies, requestAuthenticatedApi } from "../../../utils/auth";
import { clearSignInHint } from "../../../utils/sso";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 400, statusMessage: "Invalid session" });
  const result = await requestAuthenticatedApi<{ current: boolean }>(event, `/auth/sessions/${id}`, {
    method: "DELETE",
  });
  if (result.current) {
    clearAuthCookies(event);
    clearSignInHint(event);
  }
  return result;
});
