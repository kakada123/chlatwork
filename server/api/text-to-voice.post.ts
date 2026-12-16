import {
  createError,
  defineEventHandler,
  getHeader,
  proxyRequest,
  setResponseHeader,
} from "h3";
import { apiBaseUrl, getFreshAccessToken } from "../utils/auth";

export default defineEventHandler(async (event) => {
  const type = getHeader(event, "content-type")?.split(";")[0];
  const encode = type === "multipart/form-data";
  if (!encode && type !== "application/json")
    throw createError({ statusCode: 415 });
  const access = await getFreshAccessToken(event);
  setResponseHeader(event, "Cache-Control", "private, no-store");
  return proxyRequest(
    event,
    apiBaseUrl(event) + "/text-to-voice" + (encode ? "/encode" : ""),
    {
      streamRequest: true,
      headers: { Authorization: "Bearer " + access, Cookie: "" },
    },
  );
});
