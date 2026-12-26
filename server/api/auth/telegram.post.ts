import { deviceHeaders, readAuthBody, requestAuthApi, setAuthCookies, type AuthTokenResponse } from "../../utils/auth";
import { markCentralSignIn } from "../../utils/sso";

export default defineEventHandler(async (event) => {
  const body = await readAuthBody<{ initData: string }>(event);
  const auth = await requestAuthApi<AuthTokenResponse>(event, "/auth/telegram", { method: "POST", body, headers: deviceHeaders(event) });
  setAuthCookies(event, auth);
  markCentralSignIn(event);
  return { user: auth.user };
});
