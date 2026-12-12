import type { StoryContent } from "../../app/lib/our-story";

const MAX_TEXT = 4000;
const MAX_PARAGRAPHS = 20;

export class StoryTextError extends Error {}

function text(value: unknown, path: string) {
  if (typeof value !== "string" || value.length > MAX_TEXT)
    throw new StoryTextError(`${path} must be text up to ${MAX_TEXT} characters`);
  return value;
}

function paragraphs(value: unknown, path: string) {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PARAGRAPHS)
    throw new StoryTextError(`${path} must have 1 to ${MAX_PARAGRAPHS} paragraphs`);
  return value.map((item, index) => text(item, `${path}[${index}]`));
}

function sameLength<T>(value: unknown, base: T[], path: string) {
  if (!Array.isArray(value) || value.length !== base.length)
    throw new StoryTextError(`${path} must keep ${base.length} items`);
  return value as Record<string, unknown>[];
}

function record(value: unknown, path: string) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new StoryTextError(`${path} must be an object`);
  return value as Record<string, unknown>;
}

/**
 * Takes only the wording from an edited draft. Media, ids, flags and the counts the
 * interactive chapters depend on always come from `base`, so the editor can never
 * point the story at a different file or break a chapter's layout.
 */
export function mergeStoryText(base: StoryContent, draft: unknown): StoryContent {
  const input = record(draft, "story");
  const invitation = record(input.invitation, "invitation");
  const ending = record(input.ending, "ending");
  const albums = sameLength(input.albums, base.albums, "albums");
  const memories = sameLength(input.memories, base.memories, "memories");
  const future = sameLength(input.future, base.future, "future");
  const reasons = sameLength(input.reasons, base.reasons, "reasons");
  const letter = input.letter;
  if (!Array.isArray(letter) || letter.length < 1 || letter.length > MAX_PARAGRAPHS)
    throw new StoryTextError(`letter must have 1 to ${MAX_PARAGRAPHS} lines`);

  return {
    ...base,
    invitation: {
      ...base.invitation,
      subtitle: text(invitation.subtitle, "invitation.subtitle"),
      recipient: text(invitation.recipient, "invitation.recipient"),
      message: paragraphs(invitation.message, "invitation.message"),
    },
    beginning: paragraphs(input.beginning, "beginning"),
    memoryIntro: paragraphs(input.memoryIntro, "memoryIntro"),
    albums: base.albums.map((album, index) => {
      const edited = record(albums[index], `albums[${index}]`);
      return {
        ...album,
        title: text(edited.title, `albums[${index}].title`),
        ...(album.message !== undefined && {
          message: text(edited.message, `albums[${index}].message`),
        }),
      };
    }),
    // Photos in a collage album have no wording of their own, so only captioned cards change.
    memories: base.memories.map((memory, index) => {
      const edited = record(memories[index], `memories[${index}]`);
      if (edited.id !== memory.id)
        throw new StoryTextError(`memories[${index}] must stay ${memory.id}`);
      return {
        ...memory,
        ...(memory.title !== undefined && {
          title: text(edited.title, `memories[${index}].title`),
        }),
        ...(memory.caption !== undefined && {
          caption: text(edited.caption, `memories[${index}].caption`),
        }),
      };
    }),
    time: paragraphs(input.time, "time"),
    reasons: reasons.map((reason, index) => text(reason, `reasons[${index}]`)),
    growth: paragraphs(input.growth, "growth"),
    future: base.future.map((_, index) => {
      const edited = record(future[index], `future[${index}]`);
      return {
        title: text(edited.title, `future[${index}].title`),
        promise: text(edited.promise, `future[${index}].promise`),
      };
    }),
    // A recorded voice cue (`at`) stays attached to the line position it was timed for.
    letter: letter.map((line, index) => {
      const at = base.letter[index]?.at;
      const value = text(record(line, `letter[${index}]`).text, `letter[${index}].text`);
      return at === undefined ? { text: value } : { text: value, at };
    }),
    ending: {
      message: paragraphs(ending.message, "ending.message"),
      hidden: text(ending.hidden, "ending.hidden"),
    },
    extraLetter: text(input.extraLetter, "extraLetter"),
  };
}

/** The exact source of `content.ts`, so saving from the editor round-trips cleanly. */
export function serializeStoryContent(content: StoryContent) {
  return [
    "// The story's words can be edited in place: run `npm run dev`, open /our-story",
    "// and use the ✎ editor. Saving there rewrites this file, and hand edits work too.",
    'import type { StoryContent } from "../../app/lib/our-story";',
    "",
    `export const storyContent: StoryContent = ${JSON.stringify(content, null, 2)};`,
    "",
  ].join("\n");
}
