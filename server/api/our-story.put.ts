import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createError, defineEventHandler, readBody } from "h3";
import { storyContent } from "../our-story/content";
import {
  StoryTextError,
  mergeStoryText,
  serializeStoryContent,
} from "../our-story/story-text";

// Saved content outlives the module cache until Nitro reloads the edited file.
let current = storyContent;

/**
 * Local-only: lets the story editor on /our-story write its wording back to
 * `server/our-story/content.ts`. Production builds answer 404 and never write files.
 */
export default defineEventHandler(async (event) => {
  if (!import.meta.dev)
    throw createError({ statusCode: 404, statusMessage: "Not found" });

  let next;
  try {
    next = mergeStoryText(current, await readBody(event));
  } catch (error) {
    if (!(error instanceof StoryTextError)) throw error;
    throw createError({ statusCode: 400, statusMessage: error.message });
  }

  await writeFile(
    resolve(process.cwd(), "server/our-story/content.ts"),
    serializeStoryContent(next),
    "utf8",
  );
  current = next;
  return next;
});
