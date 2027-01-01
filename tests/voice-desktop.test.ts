import test from "node:test";
import assert from "node:assert/strict";
import { generate } from "../voice-desktop/generate.mjs";

const id = "a".repeat(64);
const transcript = "  សួស្តី\nHello!  ";
test("desktop preserves speech and exports only the selected 24 kHz take", async () => {
  const paths: string[] = [];
  const wav = await generate(
    async (path: string, body?: any) => {
      paths.push(path);
      if (body) {
        assert.equal(body.segments[0].spokenText, transcript);
        assert.equal(body.actors[0].voiceId, "Puck");
        assert.equal(body.actors[0].language, "en");
        return Response.json({ id });
      }
      if (path.endsWith("/audio"))
        return new Response(new Uint8Array([1, 2, 3, 4]));
      return Response.json({
        state: "finished",
        results: [{ id: "line", bytes: 2, backupBytes: 2 }],
      });
    },
    transcript,
    "Puck",
    "en",
  );
  assert.deepEqual(paths, ["jobs", "jobs/" + id, "jobs/" + id + "/audio"]);
  const data = Buffer.from(await wav.arrayBuffer());
  assert.equal(data.readUInt32LE(24), 24000);
  assert.deepEqual([...data.subarray(44)], [1, 2]);
});

test("desktop rejects invalid inputs before submitting a job", async () => {
  const unexpected = () => assert.fail("unexpected request");
  await assert.rejects(generate(unexpected, " "), /characters/);
  await assert.rejects(generate(unexpected, transcript, "Other"), /voice/);
  await assert.rejects(
    generate(unexpected, transcript, "Kore", "fr"),
    /km or en/,
  );
});

test("desktop fails closed on quota or missing audio", async () => {
  const job = () => Response.json({ id });
  await assert.rejects(
    generate(
      (path: string) =>
        path === "jobs"
          ? job()
          : Response.json({ state: "finished", retryAfterMs: 5000 }),
      transcript,
    ),
    /5 seconds/,
  );
  await assert.rejects(
    generate(
      (path: string) =>
        path === "jobs"
          ? job()
          : path.endsWith("/audio")
            ? new Response()
            : Response.json({
                state: "finished",
                results: [{ id: "line", bytes: 2, backupBytes: 0 }],
              }),
      transcript,
    ),
    /Incomplete/,
  );
});

test("desktop window opens the studio-only page, not the site's tool page", async () => {
  const { readFile } = await import("node:fs/promises");
  const shell = await readFile("voice-desktop/main.mjs", "utf8");
  assert.match(shell, /loadURL\(origin \+ "\/desktop\/voice"\)/);
  const page = await readFile("app/pages/desktop/voice.vue", "utf8");
  // No layout means no site header, navigation or footer; blankCanvas keeps ads and banners out.
  assert.match(page, /definePageMeta\(\{[^}]*layout: false[^}]*blankCanvas: true/);
  assert.match(page, /<VoiceStudio v-if="user"/);
  assert.match(page, /<AuthSocialAuthButtons/);
});
