import { isStoryInvitationPath, STORY_INVITATION_PATH } from "./our-story.ts";

/** Capability URLs must stay out of telemetry and search indexes, even on the legacy main-host path. */
export function isPrepPublicPath(path: string) {
  return /^\/(?:prephub\/)?shared\//.test(path);
}

export function isPrivateLinkPath(path: string) {
  return isPrepPublicPath(path) || isStoryInvitationPath(path);
}

export function filterPrepShareTelemetry<T extends { url: string }>(
  event: T,
): T | null {
  try {
    return isPrivateLinkPath(new URL(event.url).pathname) ? null : event;
  } catch {
    return null;
  }
}

/** Runs before gtag loads. Keep the document blocked after a public visit so late events cannot carry its URL. */
export function prepShareGoogleGuardScript(measurementId: string) {
  return `(() => {
    const key = ${JSON.stringify("ga-disable-" + measurementId)};
    const protect = () => {
      const path = window.location.pathname;
      let storyPath = path;
      try { storyPath = decodeURI(path); } catch (_) {}
      if (/^\\/(?:prephub\\/)?shared\\//.test(path) || ${STORY_INVITATION_PATH}.test(storyPath)) window[key] = true;
    };
    protect();
    window.addEventListener('popstate', protect, true);
  })();`;
}
