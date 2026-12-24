import { z } from "zod";
// The first six identifiers are stored in existing databases. Rename labels, never identifiers.
export const categories = [
  "Cambodia",
  "International",
  "Technology & AI",
  "Entertainment",
  "Sports",
  "Viral",
  "Funny",
  "Facts",
  "Strange",
  "Horror",
  "Relationships",
  "Education",
  "Science & History",
  "Lifestyle",
  "Cambodian Trends",
] as const;
export type Category = (typeof categories)[number];
export const categoryLabels: Record<Category, string> = {
  Viral: "Viral & trending stories",
  Funny: "Funny stories",
  Entertainment: "Memes & entertainment",
  Facts: "Interesting facts",
  Strange: "Strange & unusual events",
  Horror: "Horror & mysteries",
  Relationships: "Relationships & life stories",
  Education: "Educational content",
  "Science & History": "Science & history",
  "Technology & AI": "Technology & AI",
  Lifestyle: "Lifestyle",
  "Cambodian Trends": "Cambodian trends",
  Cambodia: "Cambodia news",
  International: "International news",
  Sports: "Sports",
};
export const contentFormats = {
  VIRAL_POST: "Viral Khmer post",
  INTERESTING_FACT: "Interesting facts",
  FUNNY_STORY: "Funny storytelling",
  HORROR_STORY: "Horror storytelling",
  EDUCATIONAL: "Educational post",
  VIDEO_SCRIPT: "Short-form video script",
  NEWS_SUMMARY: "News summary",
  DISCUSSION: "Discussion question",
  CAPTION: "Social media caption",
} as const;
export type ContentFormat = keyof typeof contentFormats;
export const tones = {
  PROFESSIONAL: "Professional",
  NATURAL: "Natural",
  FRIENDLY: "Friendly",
  FUNNY: "Funny",
  CASUAL: "Casual",
  GEN_Z: "Gen Z",
} as const;
export const lengths = {
  SHORT: "Short",
  MEDIUM: "Medium",
  LONG: "Long (text-only channels)",
} as const;
export const languages = {
  KHMER: "Khmer",
  KHMER_ENGLISH: "Khmer with English terms",
  ENGLISH: "English",
} as const;
export const sourceKinds = [
  "rss",
  "website",
  "trends",
  "wikipedia",
  "hackernews",
  "reddit",
  "youtube",
  "facebook",
  "tiktok",
] as const;
export type SourceKind = (typeof sourceKinds)[number];
// API adapters may only call the exact official endpoint behind each source kind.
export const sourcePatterns: Partial<Record<SourceKind, RegExp>> = {
  trends: /^https:\/\/trends\.google\.com\/trending\/rss\?geo=[A-Z]{2}$/,
  wikipedia:
    /^https:\/\/[a-z]{2,3}\.wikipedia\.org\/api\/rest_v1\/feed\/featured$/,
  hackernews:
    /^https:\/\/hacker-news\.firebaseio\.com\/v0\/(top|best|new)stories\.json$/,
  reddit: /^https:\/\/oauth\.reddit\.com\/r\/\w{2,21}\/hot$/,
  youtube:
    /^https:\/\/www\.googleapis\.com\/youtube\/v3\/videos\?chart=mostPopular&regionCode=[A-Z]{2}$/,
  facebook: /^https:\/\/graph\.facebook\.com\/[\w.]{3,60}\/posts$/,
  tiktok: /^https:\/\/open\.tiktokapis\.com\/v2\/video\/list\/$/,
};
export const credentialKinds = [
  "bot",
  "reddit",
  "youtube",
  "facebook",
  "tiktok",
] as const;
export type CredentialKind = (typeof credentialKinds)[number];

const keys = <T extends object>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const category = z.enum(categories),
  id = z.int().positive(),
  chat = z.string().regex(/^(@[A-Za-z0-9_]{5,32}|-100\d{6,16})$/),
  contentFormat = z.enum(keys(contentFormats)),
  minutes = z.int().min(1).max(10080),
  score = z.int().min(0).max(100),
  // Zero means unlimited. Telegram's own limits still apply.
  cap = z.int().min(0).max(500),
  clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
// Equal start and end means the whole day. An end before start crosses midnight.
const hours = z.strictObject({ start: clock, end: clock });
const mode = z.enum(["immediate", "interval"]);
export const source = z
  .strictObject({
    url: z.url({ protocol: /^https$/ }).max(1024),
    publisher: z.string().trim().min(1).max(70),
    category,
    rights: z.boolean(),
    terms: z.literal(true),
    enabled: z.boolean(),
    kind: z.enum(sourceKinds).optional(),
    // A signal informs scoring. Its items are never generated or published.
    usage: z.enum(["summary", "signal"]).optional(),
  })
  .refine((s) => sourcePatterns[s.kind || "rss"]?.test(s.url) ?? true, {
    path: ["url"],
  });
