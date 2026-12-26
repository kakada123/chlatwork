import { clearAuthCookies, getAccessToken, getRefreshToken, requestAuthApi } from "../../utils/auth";
import { clearSignInHint } from "../../utils/sso";

export default defineEventHandler(async (event) => {
  const accessToken = getAccessToken(event);
  const refreshToken = getRefreshToken(event);
  try {
    await requestAuthApi(event, "/auth/logout", {
      method: "POST",
      body: refreshToken ? { refreshToken } : {},
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
  } finally {
    clearAuthCookies(event);
    // The API ended the shared session, so sibling hosts have nothing left to join.
    clearSignInHint(event);
  }
  return { message: "Logged out successfully" };
});
