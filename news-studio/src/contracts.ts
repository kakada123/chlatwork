import { z } from "zod";
export const categories = [
  "Cambodia",
  "International",
  "Technology & AI",
  "Entertainment",
  "Sports",
  "Viral",
] as const;
const category = z.enum(categories),
  id = z.int().positive(),
  chat = z.string().regex(/^(@[A-Za-z0-9_]{5,32}|-100\d{6,16})$/);
export const source = z.strictObject({
  url: z.url({ protocol: /^https$/ }).max(1024),
  publisher: z.string().trim().min(1).max(70),
  category,
  rights: z.boolean(),
  terms: z.literal(true),
  enabled: z.boolean(),
});
const sender = z.enum(["creator", "custom"]).optional();
export const channel = z.strictObject({
  sender,
  chat,
  auto: z.boolean(),
  categories: z.array(category).min(1).max(6),
  limit: id.max(500),
  interval: id.max(1440),
  format: z.enum(["Compact", "Photo", "Album", "Text"]),
  brand: z.string().trim().max(50),
  enabled: z.boolean(),
});
export const settings = z.strictObject({
  running: z.boolean(),
  startup: z.boolean(),
  dark: z.boolean(),
  quota: id.max(1000),
});
export const draft = z.strictObject({
  headline: z.string().min(4).max(180),
  paragraphs: z.array(z.string().min(8).max(500)).min(2).max(4),
  tags: z
    .array(z.string().regex(/^#[\p{L}\p{M}\p{N}_]+$/u))
    .min(1)
    .max(6),
  category,
  risks: z.array(z.string().min(1).max(150)).max(10),
  duplicate: z.int().nonnegative(),
});
export type Source = z.infer<typeof source>;
export type Channel = z.infer<typeof channel>;
export type Settings = z.infer<typeof settings>;
export type Draft = z.infer<typeof draft>;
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
};
export type Story = Article & {
  id: number;
  draft: Draft | null;
  error: string;
  duplicate: number | null;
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
  busy: boolean;
};
export const command = z.discriminatedUnion("type", [
  z.strictObject({ type: z.enum(["state", "collect", "login", "logout"]) }),
  z.strictObject({ type: z.literal("import"), key: z.literal("bot") }),
  z.strictObject({ type: z.literal("source"), data: source }),
  z.strictObject({ type: z.literal("channel"), data: channel }),
  z.strictObject({ type: z.literal("settings"), data: settings }),
  z.strictObject({ type: z.literal("test"), chat, sender }),
  z.strictObject({
    type: z.literal("review"),
    id,
    action: z.enum(["send", "schedule", "retry", "dismiss", "confirm"]),
    at: z.int().optional(),
  }),
  z.strictObject({ type: z.literal("process"), id }),
  z.strictObject({
    type: z.literal("caption"),
    id,
    text: z.string().trim().min(1).max(1024),
  }),
  z.strictObject({ type: z.literal("attach"), id }),
  z.strictObject({ type: z.literal("preview"), id }),
  z.strictObject({ type: z.literal("edit"), id, data: draft }),
  z.strictObject({ type: z.literal("image"), id }),
]);
export type Command = z.infer<typeof command>;
export type Reply = {
  state?: State;
  message?: string;
  media?: string[];
  text?: string;
  error?: string;
};
export type Invoke = (arg: Command) => Promise<Reply>;
declare global {
  interface Window {
    studio: Invoke;
  }
}
