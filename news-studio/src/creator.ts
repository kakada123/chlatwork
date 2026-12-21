import { createHash } from "node:crypto";
import { type Article, type Story, draft } from "./contracts.ts";
import { Notice, Rejected } from "./engine.ts";

export async function generateNews(
  request: typeof fetch,
  origin: string,
  a: Article,
  related: Story[],
  revision = 0,
) {
  const body = JSON.stringify({
    platform: "TELEGRAM",
    tone: "PROFESSIONAL",
    language: "KHMER",
    topic: a.title,
    news: {
      publisher: a.publisher,
      summary: a.content,
      related: related.map((s) => ({
        id: s.id,
        title: s.title,
        content: s.content.slice(0, 250),
      })),
    },
  });
  // Reuse the reservation on ambiguous network failures. Only a confirmed refund permits a fresh attempt.
  const key =
    "news:" +
    createHash("sha256")
      .update(JSON.stringify([a.url, revision, body]))
      .digest("hex");
  const response = await request(origin + "/api/creator-ai/posts/generate", {
    method: "POST",
    credentials: "include",
    redirect: "error",
    signal: AbortSignal.timeout(90000),
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body,
  });
  const result = await response.json().catch(() => null);
  if (response.status === 401)
    throw new SessionExpired("Sign in to ChlatWork again.");
  if (result?.code === "INSUFFICIENT_AI_CREDITS" || response.status === 402)
    throw new Notice("Insufficient ChlatWork Creator credits.");
  if (result?.code === "AI_GENERATION_FAILED")
    throw new Refunded(
      "Creator generation failed. Credits refunded. Retry manually.",
    );
  if (response.status === 429 || result?.code === "AI_REQUEST_IN_PROGRESS")
    throw new Rejected(Number(response.headers.get("retry-after")) || 900);
  if (response.status === 400 || response.status === 404)
    throw new Notice("Check that the ChlatWork API supports Telegram news.");
  if (!response.ok)
    throw new Notice("ChlatWork Creator unavailable. Check access and quotas.");
  return draft.parse(result?.data?.news);
}
export class SessionExpired extends Notice {}
export class Refunded extends Notice {}

export async function creatorTelegram(
  request: typeof fetch,
  origin: string,
  chat: string,
  post?: { text: string; media: string[] },
) {
  const form = new FormData();
  form.set("chat", chat);
  if (post) {
    form.set("text", post.text);
    for (const [i, data] of post.media.entries())
      form.append(
        "photos",
        new Blob([Buffer.from(data.split(",")[1], "base64")], {
          type: "image/jpeg",
        }),
        i + ".jpg",
      );
  }
  const response = await request(
    origin + "/api/creator-ai/telegram/" + (post ? "publish" : "check"),
    {
      method: "POST",
      redirect: "error",
      credentials: "include",
      signal: AbortSignal.timeout(95000),
      headers: post
        ? { Origin: origin }
        : { Origin: origin, "Content-Type": "application/json" },
      body: post ? form : JSON.stringify({ chat }),
    },
  );
  const result = await response.json().catch(() => null);
  if (response.status === 401)
    throw new SessionExpired("Sign in to ChlatWork again.");
  if (response.status === 403)
    throw new Notice(
      "Check Creator approval and Post Messages permission for both your linked Telegram account and the bot.",
    );
  if (response.status === 429)
    throw new Rejected(Number(result?.retryAfter) || 60);
  if (response.status >= 400 && response.status < 500)
    throw new Notice("Check channel, post size and backend version.");
  if (!response.ok) throw Error("Unknown Telegram delivery");
  if (
    !post &&
    typeof result?.channelId === "string" &&
    /^-100\d{6,16}$/.test(result.channelId)
  )
    return result.channelId as string;
  if (
    post &&
    typeof result?.receipt === "string" &&
    /^\d+(,\d+)*$/.test(result.receipt)
  )
    return result.receipt as string;
  throw Error("Missing Telegram result");
}
