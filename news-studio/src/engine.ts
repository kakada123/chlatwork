import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  automation,
  categories,
  credentialKinds,
  draft,
  requiresPhoto,
  type AiOptions,
  type Analytics,
  type Article,
  type Automation,
  type Category,
  type CredentialKind,
  type Source,
  type Channel,
  type Story,
  type Job,
  type State,
  type Settings,
  type Draft,
  type Verification,
  type WorkerName,
  type WorkerState,
} from "./contracts.ts";
import { publicUrl } from "./discover.ts";
import {
  defaultAutomation,
  resolvePolicy,
  upgradedAutomation,
  type Policy,
} from "./policy.ts";
import { isOpen, nextOpen } from "./time.ts";
import { evaluate, interactions } from "./viral.ts";
export class Notice extends Error {}
export class Rejected extends Error {
  seconds: number;
  constructor(seconds = 0) {
    super();
    this.seconds = seconds;
  }
}
export interface Ports {
  feed: (s: Source) => Promise<Article[]>;
  enrich: (a: Article) => Promise<Article>;
  ai: (a: Article, related: Story[], options: AiOptions) => Promise<unknown>;
  media: (s: Story, c: Channel, rights: boolean) => Promise<string[]>;
  send: (c: Channel, text: string, media: string[]) => Promise<string>;
  has: (key: CredentialKind | "ai") => boolean;
  /** Receives identifiers and outcomes only, never content or credentials. */
  log?: (event: string, data: Record<string, string | number>) => void;
}
const minute = 60000,
  day = 1440 * minute;
const backoff = (n: number) => minute * Math.min(360, 2 ** n);
const plain = (s: string) =>
  s
    .normalize()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
export const fingerprint = (title: string) =>
  createHash("sha256").update(plain(title)).digest("hex").slice(0, 24);
