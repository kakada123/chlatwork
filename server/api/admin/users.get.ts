import { getQuery, setResponseHeader } from "h3";
import { requestAuthenticatedApi } from "../../utils/auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const query = getQuery(event);
  const params = new URLSearchParams();
  for (const key of ["search", "page", "role", "status", "userId"]) {
    const value = query[key];
    if (typeof value === "string") params.set(key, value);
  }
  return requestAuthenticatedApi(event, `/admin/users?${params}`);
});
