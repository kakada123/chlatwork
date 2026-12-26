import { setHeader } from "h3";
import { requestAuthApi } from "../../utils/auth";
import { requireAuthHost } from "../../utils/sso";

export default defineEventHandler(async (event) => {
  requireAuthHost(event);
  setHeader(event, "Cache-Control", "public, max-age=300");
  return await requestAuthApi(event, "/auth/sso/openid-configuration");
});
