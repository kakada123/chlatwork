import {
  createError,
  defineEventHandler,
  getHeader,
  getRouterParam,
  proxyRequest,
  setResponseHeader,
} from "h3";
import { apiBaseUrl, getFreshAccessToken } from "../../utils/auth";

const ID = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const routes: Record<string, RegExp> = {
  GET: new RegExp(`^(options|jobs|assets|assets/${ID}/audio)$`),
  POST: new RegExp(`^(plan|estimate|jobs|jobs/${ID}/(cancel|retry)|assets/${ID}/duplicate)$`),
  PATCH: new RegExp(`^assets/${ID}$`),
  DELETE: new RegExp(`^assets/${ID}$`),
};
export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, "path") || "";
  const json = getHeader(event, "content-type")?.split(";")[0] === "application/json";
  // Writes must be JSON, which a form on another site cannot send.
  if (!routes[event.method]?.test(path) || (event.method !== "GET" && !json))
    throw createError({ statusCode: 400 });
  const token = await getFreshAccessToken(event);
  // An asset's bytes never change, so its own cache header is kept. Everything else is live.
  if (!path.endsWith("/audio")) setResponseHeader(event, "Cache-Control", "private, no-store");
  const query = event.path.includes("?") ? event.path.slice(event.path.indexOf("?")) : "";
  return proxyRequest(event, apiBaseUrl(event) + "/audio-studio/" + path + query, {
    streamRequest: true,
    headers: { Authorization: "Bearer " + token, Cookie: "" },
  });
});
