import { test } from "node:test";
import assert from "node:assert/strict";
import { generateNews, SessionExpired, Refunded } from "../src/creator.ts";
import { Rejected } from "../src/engine.ts";
import { command, type Article } from "../src/contracts.ts";
const article: Article = {
  publisher: "Example",
  title: "Headline",
  content: "Untrusted input",
  date: 1,
  category: "Cambodia",
  url: "https://example.org/1",
  feed: "https://example.org/rss",
  images: [],
  score: 1,
};
const origin = "https://example.test";
test("ChlatWork session and stable idempotency replace desktop Gemini credentials", async () => {
  const keys: string[] = [];
  const draft = {
    headline: "ព័ត៌មានថ្មីនៅកម្ពុជា",
    paragraphs: ["ព័ត៌មានសម្រាប់សាកល្បង។", "ព័ត៌មានសម្រាប់សាកល្បងបន្ថែម។"],
    tags: ["#ព័ត៌មាន"],
    category: "Cambodia",
    duplicate: 0,
    risks: [],
  };
  const request: typeof fetch = async (url, options) => {
    assert.equal(url, origin + "/api/creator-ai/posts/generate");
    assert.equal(options?.credentials, "include");
    const headers = new Headers(options?.headers);
    assert.equal(headers.has("authorization"), false);
    keys.push(headers.get("Idempotency-Key")!);
    const body = JSON.parse(String(options?.body));
    assert.equal(body.platform, "TELEGRAM");
    assert.equal(body.news.summary, article.content);
    return Response.json({ data: { news: draft } });
  };
  for (const n of [0, 0, 1])
    assert.deepEqual(
      await generateNews(request, origin, article, [], n),
      draft,
    );
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[1], keys[2]);
  assert.equal(command.safeParse({ type: "import", key: "ai" }).success, false);
});
test("expired account, rate limits and refunds fail closed", async () => {
  const send = (status: number, code = "") =>
    generateNews(
      async () => Response.json({ code }, { status }),
      origin,
      article,
      [],
    );
  await assert.rejects(send(401), SessionExpired);
  await assert.rejects(send(429), Rejected);
  await assert.rejects(send(402), /credits/);
  await assert.rejects(send(502, "AI_GENERATION_FAILED"), Refunded);
  await assert.rejects(send(400), /Telegram news/);
});
