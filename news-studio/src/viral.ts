import type {
  Article,
  Automation,
  Category,
  Draft,
  Factor,
  Metrics,
  Viral,
} from "./contracts.ts";

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
// Logarithmic because reach spans several orders of magnitude.
const scale = (n: number, full: number) =>
  clamp((100 * Math.log10(1 + Math.max(0, n))) / Math.log10(1 + full));

/** Weighted platform counts. Null when the platform reported nothing. */
export function interactions(m?: Metrics) {
  if (!m) return null;
  const values = [
    m.views === undefined ? undefined : m.views / 100,
    m.likes,
    m.comments === undefined ? undefined : m.comments * 2,
    m.shares === undefined ? undefined : m.shares * 3,
    m.traffic === undefined ? undefined : m.traffic / 10,
  ].filter((n) => n !== undefined);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}
// Starting estimates until the AI has read the item: share, comment, emotion, value.
const priors: Partial<Record<Category, [number, number, number, number]>> = {
  Viral: [75, 65, 70, 55],
  Funny: [75, 60, 75, 75],
  Entertainment: [65, 60, 60, 70],
  Facts: [70, 50, 50, 80],
  Strange: [75, 65, 70, 65],
  Horror: [65, 60, 80, 65],
  Relationships: [60, 75, 75, 55],
  Education: [60, 45, 35, 85],
  "Science & History": [55, 45, 45, 80],
  "Cambodian Trends": [75, 70, 60, 60],
};
export function evaluate(
  a: Article,
  weights: Automation["weights"],
  context: {
    trend?: number;
    estimates?: Draft["estimates"];
    now?: number;
  } = {},
): Viral {
  const now = context.now ?? Date.now();
  const age = Math.max(0, (now - a.date) / 3600000);
  const parts: Viral["parts"] = {};
  const count = interactions(a.metrics);
  if (count !== null)
    parts.engagement = { value: scale(count, 10000), basis: "measured" };
  // Prefer observed growth, then the lifetime average. Never invent a trend.
  const rate =
    a.rate ?? (count !== null && a.date ? count / Math.max(1, age) : undefined);
  const speed = [
    rate === undefined ? undefined : scale(rate, 1000),
    context.trend === undefined ? undefined : scale(context.trend, 20000),
    a.others?.length ? clamp(35 + 20 * a.others.length) : undefined,
  ].filter((n) => n !== undefined);
  if (speed.length)
    parts.velocity = { value: Math.max(...speed), basis: "measured" };
  parts.freshness = {
    value: a.date ? clamp(100 * Math.exp(-age / 24)) : 0,
    basis: "measured",
  };
  const text = a.title + " " + a.content;
  parts.cambodia = {
    value: /[\u1780-\u17ff]|cambodia|khmer|phnom penh|angkor|siem reap/i.test(
      text,
    )
      ? 100
      : ["Cambodia", "Cambodian Trends"].includes(a.category)
        ? 85
        : 35,
    basis: "rule",
  };
  const prior = priors[a.category] || [45, 45, 40, 50];
  for (const [i, name] of (
    ["share", "comment", "emotion", "value"] as const
  ).entries())
    parts[name] = context.estimates
      ? { value: clamp(context.estimates[name]), basis: "ai" }
      : { value: prior[i], basis: "rule" };
  parts.originality = {
    value: clamp(90 - 20 * (a.others?.length || 0)),
    basis: "rule",
  };
  // Missing measurements are left out instead of being scored as zero.
  let total = 0,
    weight = 0;
  for (const [name, part] of Object.entries(parts)) {
    const w = weights[name as Factor];
    total += part.value * w;
    weight += w;
  }
  return { score: weight ? clamp(total / weight) : 0, parts };
}
