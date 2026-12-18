import { requestAuthenticatedApi } from "../../../utils/auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  const { after } = getQuery(event);
  const query = typeof after === "string" ? `?${new URLSearchParams({ after })}` : "";
  return await requestAuthenticatedApi(event, `/expenses/vault/legacy${query}`);
});
