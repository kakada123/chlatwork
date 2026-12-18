import { requestAuthenticatedApi } from "../../../utils/auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  const { since } = getQuery(event);
  const query = typeof since === "string" ? `?${new URLSearchParams({ since })}` : "";
  return await requestAuthenticatedApi(event, `/expenses/vault/records${query}`);
});
