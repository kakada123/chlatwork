export const STORY_START_DATE = "2026-05-27";
export const STORY_MILESTONE_DAYS = 200;
export const STORY_INVITATION_PATH = /^\/our-story\/?(?:[?#]|$)/i;

export function isStoryInvitationPath(path: string) {
  try {
    return STORY_INVITATION_PATH.test(decodeURI(path));
  } catch {
    return false;
  }
}

export const STORY_CHAPTERS = [
  { id: "letter", title: "The Invitation" },
  { id: "beginning", title: "The Beginning" },
  { id: "memories", title: "Our Memories" },
  { id: "time", title: "Our Time" },
  { id: "reasons", title: "Why I Choose You" },
  { id: "growing", title: "Growing Together" },
  { id: "future", title: "Our Future" },
  { id: "from-my-heart", title: "From My Heart" },
  { id: "finale", title: "Beyond 200" },
] as const;

export type StoryContent = {
  memories: {
    src: string;
    title: string;
    caption: string;
    position?: string;
  }[];
  reasons: string[];
  future: { title: string; promise: string }[];
  letter: { text: string; at: number }[];
  extraLetter: string;
  voice?: string;
};

export function storyTotals(seconds: number) {
  const wholeSeconds = Math.max(0, Math.floor(seconds));
  return [
    Math.floor(wholeSeconds / 86400),
    Math.floor(wholeSeconds / 3600),
    Math.floor(wholeSeconds / 60),
    wholeSeconds,
  ];
}

export function storyInviteFromHash(hash: string) {
  const token = new URLSearchParams(hash.replace(/^#/, "")).get("invite") ?? "";
  return isStoryInvite(token) ? token : "";
}

export function isStoryInvite(token: string) {
  // 32 random bytes encoded as unpadded base64url.
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}
