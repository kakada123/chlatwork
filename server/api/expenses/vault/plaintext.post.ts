import { readAuthBody, requestAuthenticatedApi } from "../../../utils/auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  return await requestAuthenticatedApi(event, "/expenses/vault/plaintext", {
    method: "POST",
    body: await readAuthBody(event),
  });
});
