import { timingSafeEqual } from "node:crypto";
import {
  createError,
  defineEventHandler,
  getCookie,
  getHeader,
  setCookie,
  setResponseHeaders,
} from "h3";
import { isStoryInvite } from "../../app/lib/our-story";
import { storyContent } from "../our-story/content";

const cookieName = "chlatwork-our-story";

export default defineEventHandler((event) => {
  setResponseHeaders(event, {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
  });

  // Make local development possible without configuring a production invitation.
  if (import.meta.dev) return storyContent;

  const expected = useRuntimeConfig(event).ourStoryInviteToken;
  const invite = getHeader(event, "authorization")?.match(/^Bearer (.+)$/)?.[1];
  const candidate = invite ?? getCookie(event, cookieName) ?? "";
  const authorized =
    isStoryInvite(expected) &&
    isStoryInvite(candidate) &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(candidate));

  if (!authorized) {
    throw createError({
      statusCode: 401,
      statusMessage: "Invitation required",
    });
  }

  if (invite) {
    // Keep the invitation usable on reload without leaving its token in the URL.
    setCookie(event, cookieName, invite, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/api/our-story",
      maxAge: 60 * 60 * 24,
    });
  }

  return storyContent;
});
