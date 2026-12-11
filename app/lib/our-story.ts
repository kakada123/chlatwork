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
  { id: "letter", title: "លិខិតអញ្ជើញ" },
  { id: "beginning", title: "ថ្ងៃដែលរឿងយើងចាប់ផ្តើម" },
  { id: "memories", title: "អនុស្សាវរីយ៍របស់យើង" },
  { id: "time", title: "200 ថ្ងៃរបស់យើង" },
  { id: "reasons", title: "ហេតុអ្វីបងនៅតែជ្រើសរើសអូន" },
  { id: "growing", title: "អ្វីដែលយើងបានរៀនជាមួយគ្នា" },
  { id: "future", title: "អនាគតរបស់យើង" },
  { id: "from-my-heart", title: "សំបុត្រចេញពីបេះដូង" },
  { id: "finale", title: "លើសពី 200 ថ្ងៃ" },
] as const;

export const STORY_DATE_LABEL = "ថ្ងៃទី ២៧ ខែឧសភា ឆ្នាំ ២០២៦";

export type StoryContent = {
  invitation: { subtitle: string; recipient: string; message: string[] };
  beginning: string[];
  memoryIntro: string[];
  time: string[];
  growth: string[];
  ending: { message: string[]; hidden: string };
  memories: {
    id: string;
    src?: string;
    title: string;
    caption: string;
    position?: string;
  }[];
  reasons: string[];
  future: { title: string; promise: string }[];
  letter: { text: string; at?: number }[];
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
