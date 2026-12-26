import { setHeader } from "h3";
import { requestAuthApi } from "../../utils/auth";
import { requireAuthHost } from "../../utils/sso";

// Public keys only. Short caching lets a replaced signing key take effect quickly.
export default defineEventHandler(async (event) => {
  requireAuthHost(event);
  setHeader(event, "Cache-Control", "public, max-age=300");
  return await requestAuthApi(event, "/auth/sso/jwks");
});
