import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  draft,
  type Article,
  type Source,
  type Channel,
  type Story,
  type Job,
  type State,
  type Settings,
  type Draft,
} from "./contracts.ts";
import { publicUrl } from "./discover.ts";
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
  ai: (a: Article, related: Story[]) => Promise<unknown>;
  media: (s: Story, c: Channel, rights: boolean) => Promise<string[]>;
  send: (c: Channel, text: string, media: string[]) => Promise<string>;
  has: (key: string) => boolean;
}
const minute = 60000,
  day = 1440 * minute;
const backoff = (n: number) => minute * Math.min(360, 2 ** n);
export function similar(a: string, b: string) {
  const grams = (s: string) => {
    const t = s
      .normalize()
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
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
  const text =
    c.format === "Compact"
      ? d.paragraphs.join(" ")
      : [
          "📰 " + d.headline,
          ...d.paragraphs,
          "ប្រភព៖ " + s.publisher + "\nអានបន្ថែម៖ " + s.url,
          d.tags.join(" "),
        ].join("\n\n");
  if (text.length > (c.format === "Text" ? 4096 : 1024))
    throw new Notice(
      "Post exceeds Telegram limit. Shorten the draft or choose Text.",
    );
  return text;
}
export function risks(s: Article, d: Draft) {
  const flags = new Set(d.risks);
  if (
    !s.date ||
    s.date > Date.now() + 300000 ||
    s.date < Date.now() - day ||
    s.content.length < 150 ||
    new URL(s.feed).hostname !== new URL(s.url).hostname
  )
    flags.add("Check attribution, date or limited evidence");
  if (
    /death|kill|war\b|election|alleg|unverified|rumou?r|conflict|attack|fraud|crime|sex|health|politic|ស្លាប់|សង្គ្រាម|នយោបាយ|ចោទ|ជម្លោះ|បោះឆ្នោត|របួស/i.test(
      [s.title, s.content, d.headline, ...d.paragraphs].join(" "),
    )
  )
    flags.add("Sensitive or disputed topic");
  const output = [d.headline, ...d.paragraphs].join(" ");
  if (
    (output.match(/\p{N}+/gu) || []).some(
      (n) => !(s.title + s.content).includes(n),
    )
  )
    flags.add("Verify numbers");
  if (s.category === "Viral" || d.category === "Viral")
    flags.add("Verify viral story");
  return [...flags];
}
export class Desk {
  db: DatabaseSync;
  ports: Ports;
  busy = false;
  constructor(
    db: DatabaseSync,
    migration: string,
    ports: Ports,
    editsMigration: string,
  ) {
    this.db = db;
    this.ports = ports;
    db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
    if (!this.one("pragma user_version").user_version) db.exec(migration);
    if (this.one("pragma user_version").user_version === 1)
      db.exec(editsMigration);
    // An interrupted send might already have reached Telegram.
    this.run(
      "UPDATE jobs SET status='Uncertain',error='Check channel before retry' WHERE status='Sending'",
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
    this.run(
      "INSERT OR REPLACE INTO config VALUES('settings',?)",
      JSON.stringify(v),
    );
  }
  get used() {
    return this.one("SELECT count(*) n FROM usage WHERE at>?", Date.now() - day)
      .n;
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
    return {
      ...JSON.parse(r.data),
      id: r.id,
      draft: JSON.parse(r.draft),
      error: r.error,
      duplicate: r.duplicate,
    };
  }
  state(): State {
    const jobs = this.rows(
      "SELECT * FROM jobs WHERE status NOT IN ('Published','Dismissed') OR id IN (SELECT id FROM jobs ORDER BY id DESC LIMIT 300) ORDER BY id DESC",
    );
    const ids = new Set<number>([
      ...this.rows("SELECT id FROM stories ORDER BY id DESC LIMIT 300").map(
        (x) => x.id,
      ),
      ...jobs.map((j) => j.story),
    ]);
    return {
      busy: this.busy,
      settings: this.settings,
      used: this.used,
      channels: this.channels,
      sources: this.sources,
      stories: [...ids].map((id) => this.story(id)),
      jobs,
      bot: this.ports.has("bot"),
      ai: this.ports.has("ai"),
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
    this.run(
      "INSERT INTO channels VALUES(?,?) ON CONFLICT(chat) DO UPDATE SET data=excluded.data",
      c.chat,
      JSON.stringify(c),
    );
    this.run(
      "UPDATE jobs SET status='Review' WHERE chat=? AND status IN ('Auto','Scheduled','Retry')",
      c.chat,
    );
    for (const row of this.rows(
      "SELECT id FROM stories WHERE draft IS NOT NULL AND duplicate IS NULL ORDER BY id DESC LIMIT 100",
    ))
      this.queue(this.story(row.id), false);
  }
  queue(s: Story, auto: boolean) {
    for (const c of this.channels)
      if (c.enabled && c.categories.includes(s.draft!.category)) {
        const status =
          auto && c.auto && !s.draft!.risks.length ? "Auto" : "Review";
        this.run(
          "INSERT OR IGNORE INTO jobs(story,chat,status,due) VALUES(?,?,?,?)",
          s.id,
          c.chat,
          status,
          Date.now(),
        );
      }
  }
  insert(a: Article) {
    publicUrl(a.url);
    if (this.one("SELECT id FROM stories WHERE url=?", a.url)) return;
    const match = this.rows(
      "SELECT id,data FROM stories WHERE duplicate IS NULL ORDER BY id DESC LIMIT 300",
    ).find((r) => {
      const b: Article = JSON.parse(r.data);
      return (
        similar(a.title, b.title) ||
        (a.content.length > 150 &&
          similar(a.content.slice(0, 500), b.content.slice(0, 500)))
      );
    });
    if (!a.title.trim()) return;
    this.run(
      "INSERT INTO stories(url,data,duplicate) VALUES(?,?,?)",
      a.url,
      JSON.stringify(a),
      match?.id ?? null,
    );
    if (match && JSON.parse(match.data).publisher !== a.publisher) {
      const original = JSON.parse(match.data);
      original.score = Math.min(100, original.score + 10);
      this.run(
        "UPDATE stories SET data=? WHERE id=?",
        JSON.stringify(original),
        match.id,
      );
    }
  }
  async process(id: number) {
    const s = this.story(id);
    if (s.duplicate || s.draft) throw new Notice("Story already processed");
    if (!this.ports.has("ai")) throw new Notice("Sign in to ChlatWork first");
    if (
      Number(
        this.one("SELECT value FROM config WHERE name='cooldown'")?.value,
      ) > Date.now()
    )
      throw new Notice("Provider cooldown active");
    if (this.used >= this.settings.quota)
      throw new Notice("Daily AI cap reached");
    const last = this.one("SELECT max(at) t FROM usage").t;
    if (last > Date.now() - 10000)
      throw new Notice("Wait 10 seconds between AI requests");
    if (!this.sources.some((r) => r.url === s.feed && r.enabled))
      throw new Notice("Source paused");
    const related = this.rows(
      "SELECT id FROM stories WHERE id<>? AND duplicate IS NULL AND id<? ORDER BY id DESC LIMIT 20",
      id,
      id,
    ).map((r) => this.story(r.id));
    const article = await this.ports.enrich(
      JSON.parse(this.one("SELECT data FROM stories WHERE id=?", id).data),
    );
    // Reserve before calling Gemini. A crash must not silently repeat a potentially billed request.
    this.run(
      "UPDATE stories SET due=?,error='AI interrupted • check usage before retry' WHERE id=?",
      Number.MAX_SAFE_INTEGER,
      id,
    );
    this.run("INSERT INTO usage VALUES(?)", Date.now());
    try {
      const d = draft.parse(await this.ports.ai(article, related));
      this.validate(d);
      if (d.duplicate && !related.some((r) => r.id === d.duplicate))
        throw Error();
      d.risks = risks(article, d);
      this.run(
        "UPDATE stories SET data=?,draft=?,duplicate=?,error='' WHERE id=?",
        JSON.stringify(article),
        JSON.stringify(d),
        d.duplicate || null,
        id,
      );
      if (!d.duplicate) this.queue(this.story(id), true);
    } catch (e) {
      const attempts = this.one(
        "SELECT attempts FROM stories WHERE id=?",
        id,
      ).attempts;
      const wait =
        e instanceof Rejected && attempts < 5
          ? Math.max(backoff(attempts), e.seconds * 1000)
          : 0;
      this.run(
        "UPDATE stories SET attempts=attempts+1,due=?,error=? WHERE id=?",
        wait ? Date.now() + wait : Number.MAX_SAFE_INTEGER,
        wait
          ? "AI quota • waiting"
          : e instanceof Notice
            ? e.message
            : "Creator response unavailable • check history before retry",
        id,
      );
      if (wait)
        this.run(
          "INSERT OR REPLACE INTO config VALUES('cooldown',?)",
          String(Date.now() + wait),
        );
      throw new Notice("AI unavailable or invalid result. See Failed Jobs.");
    }
  }
  validate(d: Draft) {
    for (const part of [d.headline, ...d.paragraphs])
      if (!/[\u1780-\u17ff]/.test(part) || /https?:|www\.|@|[\r\n]/i.test(part))
        throw new Notice("Use Khmer text without links or line breaks.");
  }
  edit(id: number, d: Draft) {
    const s = this.story(id);
    this.validate(d);
    if (
      !s.draft ||
      s.duplicate ||
      this.one(
        "SELECT id FROM jobs WHERE story=? AND status IN ('Sending','Published','Uncertain')",
        id,
      )
    )
      throw new Notice("Delivered or locked draft");
    d.risks = risks(s, { ...d, risks: s.draft.risks });
    d.duplicate = 0;
    this.run("UPDATE stories SET draft=? WHERE id=?", JSON.stringify(d), id);
    this.run(
      "UPDATE jobs SET status='Review',error='' WHERE story=? AND status<>'Dismissed'",
      id,
    );
    this.queue(this.story(id), false);
  }
  updatePost(id: number, change: { caption: string } | { photo: string }) {
    const job = this.one("SELECT story,chat,status FROM jobs WHERE id=?", id);
    if (
      !job ||
      !["Review", "Failed", "Scheduled", "Auto", "Retry"].includes(job.status)
    )
      throw new Notice("This post is locked");
    const channel = this.channels.find((c) => c.chat === job.chat);
    if (channel?.format !== "Compact")
      throw new Notice("Select Photo + short caption for this channel first.");
    // Stop scheduled delivery before replacing any part of the approved post.
    this.run("UPDATE jobs SET status='Review',error='' WHERE id=?", id);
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
    const job: Job = this.one("SELECT * FROM jobs WHERE id=?", id);
    if (!job) throw new Notice("Unknown job");
    const s = this.story(job.story),
      c = this.channels.find((x) => x.chat === job.chat);
    if (!c?.enabled || !c.categories.includes(s.draft!.category))
      throw new Notice("Channel paused or category excluded");
    const source = this.sources.find((r) => r.url === s.feed);
    if (!source?.enabled) throw new Notice("Source paused");
    const edits =
      c.format === "Compact"
        ? this.one("SELECT * FROM post_edits WHERE job=?", id)
        : null;
    const text = edits?.caption || caption(s, c);
    if (job.status === "Published") return { text, media: [], c };
    if (edits?.photo) return { text, media: [edits.photo], c };
    // Freeze reviewed image bytes so a changing remote URL cannot swap an approved photograph.
    const signature = JSON.stringify([
      s.draft!.headline,
      c.brand,
      c.format,
      source.rights,
      s.images,
    ]);
    const cached = this.one(
      "SELECT files FROM previews WHERE job=? AND signature=?",
      id,
      signature,
    );
    const media: string[] = cached
      ? JSON.parse(cached.files)
      : await this.ports.media(s, c, source.rights);
    if (!cached)
      this.run(
        "INSERT OR REPLACE INTO previews VALUES(?,?,?)",
        id,
        signature,
        JSON.stringify(media),
      );
    return { text, media, c };
  }
  review(id: number, action: string, at?: number) {
    const j = this.one("SELECT * FROM jobs WHERE id=?", id);
    if (!j || ["Published", "Dismissed", "Sending"].includes(j.status))
      throw new Notice("Job is locked");
    if (action === "confirm" && j.status === "Uncertain") {
      this.run(
        "UPDATE jobs SET status='Published',sent=?,error='',receipt='Manually confirmed' WHERE id=?",
        Date.now(),
        id,
      );
      return;
    }
    if (action === "dismiss") {
      this.run("UPDATE jobs SET status='Dismissed' WHERE id=?", id);
      return;
    }
    if (
      action === "confirm" ||
      (j.status === "Uncertain" && action !== "retry")
    )
      throw new Notice("Resolve delivery first");
    if (action === "schedule" && (!at || at <= Date.now()))
      throw new Notice("Choose a future date");
    this.run(
      "UPDATE jobs SET status='Scheduled',due=?,error='',attempts=0 WHERE id=?",
      action === "schedule" ? at! : Date.now(),
      id,
    );
  }
  async deliver(id: number) {
    const j: Job = this.one(
      "SELECT * FROM jobs WHERE id=? AND status IN ('Auto','Scheduled','Retry') AND due<=?",
      id,
      Date.now(),
    );
    if (!j) return;
    const c = this.channels.find((x) => x.chat === j.chat)!;
    const cooldown =
      Number(
        this.one("SELECT value FROM config WHERE name='telegramWait'")?.value,
      ) || 0;
    const history = this.rows(
      "SELECT sent FROM jobs WHERE chat=? AND sent>? ORDER BY sent DESC",
      j.chat,
      Date.now() - day,
    );
    if (
      j.status === "Auto" &&
      (!c.auto || risks(this.story(j.story), this.story(j.story).draft!).length)
    ) {
      this.run("UPDATE jobs SET status='Review' WHERE id=?", id);
      return;
    }
    const due = Math.max(
      cooldown,
      (history[0]?.sent || 0) + minute * c.interval,
      history.length >= c.limit ? history[c.limit - 1].sent + day : 0,
    );
    if (due > Date.now()) {
      this.run("UPDATE jobs SET due=? WHERE id=?", due, id);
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
        "UPDATE jobs SET status='Failed',error=? WHERE id=?",
        e instanceof Notice ? e.message : "Media preparation failed",
        id,
      );
      return;
    }
    if (
      !this.run(
        "UPDATE jobs SET status='Sending',attempts=attempts+1 WHERE id=? AND status=?",
        id,
        j.status,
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
    } catch (e) {
      const n = this.one("SELECT attempts FROM jobs WHERE id=?", id).attempts;
      if (e instanceof Rejected && e.seconds)
        this.run(
          "INSERT OR REPLACE INTO config VALUES('telegramWait',?)",
          String(Date.now() + e.seconds * 1000),
        );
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
    }
  }
  async tick(force = false) {
    if (this.busy || (!force && !this.settings.running)) return;
    this.busy = true;
    try {
      const active = () => force || this.settings.running;
      this.run("DELETE FROM usage WHERE at<?", Date.now() - day);
      this.run(
        "UPDATE post_edits SET photo=NULL WHERE photo IS NOT NULL AND job IN (SELECT id FROM jobs WHERE status IN ('Published','Dismissed'))",
      );
      this.run(
        "DELETE FROM previews WHERE job IN (SELECT id FROM jobs WHERE status IN ('Published','Dismissed'))",
      );
      for (const s of this.sources)
        if (
          active() &&
          s.enabled &&
          (s.due <= Date.now() || (force && !s.error))
        ) {
          try {
            for (const a of await this.ports.feed(s)) this.insert(a);
            this.run(
              "UPDATE sources SET error='',failures=0,due=? WHERE url=?",
              Date.now() + 15 * minute,
              s.url,
            );
          } catch {
            const n = this.one(
              "SELECT failures FROM sources WHERE url=?",
              s.url,
            ).failures;
            this.run(
              "UPDATE sources SET error='Check feed, robots or network',failures=failures+1,due=? WHERE url=?",
              Date.now() + backoff(n),
              s.url,
            );
          }
        }
      const pending = this.one(
        `SELECT stories.id FROM stories JOIN sources ON sources.url=json_extract(stories.data,'$.feed')
 WHERE draft IS NULL AND duplicate IS NULL AND stories.due<=? AND json_extract(sources.data,'$.enabled')=1 ORDER BY stories.id LIMIT 1`,
        Date.now(),
      );
      if (
        active() &&
        pending &&
        this.ports.has("ai") &&
        this.used < this.settings.quota &&
        !(
          Number(
            this.one("SELECT value FROM config WHERE name='cooldown'")?.value,
          ) > Date.now()
        )
      )
        await this.process(pending.id).catch(() => {});
      if (this.settings.running)
        for (const j of this.rows(
          "SELECT id FROM jobs WHERE status IN ('Auto','Scheduled','Retry') AND due<=? ORDER BY due LIMIT 10",
          Date.now(),
        )) {
          if (!this.settings.running) break;
          await this.deliver(j.id);
        }
    } finally {
      this.busy = false;
    }
  }
}
