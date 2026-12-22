import type { Job, SourceKind, State, Story } from "./contracts.ts";

/** Stored statuses predate the studio. Only their labels changed. */
export const statusLabels: Record<string, string> = {
  Preparing: "Processing",
  Generating: "Processing",
  Review: "Pending approval",
  Approved: "Approved",
  Auto: "Ready to publish",
  Queued: "Ready to publish",
  Scheduled: "Scheduled",
  Sending: "Publishing",
  Published: "Published",
  Retry: "Retrying",
  Failed: "Failed",
  Uncertain: "Check delivery",
  Dismissed: "Rejected",
  Blocked: "Blocked",
};
export function storyStatus(a: Story, jobs: Job[]) {
  if (a.duplicate) return "Duplicate";
  if (a.processing) return "Processing";
  if (a.error) return "Failed";
  const own = jobs.filter((j) => j.story === a.id);
  if (own.length)
    return [...new Set(own.map((j) => statusLabels[j.status]))].join(" · ");
  if (a.permission === "Discovery only") return "Discovery only";
  return a.draft ? "Draft" : "Discovered";
}
export type SourceOption = {
  label: string;
  /** Text field that completes the official endpoint. */
  field?: { label: string; value: string; pattern: RegExp };
  url: (value: string) => string;
  publisher: string;
  usage: "summary" | "signal";
  credential?: "reddit" | "youtube" | "facebook" | "tiktok";
  note: string;
};
const country = {
  label: "Country code",
  value: "KH",
  pattern: /^[A-Za-z]{2}$/,
};
export const sourceOptions: Record<SourceKind, SourceOption> = {
  rss: {
    label: "RSS or Atom feed",
    url: (v) => v,
    publisher: "",
    usage: "summary",
    note: "Enter a feed address, or a normal website address and choose Find feeds.",
  },
  website: {
    label: "Public website page",
    url: (v) => v,
    publisher: "",
    usage: "summary",
    note: "Reads headline links from one public page and respects robots rules. Prefer a feed when the site has one.",
  },
  trends: {
    label: "Google Trends",
    field: country,
    url: (v) => "https://trends.google.com/trending/rss?geo=" + v.toUpperCase(),
    publisher: "Google Trends",
    usage: "signal",
    note: "No key needed. Search trends raise the score of matching stories.",
  },
  wikipedia: {
    label: "Wikipedia most read",
    field: {
      label: "Language code",
      value: "en",
      pattern: /^[a-z]{2,3}$/,
    },
    url: (v) => `https://${v}.wikipedia.org/api/rest_v1/feed/featured`,
    publisher: "Wikipedia",
    usage: "summary",
    note: "No key needed. Text is CC BY-SA and needs attribution. Images have their own licenses.",
  },
  hackernews: {
    label: "Hacker News",
    url: () => "https://hacker-news.firebaseio.com/v0/topstories.json",
    publisher: "Hacker News",
    usage: "signal",
    note: "No key needed. Items link to other publishers, so check each one before allowing summaries.",
  },
  reddit: {
    label: "Reddit",
    field: {
      label: "Subreddit",
      value: "",
      pattern: /^\w{2,21}$/,
    },
    url: (v) => `https://oauth.reddit.com/r/${v}/hot`,
    publisher: "Reddit",
    usage: "signal",
    credential: "reddit",
    note: "Needs your own Reddit API app. Commercial or AI use can require Reddit's written approval.",
  },
  youtube: {
    label: "YouTube popular videos",
    field: country,
    url: (v) =>
      "https://www.googleapis.com/youtube/v3/videos?chart=mostPopular&regionCode=" +
      v.toUpperCase(),
    publisher: "YouTube",
    usage: "signal",
    credential: "youtube",
    note: "Needs a YouTube Data API key. Uses that project's free daily quota.",
  },
  facebook: {
    label: "Facebook Page",
    field: {
      label: "Page ID or username",
      value: "",
      pattern: /^[\w.]{3,60}$/,
    },
    url: (v) => `https://graph.facebook.com/${v}/posts`,
    publisher: "",
    usage: "summary",
    credential: "facebook",
    note: "Only Pages you manage, with a Page token that has pages_read_engagement.",
  },
  tiktok: {
    label: "TikTok account",
    url: () => "https://open.tiktokapis.com/v2/video/list/",
    publisher: "",
    usage: "summary",
    credential: "tiktok",
    note: "Only your own videos, with a token that has the video.list permission. TikTok tokens expire daily, so import a new one when this source fails.",
  },
};
export function integrationStatus(option: SourceOption, state: State) {
  if (!option.credential) return "Ready, no key needed";
  return state.credentials[option.credential]
    ? "Credential saved"
    : "Credential required";
}
