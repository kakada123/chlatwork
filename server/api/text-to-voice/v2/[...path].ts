import {
  createError,
  defineEventHandler,
  getHeader,
  getRouterParam,
  proxyRequest,
  setResponseHeader,
} from "h3";
import { apiBaseUrl, getFreshAccessToken } from "../../../utils/auth";
export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, "path") || "";
  const valid =
    event.method === "GET"
      ? /^(options|jobs\/[a-f0-9]{64}(\/audio)?)$/.test(path)
      : event.method === "POST" &&
        getHeader(event, "content-type")?.split(";")[0] ===
          "application/json" &&
        /^(review|analyze|jobs|jobs\/[a-f0-9]{64}\/cancel)$/.test(path);
  if (!valid) throw createError({ statusCode: 400 });
  const token = await getFreshAccessToken(event);
  setResponseHeader(event, "Cache-Control", "private, no-store");
  return proxyRequest(event, apiBaseUrl(event) + "/text-to-voice/v2/" + path, {
    streamRequest: true,
    headers: { Authorization: "Bearer " + token, Cookie: "" },
  });
});
