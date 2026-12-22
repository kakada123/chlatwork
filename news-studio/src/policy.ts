import {
  categories,
  contentFormats,
  type Automation,
  type Channel,
  type Settings,
} from "./contracts.ts";
import { DEFAULT_ZONE } from "./time.ts";

const allDay = { start: "00:00", end: "00:00" };
export function defaultAutomation(): Automation {
  return {
    timezone: DEFAULT_ZONE,
    categories: [...categories],
    weights: {
      engagement: 3,
      velocity: 3,
      freshness: 2,
      cambodia: 2,
      share: 1,
      comment: 1,
      emotion: 1,
      value: 1,
      originality: 1,
    },
    discovery: { enabled: true, interval: 15, max: 100 },
    generation: {
      enabled: true,
      timing: "immediate",
      interval: 15,
      minScore: 40,
      max: 5,
      concurrency: 1,
      credits: 0,
      format: "VIRAL_POST",
      tone: "NATURAL",
      length: "MEDIUM",
      language: "KHMER",
    },
    approval: { required: true, holdViral: true },
    publishing: {
      enabled: false,
      mode: "interval",
      interval: 30,
      batch: 1,
      hourly: 4,
      daily: 24,
      minScore: 50,
      gap: 1,
      hours: { ...allDay },
      days: [0, 1, 2, 3, 4, 5, 6],
      order: "viral",
      categories: [...categories],
    },
    schedule: { enabled: true, missed: "hold", grace: 15 },
  };
}
/** Express how an existing workspace already behaves in the new model. */
export function upgradedAutomation(channels: Channel[]): Automation {
  const a = defaultAutomation();
  return {
    ...a,
    // Existing servers accept this payload without a backend deployment.
    generation: {
      ...a.generation,
      minScore: 0,
      max: 1,
      format: "NEWS_SUMMARY",
      tone: "PROFESSIONAL",
    },
    publishing: {
      ...a.publishing,
      // Only workspaces that already auto-published keep the worker on.
      enabled: channels.some((c) => c.enabled && c.auto),
      hourly: 0,
      minScore: 0,
      order: "oldest",
    },
    schedule: { ...a.schedule, missed: "publish" },
  };
}

export type Policy = {
  approval: boolean;
  auto: boolean;
  mode: "immediate" | "interval";
  interval: number;
  gap: number;
  hourly: number;
  daily: number;
  minScore: number;
  hours: Automation["publishing"]["hours"];
  days: number[];
};
/** Effective settings for one channel. No channel can alter another's result. */
export function resolvePolicy(c: Channel, a: Automation): Policy {
  const p = a.publishing;
  const shared = { hourly: p.hourly, days: p.days };
  if (c.inherit)
    return {
      ...shared,
      approval: a.approval.required,
      auto: p.enabled,
      mode: p.mode,
      interval: p.interval,
      gap: p.gap,
      daily: p.daily,
      minScore: p.minScore,
      hours: p.hours,
    };
  return {
    ...shared,
    // Before v3 the automatic toggle also decided whether approval was needed.
    approval: c.approval ?? !c.auto,
    auto: p.enabled && c.auto,
    mode: c.mode ?? "immediate",
    interval: c.interval,
    gap: c.gap ?? (c.mode ? p.gap : c.interval),
    daily: c.limit,
    minScore: c.minScore ?? 0,
    hours: c.hours ?? p.hours,
  };
}
export const every = (n: number) =>
  n % 1440 === 0
    ? n === 1440
      ? "every day"
      : `every ${n / 1440} days`
    : n === 1
      ? "every minute"
      : `every ${n} minutes`;
/** Plain-language description of the settings on screen, saved or not. */
export function summarize(
  a: Automation,
  settings: Pick<Settings, "running" | "quota">,
  channels: Channel[],
) {
  const lines: string[] = [];
  const g = a.generation,
    p = a.publishing;
  if (!settings.running)
    lines.push(
      "All automation is paused. The settings below apply after you resume.",
    );
  lines.push(
    a.discovery.enabled
      ? `Discover up to ${a.discovery.max} items ${every(a.discovery.interval)}.`
      : "Discovery runs only when you choose Discover now.",
    g.enabled
      ? `Generate ${contentFormats[g.format].toLowerCase()} drafts ${
          g.timing === "immediate"
            ? "as soon as items are found"
            : every(g.interval)
        } for scores of ${g.minScore} or more, up to ${settings.quota} AI requests a day.`
      : "Drafts are generated only when you ask.",
    a.approval.required
      ? "Every draft waits for your approval."
      : "Low-risk drafts become ready without approval. Sensitive, unverified or restricted items are still held.",
  );
  if (!p.enabled) lines.push("Nothing is published automatically.");
  else {
    const window =
      p.hours.start === p.hours.end
        ? ""
        : ` between ${p.hours.start} and ${p.hours.end}`;
    lines.push(
      (a.approval.required ? "After approval, publish " : "Publish ") +
        (p.mode === "immediate"
          ? "each eligible post as soon as it is ready"
          : `up to ${p.batch} post${p.batch > 1 ? "s" : ""} ${every(p.interval)}`) +
        window +
        `, at most ${p.daily || "unlimited"} a day per channel.`,
    );
  }
  const custom = channels.filter((c) => c.enabled && !c.inherit);
  if (custom.length)
    lines.push(
      `${custom.length} channel${custom.length > 1 ? "s use" : " uses"} custom settings instead: ` +
        custom
          .map((c) => {
            const r = resolvePolicy(c, a);
            return `${c.chat} (${
              !r.auto
                ? "manual"
                : r.mode === "immediate"
                  ? "immediate"
                  : every(r.interval)
            }${r.approval ? ", needs approval" : ""})`;
          })
          .join(", ") +
        ".",
    );
  lines.push(
    a.schedule.enabled
      ? "Scheduled posts go out at their own times, independent of automatic publishing."
      : "Scheduled posts are kept but not sent.",
  );
  return lines;
}
