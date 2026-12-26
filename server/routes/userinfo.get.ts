import { createError, getHeader, setHeader } from "h3";
import { requestAuthApi } from "../utils/auth";
import { requireAuthHost } from "../utils/sso";

// OpenID Connect UserInfo. Bearer tokens only: the sign-in host's own cookies are never accepted
// here, so another site cannot read a profile through the visitor's browser.
export default defineEventHandler(async (event) => {
  requireAuthHost(event);
  setHeader(event, "Cache-Control", "no-store");
  const authorization = getHeader(event, "authorization");
  if (!authorization || !/^Bearer\s+\S/i.test(authorization)) {
    throw createError({ statusCode: 401, statusMessage: "Authentication required" });
  }
  return await requestAuthApi(event, "/auth/sso/userinfo", { headers: { Authorization: authorization } });
});
