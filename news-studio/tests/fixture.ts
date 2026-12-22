import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { Desk, type Ports } from "../src/engine.ts";
import type {
  Article,
  Automation,
  Channel,
  Draft,
  Source,
} from "../src/contracts.ts";

export const sql = ["001", "002", "003"].map((n) =>
  readFileSync(`migrations/${n}.sql`, "utf8"),
);
export const source: Source = {
  url: "https://news.example/feed",
  publisher: "Fixture",
  terms: true,
  rights: false,
  enabled: true,
  category: "Cambodia",
};
export const channel: Channel = {
  chat: "@fixture",
  enabled: true,
  categories: ["Cambodia", "Facts"],
  auto: false,
  inherit: true,
  format: "Photo",
  brand: "Brand",
  limit: 0,
  interval: 15,
};
export const draft: Draft = {
  headline: "ព័ត៌មានសាកល្បង",
  paragraphs: ["នេះជាអត្ថបទសម្រាប់សាកល្បង។", "សូមពិនិត្យព័ត៌មានមុនផ្សាយ។"],
  tags: ["#ព័ត៌មាន"],
  risks: [],
  category: "Cambodia",
  duplicate: 0,
};
const topics = [
  "Temple garden opens beside the river",
  "Students build a solar powered boat",
  "Night market celebrates local weaving",
  "New library welcomes young readers",
  "Fishing village restores its mangroves",
  "Cyclists cross the country together",
  "Bakery teaches traditional rice cakes",
  "Museum shares ancient bronze drums",
];
export function article(i: number, patch: Partial<Article> = {}): Article {
  const title = topics[i] || "Topic " + "abcdefghij"[i % 10].repeat(12) + i;
  return {
    feed: source.url,
    url: "https://news.example/item-" + i,
    title,
    content: (title + ". ").repeat(8),
    publisher: "Fixture",
    date: Date.now(),
    images: [],
    category: "Cambodia",
    score: 0,
    ...patch,
  };
}
type Patch = { [K in keyof Automation]?: Partial<Automation[K]> };
export function configure(desk: Desk, patch: Patch) {
  const next: Record<string, unknown> = { ...desk.automation };
  for (const [name, value] of Object.entries(patch))
    next[name] =
      typeof value === "object" && !Array.isArray(value)
        ? { ...(next[name] as object), ...value }
        : value;
  desk.automation = next as Automation;
}
export function workspace(
  items: Article[] = [],
  custom: Partial<Ports> = {},
  db = new DatabaseSync(":memory:"),
) {
  const sent: { chat: string; text: string }[] = [];
  const calls = { feed: 0, ai: 0 };
  const ports: Ports = {
    feed: async () => {
      calls.feed++;
      return structuredClone(items);
    },
    enrich: async (a) => a,
    ai: async () => {
      calls.ai++;
      return structuredClone(draft);
    },
    media: async () => ["data:image/jpeg;base64,AQ=="],
    has: () => true,
    send: async (c, text) => {
      sent.push({ chat: c.chat, text });
      return String(sent.length);
    },
    ...custom,
  };
  const start = () => {
    const desk = new Desk(db, sql[0], ports, sql[1], sql[2]);
    desk.spacing = 0;
    return desk;
  };
  const desk = start();
  desk.saveSource(source);
  desk.saveChannel(channel);
  desk.settings = { ...desk.settings, running: true };
  configure(desk, {
    generation: { minScore: 0, max: 10 },
    publishing: { hourly: 0, daily: 0, gap: 0, minScore: 0 },
  });
  return { db, desk, sent, calls, start };
}
export const statuses = (desk: Desk) =>
  desk
    .state()
    .jobs.map((j) => j.status)
    .sort();
