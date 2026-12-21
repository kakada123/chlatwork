import { setTimeout as delay } from "node:timers/promises";
import { capabilities } from "../api/src/text-to-voice/studio-contract.ts";
import { recording } from "../app/lib/gemini-speech.ts";

export async function generate(
  request,
  spokenText,
  voiceId = "Kore",
  language = "km",
) {
  const voices = Object.values(capabilities.voices).flat();
  if (!voices.includes(voiceId))
    throw new Error("Choose a voice from " + voices.join(", "));
  if (!capabilities.languages.includes(language))
    throw new Error("Choose km or en.");
  if (!spokenText.trim() || Array.from(spokenText).length > 12000)
    throw new Error("Supply 1–12000 characters of spoken text.");

  const { id } = await (
    await request("jobs", {
      mode: "single",
      actors: [
        {
          id: "speaker",
          name: "Narrator",
          gender: "any",
          ageGroup: "adult",
          provider: "gemini",
          voiceId,
          language,
        },
      ],
      segments: [
        {
          id: "line",
          actorId: "speaker",
          sceneId: "1",
          confirmed: true,
          spokenText,
        },
      ],
      dictionary: [],
    })
  ).json();
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error("Invalid Studio job.");
  const path = "jobs/" + id;
  while (true) {
    const status = await (await request(path)).json();
    if (status.state === "running") {
      await delay(2000);
      continue;
    }
    if (status.retryAfterMs != null)
      throw new Error(
        "Studio quota reached. Retry in " +
          Math.ceil(status.retryAfterMs / 1000) +
          " seconds.",
      );
    const result = status.results?.[0];
    if (
      status.state !== "finished" ||
      status.results?.length !== 1 ||
      result?.id !== "line" ||
      result.error ||
      !Number.isSafeInteger(result.bytes) ||
      result.bytes <= 0 ||
      result.bytes % 2
    )
      throw new Error(
        "Studio did not finish the narration. Check the job in Studio.",
      );
    const audio = await (await request(path + "/audio")).blob();
    // The API appends the unprocessed backup after the selected take.
    if (audio.size !== result.bytes + result.backupBytes)
      throw new Error("Incomplete Studio audio.");
    return recording([audio.slice(0, result.bytes)], 0);
  }
}