const sender = z.enum(["creator", "custom"]).optional();
const placeholders =
  /\{(?!(?:hook|headline|body|cta|source|url|hashtags|brand)\})[^}]*\}/;
export const channel = z.strictObject({
  sender,
  chat,
  auto: z.boolean(),
  categories: z.array(category).min(1).max(categories.length),
  limit: cap,
  interval: minutes,
  format: z.enum(["Compact", "Photo", "Album", "Text"]),
  brand: z.string().trim().max(50),
  // Hold a post for review instead of publishing it with a headline card.
  realPhoto: z.boolean().optional(),
  hideLink: z.boolean().optional(),
  // Removes the whole credit line, so the link goes with it.
  hideSource: z.boolean().optional(),
  enabled: z.boolean(),
  // Channels saved before v3 omit these fields and keep their own settings.
  inherit: z.boolean().optional(),
  approval: z.boolean().optional(),
  mode: mode.optional(),
  gap: z.int().min(0).max(1440).optional(),
  minScore: score.optional(),
  hours: hours.optional(),
  contentFormat: contentFormat.optional(),
  template: z
    .string()
    .max(600)
    .refine((t) => !t.trim() || (t.includes("{body}") && !placeholders.test(t)))
    .optional(),
});
export const settings = z.strictObject({
  running: z.boolean(),
  startup: z.boolean(),
  // Unused since 2.0.1, when the theme began following the system. Kept so
  // settings saved by earlier versions stay valid.
  dark: z.boolean(),
  quota: id.max(1000),
});
export const factors = [
  "engagement",
  "velocity",
  "freshness",
  "cambodia",
  "share",
  "comment",
  "emotion",
  "value",
  "originality",
] as const;
export type Factor = (typeof factors)[number];
export const automation = z.strictObject({
  timezone: z.string().refine((zone) => {
    try {
      return !!new Intl.DateTimeFormat("en", { timeZone: zone });
    } catch {
      return false;
    }
  }),
  categories: z.array(category).min(1).max(categories.length),
  weights: z.record(z.enum(factors), z.int().min(0).max(10)),
  discovery: z.strictObject({
    enabled: z.boolean(),
    interval: minutes,
    max: id.max(500),
  }),
  generation: z.strictObject({
    enabled: z.boolean(),
    timing: mode,
    interval: minutes,
    minScore: score,
    max: id.max(50),
    concurrency: id.max(3),
    // Creator credits per rolling 24 hours. Zero relies on the request limit.
    credits: z.int().min(0).max(100000),
    format: contentFormat,
    tone: z.enum(keys(tones)),
    length: z.enum(keys(lengths)),
    language: z.enum(keys(languages)),
  }),
  approval: z.strictObject({ required: z.boolean(), holdViral: z.boolean() }),
  publishing: z.strictObject({
    enabled: z.boolean(),
    mode,
    interval: minutes,
    batch: id.max(10),
    hourly: cap,
    daily: cap,
    minScore: score,
    gap: z.int().min(0).max(1440),
    hours,
    days: z.array(z.int().min(0).max(6)).min(1).max(7),
    order: z.enum(["viral", "newest", "oldest"]),
    categories: z.array(category).min(1).max(categories.length),
  }),
  schedule: z.strictObject({
    enabled: z.boolean(),
    missed: z.enum(["hold", "publish"]),
    grace: id.max(1440),
  }),
});
const estimate = z.int().min(0).max(100);
export const draft = z.strictObject({
  headline: z.string().min(4).max(180),
  paragraphs: z.array(z.string().min(8).max(700)).min(1).max(8),
  tags: z
    .array(z.string().regex(/^#[\p{L}\p{M}\p{N}_]+$/u))
    .min(1)
    .max(6),
  category,
  risks: z.array(z.string().min(1).max(150)).max(10),
  duplicate: z.int().nonnegative(),
  // Absent on drafts created before v3, which are Khmer news summaries.
  format: contentFormat.optional(),
  language: z.enum(keys(languages)).optional(),
  hook: z.string().max(200).optional(),
  cta: z.string().max(200).optional(),
  concept: z.string().max(400).optional(),
  fictional: z.boolean().optional(),
  estimates: z
    .strictObject({
      share: estimate,
      comment: estimate,
      emotion: estimate,
      value: estimate,
    })
    .optional(),
});
export type Source = z.infer<typeof source>;
export type Channel = z.infer<typeof channel>;
export type Settings = z.infer<typeof settings>;
export type Draft = z.infer<typeof draft>;
export type Automation = z.infer<typeof automation>;
/** Counts reported by the platform. Missing values stay missing. */
export type Metrics = {
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  /** Approximate searches reported by Google Trends. */
  traffic?: number;
  at: number;
};
export type Viral = {
  score: number;
  parts: Partial<
    Record<Factor, { value: number; basis: "measured" | "rule" | "ai" }>
  >;
};
export type Verification =
  "Attributed" | "Corroborated" | "Unverified" | "Fiction";
export type AiOptions = Pick<
  Automation["generation"],
  "format" | "tone" | "length" | "language"
> & { charged?: (credits: number) => void };
export type Article = {
  feed: string;
  url: string;
  title: string;
  content: string;
  publisher: string;
  date: number;
  images: string[];
  category: Source["category"];
  score: number;
  kind?: SourceKind;
  usage?: Source["usage"];
  metrics?: Metrics;
  /** Interactions per hour between two platform readings. */
  rate?: number;
  viral?: Viral;
  /** Other publishers that reported the same topic. */
  others?: string[];
  revision?: number;
};
export type Story = Article & {
  id: number;
  draft: Draft | null;
  error: string;
  duplicate: number | null;
  found: number;
  fingerprint: string;
  verification: Verification;
  permission: "Images and summary" | "Summary only" | "Discovery only";
  processing: boolean;
};
export type Job = {
  id: number;
  story: number;
  chat: string;
  status: string;
  due: number;
  error: string;
  sent: number | null;
  receipt: string | null;
  origin: "auto" | "schedule" | "manual";
  approved: number | null;
  attempts: number;
  version: number;
  /** Present when a channel uses its own content format. */
  draft: Draft | null;
  /** The channel requires a real picture and this post has none yet. */
  noPhoto?: boolean;
};
export type WorkerName = "discovery" | "generation" | "publishing" | "schedule";
export type WorkerState = {
  status: "Paused" | "Off" | "Running" | "Waiting" | "Error";
  last: number;
  next: number;
  error: string;
};
export type Analytics = {
  discovered: number;
  generated: number;
  candidates: number;
  pending: number;
  ready: number;
  scheduled: number;
  published: number;
  failed: number;
  blocked: number;
  /** Null until at least one delivery finished. */
  successRate: number | null;
  requests30d: number;
  credits30d: number;
  sources: {
    url: string;
    found: number;
    drafted: number;
    published: number;
  }[];
  channels: {
    chat: string;
    published: number;
    failed: number;
    last: number | null;
    next: number;
  }[];
};
export type State = {
  sources: (Source & { error: string; due: number })[];
  channels: Channel[];
  stories: Story[];
  jobs: Job[];
  settings: Settings;
  bot: boolean;
  ai: boolean;
  used: number;
  credits: number;
  busy: boolean;
  automation: Automation;
  workers: Record<WorkerName, WorkerState>;
  analytics: Analytics;
  credentials: Record<CredentialKind, boolean>;
};
export const command = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.enum(["state", "collect", "generate", "login", "logout"]),
  }),
  z.strictObject({ type: z.literal("import"), key: z.enum(credentialKinds) }),
  z.strictObject({ type: z.literal("source"), data: source }),
  z.strictObject({ type: z.literal("channel"), data: channel }),
  z.strictObject({ type: z.literal("settings"), data: settings }),
  z.strictObject({
    type: z.literal("automation"),
    data: automation,
    quota: id.max(1000),
  }),
  z.strictObject({ type: z.literal("test"), chat, sender }),
  z.strictObject({
    type: z.literal("review"),
    id,
    action: z.enum([
      "approve",
      "send",
      "schedule",
      "cancel",
      "retry",
      "dismiss",
      "confirm",
    ]),
    at: z.int().optional(),
  }),
  z.strictObject({
    type: z.literal("bulk"),
    ids: z.array(id).min(1).max(1000),
    at: z.int().positive(),
    every: z.int().min(0).max(10080),
  }),
  z.strictObject({ type: z.literal("process"), id }),
  z.strictObject({
    type: z.literal("regenerate"),
    id,
    job: id.optional(),
  }),
  z.strictObject({ type: z.literal("delete"), id }),
  z.strictObject({ type: z.literal("find"), url: z.string().max(1024) }),
  z.strictObject({
    type: z.literal("caption"),
    id,
    text: z.string().trim().min(1).max(1024),
  }),
  z.strictObject({ type: z.literal("attach"), id }),
  z.strictObject({ type: z.literal("preview"), id }),
  z.strictObject({
    type: z.literal("edit"),
    id,
    job: id.optional(),
    data: draft,
  }),
  z.strictObject({ type: z.literal("image"), id }),
]);
export type Command = z.infer<typeof command>;
export type Reply = {
  state?: State;
  message?: string;
  media?: string[];
  text?: string;
  feeds?: { url: string; title: string }[];
  error?: string;
};
export type Invoke = (arg: Command) => Promise<Reply>;
declare global {
  interface Window {
    studio: Invoke;
  }
}

/** Trends and link lists own no photos, so they use the headline card instead. */
export function requiresPhoto(c: Channel, s: Pick<Article, "kind">) {
  return (
    !!c.realPhoto &&
    c.format !== "Text" &&
    !["trends", "hackernews"].includes(s.kind || "rss")
  );
}
