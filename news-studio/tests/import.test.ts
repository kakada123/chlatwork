import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBotToken } from "../src/import-value.ts";

test("Telegram import remains separate from Gemini", () => {
  const token = "123456789:" + "a".repeat(32);
  assert.equal(parseBotToken("TELEGRAM_BOT_TOKEN=" + token).value, token);
  assert.ok(parseBotToken("b".repeat(39)).error);
});