export function similar(a: string, b: string) {
  const grams = (s: string) => {
    const t = plain(s);
    return new Set(
      Array.from({ length: t.length - 2 }, (_, i) => t.slice(i, i + 3)),
    );
  };
  const x = grams(a),
    y = grams(b);
  return (
    a === b ||
    (x.size > 5 &&
      (2 * [...x].filter((k) => y.has(k)).length) / (x.size + y.size) > 0.84)
  );
}
export function caption(s: Story, c: Channel) {
  const d = s.draft!;
  // Fiction must never read like reporting, whatever the channel template says.
  const label = d.fictional ? "📖 រឿងប្រឌិត" : "";
  const credit = c.hideSource
    ? ""
    : (d.fictional ? "បំផុសគំនិតពី៖ " : "ប្រភព៖ ") + s.publisher;
  const legacy = !d.format || d.format === "NEWS_SUMMARY";
  // Telegram ends a hashtag at Khmer vowel signs, so only its start would link.
  const tags = d.tags.filter((t) => !/\p{Script=Khmer}/u.test(t)).join(" ");
  const limit = c.format === "Text" ? 4096 : 1024;
  let text: string;
  if (c.template?.trim()) {
    const values: Record<string, string> = {
      hook: d.hook || "",
      headline: d.headline,
      body: d.paragraphs.join("\n\n"),
      cta: d.cta || "",
      source: s.publisher,
      url: s.url,
      hashtags: tags,
      brand: c.brand,
    };
    text = [label, c.template.replace(/\{(\w+)\}/g, (_m, key) => values[key])]
      .filter(Boolean)
      .join("\n\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  } else if (c.format === "Compact")
    text = [
      label,
      d.paragraphs.join(legacy ? " " : "\n\n"),
      // Community and encyclopedia content requires visible attribution.
      s.kind && !["rss", "website"].includes(s.kind) ? credit : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  else {
    const extras = {
      headline: d.hook ? d.headline : "",
      cta: d.cta,
      tags,
    };
    const build = () =>
      [
        label,
        (legacy ? "📰 " : "") + (d.hook || d.headline),
        extras.headline,
        ...d.paragraphs,
        extras.cta,
        // Without its link, Wikipedia text still has to name the license.
        credit &&
          (c.hideLink
            ? credit + (s.kind === "wikipedia" ? " (CC BY-SA)" : "")
            : credit + "\nអានបន្ថែម៖ " + s.url),
        extras.tags,
      ]
        .filter(Boolean)
        .join("\n\n");
    text = build();
    // Drop only decoration. A cut paragraph could remove a fact or a caveat.
    for (const key of ["cta", "tags", "headline"] as const) {
      if (text.length <= limit) break;
      extras[key] = "";
      text = build();
    }
  }
  if (text.length > limit)
    throw new Notice(
      "Post exceeds Telegram limit. Shorten the draft or choose Text.",
    );
  return text;
}
// Older material is still accurate in these categories, so age is not a warning.
const evergreen: Category[] = [
  "Funny",
  "Facts",
  "Strange",
  "Horror",
  "Relationships",
  "Education",
  "Science & History",
  "Lifestyle",
];
/** Whether the item is dated, detailed and hosted by whoever supplied it. */
function attributed(s: Article) {
  const host = new URL(s.url).hostname;
  const official =
    s.kind === "facebook"
      ? /(^|\.)facebook\.com$/.test(host)
      : s.kind === "tiktok"
        ? /(^|\.)tiktok\.com$/.test(host)
        : new URL(s.feed).hostname === host;
  const timely = evergreen.includes(s.category)
    ? s.date <= Date.now() + 300000
    : s.date && s.date <= Date.now() + 300000 && s.date >= Date.now() - day;
  return (
    official &&
    !!timely &&
    s.content.length >= 150 &&
    !["reddit", "hackernews", "youtube", "trends"].includes(s.kind || "rss")
  );
}
export function verification(s: Article, d?: Draft | null): Verification {
  if (d?.fictional) return "Fiction";
  if (s.others?.length) return "Corroborated";
  return attributed(s) ? "Attributed" : "Unverified";
}
/** Khmer drafts write 2026 as ២០២៦, so compare numbers in one script. */
const westernDigits = (s: string) =>
  s.replace(/[\u17e0-\u17e9]/g, (c) => String(c.charCodeAt(0) - 0x17e0));
export function risks(s: Article, d: Draft, holdViral = true) {
  const flags = new Set(d.risks);
  if (!d.fictional && !attributed(s))
    flags.add("Check attribution, date or limited evidence");
  const output = [d.hook, d.headline, ...d.paragraphs, d.cta].join(" ");
  if (
    /death|kill|war\b|election|alleg|unverified|rumou?r|conflict|attack|fraud|crime|sex|health|politic|ស្លាប់|សង្គ្រាម|នយោបាយ|ចោទ|ជម្លោះ|បោះឆ្នោត|របួស/i.test(
      [s.title, s.content, output].join(" "),
    )
  )
    flags.add("Sensitive or disputed topic");
  if (
    !d.fictional &&
    (westernDigits(output).match(/\p{N}+/gu) || []).some(
      (n) => !westernDigits(s.title + s.content).includes(n),
    )
  )
    flags.add("Verify numbers");
  if (
    [s.category, d.category].some((c) =>
      ["Viral", "Cambodian Trends"].includes(c),
    ) &&
    (holdViral || !s.others?.length)
  )
    flags.add("Verify viral story");
  return [...flags];
}
const pendingDelivery = ["Auto", "Approved", "Queued", "Scheduled", "Retry"];
const PENDING_STORY = `FROM stories JOIN sources ON sources.url=stories.feed
 WHERE draft IS NULL AND duplicate IS NULL AND deleted=0 AND stories.due<=?
 AND json_extract(sources.data,'$.enabled')=1
 AND COALESCE(json_extract(sources.data,'$.usage'),'summary')<>'signal'
 AND COALESCE(stories.score,0)>=?
 AND json_extract(stories.data,'$.category') IN (SELECT value FROM json_each(?))`;
export class Desk {
  db: DatabaseSync;
  ports: Ports;
  /** Minimum time between AI requests, required by the Creator service. */
  spacing = 10000;
  private locks = new Set<WorkerName>();
  private processing = new Set<number>();
  private deliveries = new Map<string, Promise<unknown>>();
  private shutdown = new AbortController();
  constructor(
    db: DatabaseSync,
    migration: string,
    ports: Ports,
    editsMigration: string,
    viralMigration: string,
  ) {
    this.db = db;
    this.ports = ports;
    db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
    if (!this.one("pragma user_version").user_version) db.exec(migration);
    if (this.one("pragma user_version").user_version === 1)
      db.exec(editsMigration);
    if (this.one("pragma user_version").user_version === 2)
      db.exec(viralMigration);
    if (!this.config("automation"))
      this.automation = this.config("upgraded")
        ? upgradedAutomation(this.channels)
        : defaultAutomation();
    for (const row of this.rows(
      "SELECT id,data FROM stories WHERE fingerprint=''",
    ))
      this.run(
        "UPDATE stories SET fingerprint=? WHERE id=?",
        fingerprint(JSON.parse(row.data).title || ""),
        row.id,
      );
    // An interrupted send might already have reached Telegram.
    this.run(
      "UPDATE jobs SET status='Uncertain',error='Check channel before retry' WHERE status='Sending'",
    );
    // An interrupted AI request might already have been charged.
    this.run(
      "UPDATE jobs SET status='Failed',error='AI interrupted • check usage before retry' WHERE status='Generating'",
    );
  }
  get busy() {
    return this.locks.size > 0;
  }
  private log(event: string, data: Record<string, string | number> = {}) {
    this.ports.log?.(event, data);
  }
  private config(name: string): string | undefined {
    return this.one("SELECT value FROM config WHERE name=?", name)?.value;
  }
  private setConfig(name: string, value: unknown) {
    this.run(
      "INSERT OR REPLACE INTO config VALUES(?,?)",
      name,
      typeof value === "string" ? value : JSON.stringify(value),
    );
  }
  run(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).run(...args);
  }
  one(sql: string, ...args: SQLInputValue[]): any {
    return this.db.prepare(sql).get(...args);
  }
  rows(sql: string, ...args: SQLInputValue[]): any[] {
    return this.db.prepare(sql).all(...args);
  }
  get settings(): Settings {
    return (
      JSON.parse(
        this.one("SELECT value FROM config WHERE name='settings'")?.value ||
          "null",
      ) ?? { running: false, dark: false, startup: false, quota: 25 }
    );
  }
  set settings(v: Settings) {
    this.setConfig("settings", v);
  }
  get automation(): Automation {
    const stored = JSON.parse(this.config("automation") || "null");
    // Unreadable settings fall back to defaults, which never publish by themselves.
    return automation.safeParse(stored).data ?? defaultAutomation();
  }
  set automation(v: Automation) {
    this.setConfig("automation", v);
  }
  get used() {
    return this.one("SELECT count(*) n FROM usage WHERE at>?", Date.now() - day)
      .n;
  }
  get creditsUsed(): number {
    return this.one(
      "SELECT COALESCE(sum(credits),0) n FROM usage WHERE at>?",
      Date.now() - day,
    ).n;
  }
  get channels(): Channel[] {
    return this.rows("SELECT data FROM channels").map((r) =>
      JSON.parse(r.data),
    );
  }
  get sources() {
    return this.rows("SELECT * FROM sources").map((r) => ({
      ...JSON.parse(r.data),
      due: r.due,
      error: r.error,
    }));
  }
  story(id: number): Story {
    const r = this.one("SELECT * FROM stories WHERE id=?", id);
    if (!r) throw new Notice("Unknown article");
    const data: Article = JSON.parse(r.data);
    const written: Draft | null = JSON.parse(r.draft);
    const source = this.sources.find((s) => s.url === data.feed);
    return {
      ...data,
      id: r.id,
      draft: written,
      error: r.error,
      duplicate: r.duplicate,
      found: r.found,
      fingerprint: r.fingerprint,
      verification: verification(data, written),
      permission:
        source?.usage === "signal"
          ? "Discovery only"
          : source?.rights
            ? "Images and summary"
            : "Summary only",
      processing: this.processing.has(r.id),
    };
  }
  private job(id: number): Job | undefined {
    const r = this.one("SELECT * FROM jobs WHERE id=?", id);
    return r && { ...r, draft: JSON.parse(r.draft) };
  }
  /** The article with whichever draft this channel publishes. */
  private post(j: Job): Story {
    const s = this.story(j.story);
    return { ...s, draft: j.draft || s.draft };
  }
  state(): State {
    const jobs = this.rows(
      `SELECT jobs.* FROM jobs JOIN stories ON stories.id=jobs.story WHERE deleted=0
 AND (status NOT IN ('Published','Dismissed') OR jobs.id IN (SELECT id FROM jobs ORDER BY id DESC LIMIT 300)) ORDER BY jobs.id DESC`,
    ).map((r) => ({ ...r, draft: JSON.parse(r.draft) })) as Job[];
    const ids = new Set<number>([
      ...this.rows(
        "SELECT id FROM stories WHERE deleted=0 ORDER BY id DESC LIMIT 300",
      ).map((x) => x.id),
      ...jobs.map((j) => j.story),
    ]);
    const photos = new Set(
      this.rows("SELECT job FROM post_edits WHERE photo IS NOT NULL").map(
        (r) => r.job,
      ),
    );
    const list = [...ids].map((id) => this.story(id));
    const byId = new Map(list.map((s) => [s.id, s]));
    const byChat = new Map(this.channels.map((c) => [c.chat, c]));
    for (const j of jobs)
      j.noPhoto =
        !photos.has(j.id) &&
        this.lacksPhoto(byId.get(j.story)!, byChat.get(j.chat));
    const analytics = this.analytics();
    return {
      busy: this.busy,
      settings: this.settings,
      automation: this.automation,
      used: this.used,
      credits: this.creditsUsed,
      channels: this.channels,
      sources: this.sources,
      stories: list,
      jobs,
      bot: this.ports.has("bot"),
      ai: this.ports.has("ai"),
      workers: this.workers(analytics),
      analytics,
      credentials: Object.fromEntries(
        credentialKinds.map((k) => [k, this.ports.has(k)]),
      ) as State["credentials"],
    };
  }
  private analytics(): Analytics {
    const count = (sql: string, ...args: SQLInputValue[]) =>
      this.one("SELECT count(*) n FROM " + sql, ...args).n as number;
    const status = Object.fromEntries(
      this.rows("SELECT status,count(*) n FROM jobs GROUP BY status").map(
        (r) => [r.status, r.n],
      ),
    );
    const n = (...names: string[]) =>
      names.reduce((sum, name) => sum + (status[name] || 0), 0);
    const a = this.automation;
    const errors = count("stories WHERE error<>'' AND deleted=0");
    const finished = n("Published", "Failed", "Uncertain");
    const spent = this.one(
      "SELECT count(*) requests,COALESCE(sum(credits),0) credits FROM usage",
    );
    return {
      discovered: count("stories WHERE deleted=0"),
      generated: count("stories WHERE draft IS NOT NULL AND deleted=0"),
      candidates: count(
        PENDING_STORY.slice(5),
        Number.MAX_SAFE_INTEGER - 1,
        a.generation.minScore,
        JSON.stringify(a.categories),
      ),
      pending: n("Review"),
      ready: n("Auto", "Approved", "Queued", "Retry"),
      scheduled: n("Scheduled"),
      published: n("Published"),
      failed: n("Failed", "Uncertain") + errors,
      blocked: n("Blocked"),
      successRate: finished
        ? Math.round((100 * n("Published")) / finished)
        : null,
      requests30d: spent.requests,
      credits30d: spent.credits,
      sources: this.rows(
        `SELECT feed url,count(*) found,sum(draft IS NOT NULL) drafted,
 (SELECT count(*) FROM jobs JOIN stories p ON p.id=jobs.story WHERE p.feed=stories.feed AND jobs.status='Published') published
 FROM stories GROUP BY feed ORDER BY published DESC,found DESC`,
      ) as Analytics["sources"],
      channels: this.channels.map((c) => ({
        chat: c.chat,
        ...(this.one(
          "SELECT COALESCE(sum(status='Published'),0) published,COALESCE(sum(status IN ('Failed','Uncertain')),0) failed,max(sent) last FROM jobs WHERE chat=?",
          c.chat,
        ) as { published: number; failed: number; last: number | null }),
        next: this.nextPublish(c),
      })),
    };
  }
  private workerState(name: WorkerName): { last: number; error: string } {
    return JSON.parse(this.config("worker:" + name) || '{"last":0,"error":""}');
  }
  private workers(stats: Analytics): State["workers"] {
    const a = this.automation;
    const now = Date.now();
    const after = (name: WorkerName, interval: number) =>
      Math.max(now, this.workerState(name).last + interval * minute);
    const upcoming = stats.channels.map((c) => c.next).filter(Boolean);
    const next: Record<WorkerName, number> = {
      discovery: after("discovery", a.discovery.interval),
      // Zero with an enabled worker means it follows new work instead of a clock.
      generation:
        a.generation.timing === "interval"
          ? after("generation", a.generation.interval)
          : 0,
      publishing: upcoming.length ? Math.min(...upcoming) : 0,
      schedule:
        this.one("SELECT min(due) t FROM jobs WHERE status='Scheduled'").t || 0,
    };
    const one = (name: WorkerName): WorkerState => {
      const { last, error } = this.workerState(name);
      const active = a[name].enabled && this.settings.running;
      return {
        last,
        error,
        next: active ? next[name] : 0,
        status: this.locks.has(name)
          ? "Running"
          : !a[name].enabled
            ? "Off"
            : !this.settings.running
              ? "Paused"
              : error
                ? "Error"
                : "Waiting",
      };
    };
    return {
      discovery: one("discovery"),
      generation: one("generation"),
      publishing: one("publishing"),
      schedule: one("schedule"),
    };
  }
  saveSource(s: Source) {
    publicUrl(s.url);
    this.run(
      "INSERT INTO sources(url,data) VALUES(?,?) ON CONFLICT(url) DO UPDATE SET data=excluded.data",
      s.url,
      JSON.stringify(s),
    );
  }
  saveChannel(c: Channel) {
    const before = this.channels.find((x) => x.chat === c.chat);
    this.run(
      "INSERT INTO channels VALUES(?,?) ON CONFLICT(chat) DO UPDATE SET data=excluded.data",
      c.chat,
      JSON.stringify(c),
    );
    // Timing changes keep schedules. Anything that alters the approved post does not.
    const look = (x?: Channel) =>
      JSON.stringify([
        x?.format,
        x?.brand,
        x?.template || "",
        x?.sender || "custom",
        !!x?.realPhoto,
        !!x?.hideLink,
        !!x?.hideSource,
      ]);
    if (look(before) !== look(c))
      this.run(
        `UPDATE jobs SET status='Review',version=version+1 WHERE chat=? AND status IN (${pendingDelivery.map(() => "?")})`,
        c.chat,
        ...pendingDelivery,
      );
    for (const row of this.rows(
      "SELECT id FROM stories WHERE draft IS NOT NULL AND duplicate IS NULL AND deleted=0 ORDER BY id DESC LIMIT 100",
    ))
      this.queue(this.story(row.id), false);
  }
  /** Create one job per matching channel. Backfilled jobs always need review. */
  queue(s: Story, fresh: boolean) {
    const a = this.automation;
    for (const c of this.channels) {
      if (
        !c.enabled ||
        !c.categories.includes(s.draft!.category) ||
        !a.categories.includes(s.draft!.category)
      )
        continue;
      const status =
        s.permission === "Discovery only"
          ? "Blocked"
          : !fresh
            ? "Review"
            : this.wantsOwnDraft(c, s.draft!)
              ? "Preparing"
              : this.lacksPhoto(s, c)
                ? "Review"
                : this.decide(s, s.draft!, resolvePolicy(c, a));
      this.run(
        "INSERT OR IGNORE INTO jobs(story,chat,status,due,error) VALUES(?,?,?,?,?)",
        s.id,
        c.chat,
        status,
        Date.now(),
        status === "Blocked" ? "Source permits discovery only" : "",
      );
    }
  }
  /** Known before any download. A photo that fails to load is caught on sending. */
  private lacksPhoto(s: Story, c?: Channel) {
    return (
      !!c &&
      requiresPhoto(c, s) &&
      !(s.permission === "Images and summary" && s.images.length)
    );
  }
  private wantsOwnDraft(c: Channel, d: Draft) {
    return (
      !c.inherit &&
      !!c.contentFormat &&
      c.contentFormat !== (d.format || "NEWS_SUMMARY")
    );
  }
  private decide(s: Article, d: Draft, p: Policy) {
    const held = risks(s, d, this.automation.approval.holdViral).length > 0;
    return p.approval || held ? "Review" : "Auto";
  }
  private rescore(a: Article, estimates?: Draft["estimates"]) {
    const title = plain(a.title);
    const words = new Set(
      a.title.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [],
    );
    // Khmer does not separate words, so whole-phrase containment also counts.
    const trends = this.rows(
      `SELECT stories.data FROM stories JOIN sources ON sources.url=feed
 WHERE json_extract(sources.data,'$.kind')='trends' AND found>? ORDER BY id DESC LIMIT 200`,
      Date.now() - 2 * day,
    )
      .map((r): Article => JSON.parse(r.data))
      .filter((t) => {
        const phrase = plain(t.title);
        return (
          t.url !== a.url &&
          phrase.length >= 4 &&
          (title.includes(phrase) ||
            t.title
              .toLowerCase()
              .split(/\s+/)
              .every((w) => words.has(w)))
        );
      })
      .map((t) => t.metrics?.traffic || 0);
    a.viral = evaluate(a, this.automation.weights, {
      estimates,
      trend: trends.length ? Math.max(...trends) : undefined,
    });
    a.score = a.viral.score;
    return a;
  }
  insert(a: Article) {
    publicUrl(a.url);
    if (!a.title.trim()) return false;
    const known = this.one(
      "SELECT id,data,draft FROM stories WHERE url=?",
      a.url,
    );
    if (known) {
      if (a.metrics) this.refresh(known, a);
      return false;
    }
    const print = fingerprint(a.title);
    const signal = this.signals();
    const match = this.rows(
      `SELECT id,data,fingerprint FROM stories WHERE duplicate IS NULL
 AND (id IN (SELECT id FROM stories ORDER BY id DESC LIMIT 300) OR (fingerprint=? AND found>?)) ORDER BY id DESC`,
      print,
      Date.now() - 7 * day,
    ).find((r) => {
      const b: Article = JSON.parse(r.data);
      // A search trend must not suppress the first real article about it.
      if (signal.has(b.feed) !== signal.has(a.feed)) return false;
      // Nor may it count as a second publisher confirming that article.
      if ((a.kind === "trends") !== (b.kind === "trends")) return false;
      return (
        r.fingerprint === print ||
        similar(a.title, b.title) ||
        (a.content.length > 150 &&
          similar(a.content.slice(0, 500), b.content.slice(0, 500)))
      );
    });
    this.run(
      "INSERT INTO stories(url,data,duplicate,found,fingerprint) VALUES(?,?,?,?,?)",
      a.url,
      JSON.stringify(this.rescore(a)),
      match?.id ?? null,
      Date.now(),
      print,
    );
    if (match) {
      const original: Article = JSON.parse(match.data);
      const others = new Set(original.others);
      if (original.publisher !== a.publisher) others.add(a.publisher);
      if (others.size !== (original.others?.length || 0)) {
        original.others = [...others];
        this.saveArticle(match.id, original);
      }
    }
    return true;
  }
  private signals() {
    return new Set(
      this.sources.filter((s) => s.usage === "signal").map((s) => s.url),
    );
  }
  private saveArticle(id: number, a: Article) {
    const estimates: Draft["estimates"] = JSON.parse(
      this.one("SELECT draft FROM stories WHERE id=?", id).draft,
    )?.estimates;
    this.run(
      "UPDATE stories SET data=? WHERE id=?",
      JSON.stringify(this.rescore(a, estimates)),
      id,
    );
  }
  /** Two readings of the same item give a real growth rate. */
  private refresh(row: { id: number; data: string }, seen: Article) {
    if (this.processing.has(row.id)) return;
    const a: Article = JSON.parse(row.data);
    const before = interactions(a.metrics),
      now = interactions(seen.metrics);
    const hours = (seen.metrics!.at - (a.metrics?.at || 0)) / 3600000;
    if (before !== null && now !== null) {
      // Close readings amplify rounding in the platform's counters.
      if (hours < 0.25) return;
      a.rate = Math.max(0, now - before) / hours;
    }
    a.metrics = seen.metrics;
    if (seen.kind === "trends") {
      a.date = seen.date;
      this.run("UPDATE stories SET found=? WHERE id=?", Date.now(), row.id);
    }
    this.saveArticle(row.id, a);
  }
  private aiBlocked() {
    if (!this.ports.has("ai")) return "Sign in to ChlatWork first";
    if (Number(this.config("cooldown")) > Date.now())
      return "Provider cooldown active";
    if (this.used >= this.settings.quota) return "Daily AI cap reached";
    const budget = this.automation.generation.credits;
    if (budget && this.creditsUsed >= budget)
      return "Daily credit budget reached";
    return "";
  }
  private checkAi(spaced: boolean) {
    const reason = this.aiBlocked();
    if (reason) throw new Notice(reason);
    if (
      spaced &&
      this.one("SELECT max(at) t FROM usage").t > Date.now() - this.spacing
    )
      throw new Notice("Wait 10 seconds between AI requests");
  }
  /** One paid request. Reserves quota synchronously so parallel calls cannot overshoot it. */
  private async generateDraft(
    id: number,
    article: Article,
    related: Story[],
    format: Automation["generation"]["format"],
  ) {
    const usage = this.run("INSERT INTO usage(at) VALUES(?)", Date.now());
    const { tone, length, language } = this.automation.generation;
    const options = { format, tone, length, language };
    const d = draft.parse(
      await this.ports.ai(await this.ports.enrich(article), related, {
        ...options,
        charged: (credits) =>
          this.run(
            "UPDATE usage SET credits=? WHERE rowid=?",
            credits,
            usage.lastInsertRowid,
          ),
      }),
    );
    if (format !== "NEWS_SUMMARY" || language !== "KHMER") {
      d.format = format;
      d.language = language;
    }
    this.validate(d);
    if (d.duplicate && !related.some((r) => r.id === d.duplicate))
      throw Error();
    d.risks = risks(article, d, this.automation.approval.holdViral);
    this.log("generated", { story: id, format });
    return d;
  }
  private aiFailure(e: unknown, attempts: number) {
    const wait =
      e instanceof Rejected && attempts < 5
        ? Math.max(backoff(attempts), e.seconds * 1000)
        : 0;
    if (wait) this.setConfig("cooldown", String(Date.now() + wait));
    return {
      wait,
      message: wait
        ? "AI quota • waiting"
        : e instanceof Notice
          ? e.message
          : "Creator response unavailable • check history before retry",
    };
  }
  private locked(id: number) {
    return !!this.one(
      "SELECT id FROM jobs WHERE story=? AND status IN ('Sending','Published','Uncertain','Generating')",
      id,
    );
  }
  async process(id: number, { again = false, batch = false } = {}) {
    const s = this.story(id);
    if (s.duplicate || (s.draft && !again))
      throw new Notice("Story already processed");
    if (this.processing.has(id)) throw new Notice("Already generating");
    if (again && this.locked(id)) throw new Notice("Delivered or locked draft");
    this.checkAi(!batch);
    if (!this.sources.some((r) => r.url === s.feed && r.enabled))
      throw new Notice("Source paused");
    if (s.permission === "Discovery only")
      throw new Notice("This source is limited to discovery and scoring");
    const related = this.rows(
      "SELECT id FROM stories WHERE id<>? AND duplicate IS NULL AND deleted=0 AND id<? ORDER BY id DESC LIMIT 20",
      id,
      id,
    ).map((r) => this.story(r.id));
    const article: Article = JSON.parse(
      this.one("SELECT data FROM stories WHERE id=?", id).data,
    );
    // A new revision asks for a new result. After a failure, keep the revision
    // so the server can return an answer that was already paid for.
    if (again && !s.error) article.revision = (article.revision || 0) + 1;
    // Reserve before calling AI. A crash must not silently repeat a potentially billed request.
    this.run(
      "UPDATE stories SET data=?,due=?,error='AI interrupted • check usage before retry' WHERE id=?",
      JSON.stringify(article),
      Number.MAX_SAFE_INTEGER,
      id,
    );
    this.processing.add(id);
    try {
      const d = await this.generateDraft(
        id,
        article,
        related,
        this.automation.generation.format,
      );
      // A person may have deleted or published the item while AI was working.
      if (
        this.one("SELECT deleted FROM stories WHERE id=?", id).deleted ||
        (again && this.locked(id))
      ) {
        this.run("UPDATE stories SET error='' WHERE id=?", id);
        return;
      }
      this.run(
        "UPDATE stories SET data=?,draft=?,duplicate=?,error='' WHERE id=?",
        JSON.stringify(this.rescore(article, d.estimates)),
        JSON.stringify(d),
        d.duplicate || null,
        id,
      );
      if (again) {
        this.run(
          "UPDATE post_edits SET caption=NULL WHERE job IN (SELECT id FROM jobs WHERE story=? AND draft IS NULL)",
          id,
        );
        this.run(
          "UPDATE jobs SET status='Review',error='',version=version+1 WHERE story=? AND draft IS NULL AND status NOT IN ('Dismissed','Preparing','Generating','Blocked')",
          id,
        );
      }
      if (!d.duplicate) this.queue(this.story(id), !again);
    } catch (e) {
      const { attempts } = this.one(
        "SELECT attempts FROM stories WHERE id=?",
        id,
      );
      const { wait, message } = this.aiFailure(e, attempts);
      this.run(
        "UPDATE stories SET attempts=attempts+1,due=?,error=? WHERE id=?",
        wait ? Date.now() + wait : Number.MAX_SAFE_INTEGER,
        message,
        id,
      );
      this.log("generation-failed", { story: id, retry: wait });
      throw new Notice("AI unavailable or invalid result. See Failed Jobs.");
    } finally {
      this.processing.delete(id);
    }
  }
  /** Generate the version for a channel that uses its own content format. */
  async processJob(id: number, { batch = false } = {}) {
    const j = this.job(id);
    const c = this.channels.find((x) => x.chat === j?.chat);
    if (
      !j ||
      !c ||
      ["Sending", "Published", "Uncertain", "Generating", "Dismissed"].includes(
        j.status,
      )
    )
      throw new Notice("This post is locked");
    const s = this.story(j.story);
    if (s.permission === "Discovery only")
      throw new Notice("This source is limited to discovery and scoring");
    const format = (!c.inherit && c.contentFormat) || s.draft?.format;
    this.checkAi(!batch);
    const article: Article = JSON.parse(
      this.one("SELECT data FROM stories WHERE id=?", s.id).data,
    );
    // Channel versions use a separate revision range from the shared draft.
    article.revision = 1000 * id + (j.draft ? j.version + 1 : 0);
    const fresh = j.status === "Preparing" && !j.draft;
    this.run("UPDATE jobs SET status='Generating' WHERE id=?", id);
    try {
      const d = await this.generateDraft(
        s.id,
        article,
        [],
        format || "NEWS_SUMMARY",
      );
      // Channel routing was already decided from the shared draft.
      d.category = s.draft!.category;
      d.duplicate = 0;
      const status =
        fresh && !this.lacksPhoto(s, c)
          ? this.decide(article, d, resolvePolicy(c, this.automation))
          : "Review";
      this.run("UPDATE post_edits SET caption=NULL WHERE job=?", id);
      this.run(
        "UPDATE jobs SET draft=?,status=?,error='',due=?,version=version+1 WHERE id=? AND status='Generating'",
        JSON.stringify(d),
        status,
        Date.now(),
        id,
      );
    } catch (e) {
      const { wait, message } = this.aiFailure(e, j.attempts);
      this.run(
        "UPDATE jobs SET status=?,attempts=attempts+1,due=?,error=? WHERE id=? AND status='Generating'",
        wait ? "Preparing" : "Failed",
        Date.now() + wait,
        message,
        id,
      );
      throw new Notice("AI unavailable or invalid result. See Failed Jobs.");
    }
  }
  validate(d: Draft) {
    const parts = [d.hook, d.headline, ...d.paragraphs, d.cta].filter(
      (p): p is string => !!p,
    );
    if (
      parts.some((p) => /https?:|www\.|@|[\r\n]/i.test(p)) ||
      (d.language !== "ENGLISH" &&
        [d.headline, ...d.paragraphs].some((p) => !/[\u1780-\u17ff]/.test(p)))
    )
      throw new Notice("Use Khmer text without links or line breaks.");
  }
  edit(id: number, d: Draft, job?: number) {
    const s = this.story(id);
    this.validate(d);
    const j = job ? this.job(job) : undefined;
    const before = j?.draft || s.draft;
    if (
      !before ||
      s.duplicate ||
      (j && j.story !== id) ||
      this.processing.has(id) ||
      (j?.draft
        ? ["Sending", "Published", "Uncertain", "Generating"].includes(j.status)
        : this.locked(id))
    )
      throw new Notice("Delivered or locked draft");
    const hold = this.automation.approval.holdViral;
    d.risks = risks(s, { ...d, risks: before.risks }, hold);
    d.duplicate = 0;
    if (j?.draft) {
      this.run(
        "UPDATE jobs SET draft=?,status='Review',error='',version=version+1 WHERE id=?",
        JSON.stringify(d),
        j.id,
      );
      return;
    }
    this.run("UPDATE stories SET draft=? WHERE id=?", JSON.stringify(d), id);
    this.run(
      "UPDATE jobs SET status='Review',error='',version=version+1 WHERE story=? AND draft IS NULL AND status NOT IN ('Dismissed','Preparing','Generating','Blocked')",
      id,
    );
    this.queue(this.story(id), false);
  }
  /** Hide an item. Its fingerprint stays so discovery does not bring it back. */
  remove(id: number) {
    this.story(id);
    if (this.locked(id) || this.processing.has(id))
      throw new Notice("Published or in-progress items stay in history");
    this.run("UPDATE stories SET deleted=1 WHERE id=?", id);
    this.run(
      "UPDATE jobs SET status='Dismissed',version=version+1 WHERE story=?",
      id,
    );
  }
  updatePost(id: number, change: { caption: string } | { photo: string }) {
    const job = this.one("SELECT story,chat,status FROM jobs WHERE id=?", id);
    if (!job || !["Review", "Failed", ...pendingDelivery].includes(job.status))
      throw new Notice("This post is locked");
    const channel = this.channels.find((c) => c.chat === job.chat);
    if (
      !channel ||
      channel.format === "Text" ||
      ("caption" in change && channel.format !== "Compact")
    )
      throw new Notice(
        "caption" in change
          ? "Select Photo + short caption for this channel first."
          : "This channel publishes text only.",
      );
    // Stop scheduled delivery before replacing any part of the approved post.
    this.run(
      "UPDATE jobs SET status='Review',error='',version=version+1 WHERE id=?",
      id,
    );
    if ("caption" in change) {
      if (!change.caption.trim() || change.caption.length > 1024)
        throw new Notice("Caption must contain 1–1024 characters");
      this.run(
        "INSERT INTO post_edits(job,caption) VALUES(?,?) ON CONFLICT(job) DO UPDATE SET caption=excluded.caption",
        id,
        change.caption,
      );
    } else
      this.run(
        "INSERT INTO post_edits(job,photo) VALUES(?,?) ON CONFLICT(job) DO UPDATE SET photo=excluded.photo",
        id,
        change.photo,
      );
  }
  async prepare(id: number) {
    const job = this.job(id);
    if (!job) throw new Notice("Unknown job");
    const s = this.post(job),
      c = this.channels.find((x) => x.chat === job.chat);
    if (!c?.enabled || !c.categories.includes(s.draft!.category))
      throw new Notice("Channel paused or category excluded");
    const source = this.sources.find((r) => r.url === s.feed);
    if (!source?.enabled) throw new Notice("Source paused");
    const edits =
      c.format === "Text"
        ? null
        : this.one("SELECT * FROM post_edits WHERE job=?", id);
    const text = (c.format === "Compact" && edits?.caption) || caption(s, c);
    const missing = false;
    if (job.status === "Published") return { text, media: [], c, missing };
    if (edits?.photo) return { text, media: [edits.photo], c, missing };
    // Freeze reviewed image bytes so a changing remote URL cannot swap an approved photograph.
    const signature = JSON.stringify([
      s.draft!.headline,
      c.brand,
      c.format,
      source.rights,
      s.images,
      ...(requiresPhoto(c, s) ? ["photo"] : []),
    ]);
    const cached = this.one(
      "SELECT files FROM previews WHERE job=? AND signature=?",
      id,
      signature,
    );
    const media: string[] = cached
      ? JSON.parse(cached.files)
      : await this.ports.media(s, c, source.rights);
    // Not cached, because a photo that failed to download may work next time.
    if (!media.length && requiresPhoto(c, s))
      return { text, media, c, missing: true };
    if (!cached)
      this.run(
        "INSERT OR REPLACE INTO previews VALUES(?,?,?)",
        id,
        signature,
        JSON.stringify(media),
      );
    return { text, media, c, missing };
  }
  review(id: number, action: string, at?: number) {
    const j = this.job(id);
    if (
      !j ||
      ["Published", "Dismissed", "Sending", "Generating"].includes(j.status)
    )
      throw new Notice("Job is locked");
    if (action === "confirm" && j.status === "Uncertain") {
      this.run(
        "UPDATE jobs SET status='Published',sent=?,error='',receipt='Manually confirmed' WHERE id=?",
        Date.now(),
        id,
      );
      return;
    }
    const set = (status: string, origin = j.origin, due = Date.now()) => {
      this.run(
        "UPDATE jobs SET status=?,origin=?,due=?,approved=?,error='',attempts=0,version=version+1 WHERE id=?",
        status,
        origin,
        due,
        ["Approved", "Queued", "Scheduled"].includes(status)
          ? Date.now()
          : status === "Dismissed"
            ? j.approved
            : null,
        id,
      );
      this.log("review", { job: id, action });
    };
    if (action === "dismiss") return set("Dismissed");
    if (
      action === "confirm" ||
      (j.status === "Uncertain" && action !== "retry")
    )
      throw new Notice("Resolve delivery first");
    // Human approval covers editorial risk. It cannot grant rights to the source.
    const s = this.post(j);
    if (s.permission === "Discovery only") {
      this.block(id);
      throw new Notice("This source is limited to discovery and scoring");
    }
    if (
      action !== "cancel" &&
      this.lacksPhoto(
        s,
        this.channels.find((c) => c.chat === j.chat),
      ) &&
      !this.one(
        "SELECT job FROM post_edits WHERE job=? AND photo IS NOT NULL",
        id,
      )
    )
      throw new Notice("This post has no picture. Choose a photo first.");
    if (j.status === "Preparing" && action !== "cancel")
      throw new Notice("This channel's version is still being generated");
    switch (action) {
      case "approve":
        if (!["Review", "Blocked"].includes(j.status))
          throw new Notice("Only drafts awaiting approval can be approved");
        return set("Approved", "auto");
      case "cancel":
        if (![...pendingDelivery, "Preparing"].includes(j.status))
          throw new Notice("Nothing to cancel");
        return set("Review");
      case "schedule":
        if (!at || at <= Date.now()) throw new Notice("Choose a future date");
        return set("Scheduled", "schedule", at);
      case "retry": {
        const c = this.channels.find((x) => x.chat === j.chat)!;
        if (
          j.status === "Failed" &&
          !j.draft &&
          this.wantsOwnDraft(c, s.draft!)
        )
          return set("Preparing");
        return set("Queued", "manual");
      }
      default:
        return set("Queued", "manual");
    }
  }
  private block(id: number) {
    this.run(
      "UPDATE jobs SET status='Blocked',error='Source permits discovery only' WHERE id=?",
      id,
    );
  }
  /** Schedule several posts at a fixed spacing, or none of them. */
  scheduleMany(ids: number[], at: number, spacing: number) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const [i, id] of [...new Set(ids)].entries())
        this.review(id, "schedule", at + i * spacing * minute);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  /** Earliest time the channel limits permit another post. */
  private allowedAt(chat: string, p: Policy, spaced: boolean) {
    const history = this.rows(
      "SELECT sent FROM jobs WHERE chat=? AND sent>? ORDER BY sent DESC",
      chat,
      Date.now() - day,
    ).map((r) => r.sent as number);
    const cap = (limit: number, span: number) => {
      const recent = history.filter((t) => t > Date.now() - span);
      return limit && recent.length >= limit ? recent[limit - 1] + span : 0;
    };
    return Math.max(
      Number(this.config("telegramWait")) || 0,
      spaced && history.length ? history[0] + minute * p.gap : 0,
      cap(p.hourly, 60 * minute),
      cap(p.daily, day),
    );
  }
  private slot(chat: string): { last: number; left: number } {
    return JSON.parse(this.config("slot:" + chat) || '{"last":0,"left":0}');
  }
  private nextPublish(c: Channel) {
    const a = this.automation,
      p = resolvePolicy(c, a);
    if (!c.enabled || !p.auto || !this.settings.running) return 0;
    const slot = this.slot(c.chat);
    return nextOpen(
      Math.max(
        Date.now(),
        p.mode === "interval" && !slot.left
          ? slot.last + p.interval * minute
          : 0,
        this.allowedAt(c.chat, p, true),
      ),
      p,
      a.timezone,
    );
  }
  private candidate(c: Channel, p: Policy): number | undefined {
    const a = this.automation;
    const order = {
      viral: "stories.score DESC,jobs.id",
      newest: "jobs.id DESC",
      oldest: "jobs.id",
    }[a.publishing.order];
    const allowed = categories.filter((x) =>
      [c.categories, a.categories, a.publishing.categories].every((list) =>
        list.includes(x),
      ),
    );
    // A person's approval outranks the score threshold. Schedules never match.
    return this.one(
      `SELECT jobs.id FROM jobs JOIN stories ON stories.id=jobs.story
 WHERE chat=? AND jobs.due<=? AND deleted=0
 AND (status='Approved' OR (status='Auto' AND COALESCE(stories.score,0)>=?) OR (status='Retry' AND origin='auto'))
 AND COALESCE(json_extract(jobs.draft,'$.category'),json_extract(stories.draft,'$.category')) IN (SELECT value FROM json_each(?))
 ORDER BY ${order} LIMIT 1`,
      c.chat,
      Date.now(),
      p.minScore,
      JSON.stringify(allowed),
    )?.id;
  }
  /** Send one due post. Deliveries to the same channel never overlap. */
  async deliver(id: number) {
    const chat = this.job(id)?.chat;
    if (!chat) return;
    const turn = (this.deliveries.get(chat) || Promise.resolve()).then(() =>
      this.send(id),
    );
    this.deliveries.set(
      chat,
      turn.catch(() => {}),
    );
    await turn;
  }
  private async send(id: number) {
    const j = this.job(id);
    if (!j || !pendingDelivery.includes(j.status) || j.due > Date.now()) return;
    const c = this.channels.find((x) => x.chat === j.chat)!;
    const a = this.automation,
      p = resolvePolicy(c, a);
    const s = this.post(j);
    if (s.permission === "Discovery only") return this.block(id);
    // Evidence can expire while a post waits, so check again before sending.
    if (
      j.status === "Auto" &&
      (p.approval || risks(s, s.draft!, a.approval.holdViral).length)
    ) {
      this.run("UPDATE jobs SET status='Review' WHERE id=?", id);
      return;
    }
    // A punctual schedule ignores auto-publishing gaps. Overdue ones are spaced out.
    const late = Date.now() - j.due > a.schedule.grace * minute;
    const overdue = j.status === "Scheduled" && late;
    const due = this.allowedAt(
      j.chat,
      overdue ? { ...p, gap: Math.max(1, p.gap) } : p,
      j.origin !== "schedule" || overdue,
    );
    if (due > Date.now()) {
      // Keep the chosen time on schedules so overdue posts stay spaced apart.
      this.run(
        "UPDATE jobs SET due=?,error='Waiting for the channel limit' WHERE id=?",
        j.status === "Scheduled" ? j.due : due,
        id,
      );
      return;
    }
    let post;
    try {
      if (c.sender === "creator") {
        if (!this.ports.has("ai"))
          throw new Notice("Sign in to ChlatWork first");
      } else if (!this.ports.has("bot"))
        throw new Notice("Configure Telegram first");
      post = await this.prepare(id);
    } catch (e) {
      this.run(
        "UPDATE jobs SET status='Failed',error=? WHERE id=? AND version=?",
        e instanceof Notice ? e.message : "Media preparation failed",
        id,
        j.version,
      );
      return;
    }
    if (post.missing) {
      this.run(
        "UPDATE jobs SET status='Review',version=version+1,error='No picture • choose a photo' WHERE id=? AND version=?",
        id,
        j.version,
      );
      return;
    }
    // The version check rejects a post edited or rescheduled during preparation.
    if (
      this.shutdown.signal.aborted ||
      !this.run(
        "UPDATE jobs SET status='Sending',attempts=attempts+1 WHERE id=? AND status=? AND version=?",
        id,
        j.status,
        j.version,
      ).changes
    )
      return;
    try {
      const receipt = await this.ports.send(c, post.text, post.media);
      this.run(
        "UPDATE jobs SET status='Published',sent=?,receipt=?,error='' WHERE id=?",
        Date.now(),
        receipt,
        id,
      );
      this.log("published", { job: id, origin: j.origin });
    } catch (e) {
      const n = j.attempts + 1;
      if (e instanceof Rejected && e.seconds)
        this.setConfig("telegramWait", String(Date.now() + e.seconds * 1000));
      const status =
        e instanceof Rejected || e instanceof Notice
          ? e instanceof Rejected && e.seconds && n < 5
            ? "Retry"
            : "Failed"
          : "Uncertain";
      this.run(
        "UPDATE jobs SET status=?,due=?,error=? WHERE id=?",
        status,
        Date.now() +
          Math.max(backoff(n), e instanceof Rejected ? e.seconds * 1000 : 0),
        status === "Uncertain"
          ? "Verify channel before retry"
          : e instanceof Notice
            ? e.message
            : "Telegram rejected request",
        id,
      );
      this.log("delivery-failed", { job: id, status });
    }
  }
  private active(force = false) {
    return !this.shutdown.signal.aborted && (force || this.settings.running);
  }
  /** Run one workflow. Each has its own lock, clock and error, so none can stall another. */
  async work(name: WorkerName, force = false) {
    if (this.locks.has(name) || !this.active(force)) return;
    this.locks.add(name);
    try {
      await {
        discovery: () => this.discovery(force),
        generation: () => this.generation(force),
        publishing: () => this.publishing(),
        schedule: () => this.scheduled(),
      }[name]();
      if (this.workerState(name).error) this.note(name, { error: "" });
    } catch (e) {
      this.note(name, {
        error:
          e instanceof Notice ? e.message : "Unexpected error. See the log.",
      });
      this.log("worker-failed", { worker: name, kind: (e as Error).name });
    } finally {
      this.locks.delete(name);
    }
  }
  private note(
    name: WorkerName,
    patch: Partial<{ last: number; error: string }>,
  ) {
    this.setConfig("worker:" + name, { ...this.workerState(name), ...patch });
  }
  private due(name: WorkerName, interval: number) {
    return this.workerState(name).last + interval * minute <= Date.now();
  }
  private async discovery(force: boolean) {
    const a = this.automation;
    if (
      !force &&
      (!a.discovery.enabled || !this.due("discovery", a.discovery.interval))
    )
      return;
    this.note("discovery", { last: Date.now() });
    let room = a.discovery.max,
      failed = 0;
    // Sources left out by the item limit are oldest next time and go first.
    for (const s of this.sources.sort((x, y) => x.due - y.due)) {
      if (!this.active(force) || !room) break;
      // A failing source stays on its backoff even when discovery is forced.
      if (!s.enabled || (s.error && s.due > Date.now())) continue;
      try {
        for (const item of await this.ports.feed(s))
          if (room && a.categories.includes(item.category) && this.insert(item))
            room--;
        this.run(
          "UPDATE sources SET error='',failures=0,due=? WHERE url=?",
          Date.now(),
          s.url,
        );
      } catch (e) {
        failed++;
        const { failures } = this.one(
          "SELECT failures FROM sources WHERE url=?",
          s.url,
        );
        this.run(
          "UPDATE sources SET error=?,failures=failures+1,due=? WHERE url=?",
          e instanceof Notice ? e.message : "Check feed, robots or network",
          Date.now() + backoff(failures),
          s.url,
        );
      }
    }
    this.log("discovered", { items: a.discovery.max - room, failed });
  }
  private async generation(force: boolean) {
    const g = this.automation.generation;
    if (
      !force &&
      (!g.enabled ||
        (g.timing === "interval" && !this.due("generation", g.interval)))
    )
      return;
    const tasks = [
      ...this.rows(
        "SELECT id FROM jobs WHERE status='Preparing' AND due<=? ORDER BY id LIMIT ?",
        Date.now(),
        g.max,
      ).map((r) => () => this.processJob(r.id, { batch: true })),
      ...this.rows(
        `SELECT stories.id ${PENDING_STORY} ORDER BY stories.score DESC,stories.id LIMIT ?`,
        Date.now(),
        g.minScore,
        JSON.stringify(this.automation.categories),
        g.max,
      ).map((r) => () => this.process(r.id, { batch: true })),
    ].slice(0, g.max);
    if (!tasks.length) {
      if (g.timing === "interval")
        this.note("generation", { last: Date.now() });
      return;
    }
    while (tasks.length && this.active(force)) {
      const wait =
        (this.one("SELECT max(at) t FROM usage").t || 0) +
        this.spacing -
        Date.now();
      if (wait > 0)
        await sleep(wait, undefined, { signal: this.shutdown.signal }).catch(
          () => {},
        );
      if (!this.active(force)) break;
      const reason = this.aiBlocked();
      if (reason) throw new Notice(reason);
      this.note("generation", { last: Date.now() });
      // Failures are recorded on their own item and must not end the run.
      await Promise.all(
        tasks.splice(0, g.concurrency).map((task) => task().catch(() => {})),
      );
      await this.work("publishing");
    }
  }
  private async publishing() {
    const a = this.automation;
    if (!a.publishing.enabled) return;
    await Promise.all(
      this.channels.map(async (c) => {
        const p = resolvePolicy(c, a);
        const now = Date.now();
        if (!c.enabled || !p.auto || !isOpen(now, p, a.timezone)) return;
        const slot = this.slot(c.chat);
        const next = slot.last + p.interval * minute;
        const opens = p.mode === "interval" && now >= next;
        if (p.mode === "interval" && !opens && !slot.left) return;
        if (this.allowedAt(c.chat, p, true) > now) return;
        const id = this.candidate(c, p);
        // An empty queue leaves a due slot open for the next eligible post,
        // but ends a batch that has already started.
        if (!id) {
          if (slot.left) this.setConfig("slot:" + c.chat, { ...slot, left: 0 });
          return;
        }
        if (p.mode === "interval")
          this.setConfig("slot:" + c.chat, {
            // Keep a steady rhythm, but never replay slots missed during sleep.
            last: !opens ? slot.last : now - next < minute ? next : now,
            left: (opens ? a.publishing.batch : slot.left) - 1,
          });
        // One post per channel per cycle prevents bursts after a restart.
        this.note("publishing", { last: now });
        await this.deliver(id);
      }),
    );
  }
  private async scheduled() {
    const { enabled, missed, grace } = this.automation.schedule;
    const rows = this.rows(
      `SELECT id,status,due FROM jobs WHERE due<=? AND (status='Queued' OR (status='Retry' AND origin='manual')
 OR (? AND (status='Scheduled' OR (status='Retry' AND origin='schedule')))) ORDER BY due LIMIT 50`,
      Date.now(),
      enabled ? 1 : 0,
    );
    for (const j of rows) {
      if (!this.active()) break;
      if (
        j.status === "Scheduled" &&
        missed === "hold" &&
        Date.now() - j.due > grace * minute
      ) {
        this.run(
          "UPDATE jobs SET status='Review',version=version+1,error='Missed schedule • choose a new time' WHERE id=? AND status='Scheduled'",
          j.id,
        );
        continue;
      }
      this.note("schedule", { last: Date.now() });
      await this.deliver(j.id);
    }
  }
  private cleanup() {
    this.run("DELETE FROM usage WHERE at<?", Date.now() - 30 * day);
    this.run(
      "UPDATE post_edits SET photo=NULL WHERE photo IS NOT NULL AND job IN (SELECT id FROM jobs WHERE status IN ('Published','Dismissed'))",
    );
    this.run(
      "DELETE FROM previews WHERE job IN (SELECT id FROM jobs WHERE status IN ('Published','Dismissed'))",
    );
  }
  async tick() {
    if (!this.active()) return;
    this.cleanup();
    await Promise.all([
      this.work("schedule"),
      this.work("publishing"),
      this.work("discovery").then(() => this.work("generation")),
    ]);
  }
  /** Stop claiming work and wait for requests already in flight. */
  async stop(timeout = 10000) {
    this.shutdown.abort();
    const end = Date.now() + timeout;
    while ((this.busy || this.processing.size) && Date.now() < end)
      await sleep(50);
  }
}
