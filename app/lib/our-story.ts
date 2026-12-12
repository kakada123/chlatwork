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
  { id: "beginning", title: "200 ថ្ងៃរបស់យើង" },
  { id: "memories", title: "អនុស្សាវរីយ៍របស់យើង" },
  { id: "from-my-heart", title: "ពីបេះដូងបង" },
] as const;

/** The last page keeps its five moments on one screen, one tab at a time. */
export const STORY_PARTS = [
  { id: "reasons", title: "ហេតុអ្វីបងនៅតែជ្រើសរើសអូន", label: "ហេតុផល" },
  { id: "growing", title: "អ្វីដែលយើងបានរៀនជាមួយគ្នា", label: "យើងបានរៀន" },
  { id: "future", title: "អនាគតរបស់យើង", label: "ការសន្យា" },
  { id: "letter", title: "សំបុត្រចេញពីបេះដូង", label: "សំបុត្រ" },
  { id: "finale", title: "លើសពី 200 ថ្ងៃ", label: "លើសពី 200 ថ្ងៃ" },
] as const;

/** Pages that hide one collectable secret heart. */
export const STORY_SECRET_CHAPTERS = [1, 2, 3];

export const STORY_DATE_LABEL = "ថ្ងៃទី ២៧ ខែឧសភា ឆ្នាំ ២០២៦";

export type StoryAlbum = {
  id: string;
  title: string;
  /** When set, the album shows as one collage with this line instead of captioned cards. */
  message?: string;
};

export type StoryMemory = {
  id: string;
  /** The album tab this card belongs to. */
  album: string;
  /** A photo, or the poster frame when `video` is set. */
  src?: string;
  video?: string;
  /** Captioned cards only; collage albums speak through their album message. */
  title?: string;
  caption?: string;
  position?: string;
  /** Offered again as a star in the finale. */
  finale?: boolean;
};

export type StoryContent = {
  invitation: {
    subtitle: string;
    recipient: string;
    message: string[];
    /** The photo in the arched portrait on the first page. */
    cover?: { src: string; alt: string; position?: string };
  };
  beginning: string[];
  memoryIntro: string[];
  time: string[];
  growth: string[];
  ending: { message: string[]; hidden: string };
  albums: StoryAlbum[];
  memories: StoryMemory[];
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
