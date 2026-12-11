export type StoryTextTone = "date" | "number" | "quote" | "love";
export type StoryTextChunk = { text: string; tone?: StoryTextTone };

// Phrases worth a gentle highlight. Every match keeps its exact source characters.
const EMPHASIS =
  /«[^»]+»|ថ្ងៃទី\s?[០-៩0-9]+\s?ខែ[^\s។,]+|[0-9០-៩]+\s?ថ្ងៃ|ស្រឡាញ់/gu;
// A chunk may never begin with a dependent vowel, sign or joiner, nor follow a COENG:
// either split would detach a Khmer mark from its base consonant while animating.
const LEADING_MARK = /^[\p{M}‌‍]/u;
const TRAILING_JOINER = /[្‌‍]$/u;

let segmenter: Intl.Segmenter | null | undefined;

function wordSegmenter() {
  if (segmenter === undefined) {
    segmenter =
      typeof Intl !== "undefined" && "Segmenter" in Intl
        ? new Intl.Segmenter("km", { granularity: "word" })
        : null;
  }
  return segmenter;
}

function toneOf(match: string): StoryTextTone {
  if (match.startsWith("«")) return "quote";
  if (match.startsWith("ថ្ងៃទី")) return "date";
  if (match === "ស្រឡាញ់") return "love";
  return "number";
}

function push(chunks: StoryTextChunk[], chunk: StoryTextChunk) {
  if (!chunk.text) return;
  const previous = chunks.at(-1);
  if (
    previous &&
    (LEADING_MARK.test(chunk.text) || TRAILING_JOINER.test(previous.text))
  ) {
    previous.text += chunk.text;
    return;
  }
  chunks.push(chunk);
}

function pushWords(chunks: StoryTextChunk[], text: string) {
  if (!text) return;
  const words = wordSegmenter();
  const segments = words
    ? Array.from(words.segment(text), ({ segment, isWordLike }) => ({
        segment,
        word: isWordLike ?? true,
      }))
    : text.split(/(\s+)/).map((segment) => ({
        segment,
        word: !/^\s*$/.test(segment),
      }));
  for (const { segment, word } of segments) {
    const previous = chunks.at(-1);
    // Spaces and punctuation ride with the word before them to keep the span count low.
    if (!word && previous && !previous.tone) previous.text += segment;
    else push(chunks, { text: segment });
  }
}

/**
 * Splits a sentence into word-sized, grapheme-safe pieces for staggered reveals.
 * Joining the pieces always reproduces the original string exactly.
 */
export function storyTextChunks(text: string): StoryTextChunk[] {
  const chunks: StoryTextChunk[] = [];
  let cursor = 0;
  for (const match of text.matchAll(EMPHASIS)) {
    const start = match.index ?? 0;
    pushWords(chunks, text.slice(cursor, start));
    push(chunks, { text: match[0], tone: toneOf(match[0]) });
    cursor = start + match[0].length;
  }
  pushWords(chunks, text.slice(cursor));
  return chunks;
}

export function storyCalendar(isoDate: string) {
  const [year = 1970, month = 1, day = 1] = isoDate.split("-").map(Number);
  return {
    day,
    // Calendar arithmetic in UTC so the grid never shifts with the visitor's timezone.
    leading: new Date(Date.UTC(year, month - 1, 1)).getUTCDay(),
    days: new Date(Date.UTC(year, month, 0)).getUTCDate(),
  };
}

const KHMER_DIGITS = "០១២៣៤៥៦៧៨៩";

export function toKhmerDigits(value: number) {
  return String(value).replace(/\d/g, (digit) => KHMER_DIGITS[Number(digit)]!);
}
