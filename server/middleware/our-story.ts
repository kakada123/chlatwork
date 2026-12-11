import { defineEventHandler, setResponseHeaders } from "h3";
import { isStoryInvitationPath } from "../../app/lib/our-story";

export default defineEventHandler((event) => {
  if (!isStoryInvitationPath(event.path)) return;

  // Vue Router accepts case and encoding variations of the path.
  setResponseHeaders(event, {
    "Cache-Control": "private, no-store",
    "Content-Security-Policy":
      "script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
  });
});
