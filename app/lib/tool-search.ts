import type { ToolDef } from "~/lib/tool-registry";

type SearchableTool = Pick<
  ToolDef,
  "key" | "name" | "route" | "category" | "description"
>;

/** Anything search can open. Names rank above keywords; keywords never appear on screen. */
export type SearchDocument = {
  key: string;
  names: readonly string[];
  keywords: readonly string[];
  /** Small tie-breaker, for example so an app outranks a tool of equal relevance. */
  boost?: number;
};

/** Extra words people type, in both languages, so either works whatever language is on screen. */
export const TOOL_SEARCH_ALIASES: Record<string, string[]> = {
  "khmer-calendar": ["ប្រតិទិនខ្មែរ", "ចន្ទគតិ", "ថ្ងៃសីល", "ថ្ងៃបុណ្យ", "ថ្ងៃឈប់សម្រាក", "ឆ្នាំខ្មែរ", "Cambodia holidays", "Khmer lunar calendar", "public holidays"],
  "youtube-downloader": ["ទាញយកវីដេអូ", "youtube video", "download mp4", "save video"],
  "chlatwork-link": ["តំណភ្ជាប់", "link in bio", "bio link", "profile page"],
  "payback-calculator": ["ចែកលុយ", "គណនាចែកលុយ", "split bill", "split expense", "group expense", "jek luy", "jekluy"],
  "image-compress": ["បង្រួមរូបភាព", "បង្រួមរូបថត", "compress image", "compress photo", "reduce image size", "image optimizer", "resize kb"],
  "image-to-pdf": ["រូបភាពទៅ PDF", "jpg to pdf", "png to pdf", "photo to pdf"],
  "pdf-to-jpg": ["PDF ទៅរូបភាព", "pdf to image", "pdf to png", "pdf to photo"],
  "merge-pdf": ["បញ្ចូល PDF", "ភ្ជាប់ PDF", "combine pdf", "join pdf"],
  "split-pdf": ["បំបែក PDF", "separate pdf", "extract pages"],
  "remove-pdf-pages": ["លុបទំព័រ PDF", "delete pdf pages"],
  "reorder-pdf-pages": ["តម្រៀបទំព័រ PDF", "sort pdf pages", "arrange pages"],
  "html-to-pdf": ["HTML ទៅ PDF", "web page to pdf"],
  "invoice-to-pdf": ["វិក្កយបត្រ", "invoice generator", "receipt", "bill"],
  qr: ["បង្កើត QR", "qr code", "qrcode", "menu qr", "telegram qr"],
  "scan-qr": ["ស្កេន QR", "scan qr", "scan code", "qr scanner", "read qr", "decode qr"],
  "wifi-qr": ["វ៉ាយហ្វាយ", "wifi qr", "wifi qr code", "wifi password", "wireless qr"],
  "text-to-voice": ["អត្ថបទទៅជាសំឡេង", "សំឡេង", "text to speech", "tts", "khmer voice", "english voice", "read aloud"],
  "khmer-unicode-fixer": ["កែអក្សរខ្មែរ", "អក្សរខ្មែរ", "khmer unicode", "fix khmer text", "clean khmer", "khmer copy paste"],
  calculator: ["គណនាកាលបរិច្ឆេទ", "គណនាថ្ងៃ", "date calculator", "date time converter", "days between", "age", "quick math"],
  stopwatch: ["នាឡិកាវាស់ពេល", "timer", "lap time"],
  barcode: ["បង្កើត Barcode", "បាកូដ", "bar code", "product code", "ean", "upc"],
  "scan-barcode": ["ស្កេន Barcode", "ស្កេនបាកូដ", "scan barcode", "barcode scanner", "read barcode", "decode barcode"],
  "expense-tracker": ["ចំណាយ", "តាមដានចំណាយ", "ថវិកា", "លុយ", "budget tracker", "spending tracker", "money"],
  "lucky-draw": ["ចាប់ឆ្នោត", "រង្វាន់", "random winner", "raffle", "giveaway", "wheel"],
  "room-13": ["room13", "the last tenant", "horror game", "ហ្គេមភ័យរន្ធត់", "បន្ទប់លេខ១៣"],
  "kla-klok": ["ខ្លាឃ្លោក", "ហ្គេម", "khla khlok", "klah klok", "dice game", "games"],
  "json-formatter": ["រៀបចំ JSON", "json validator", "pretty json", "minify json"],
  "jwt-decoder": ["បកស្រាយ JWT", "decode token", "jwt parser", "bearer token"],
  base64: ["បម្លែង Base64", "base64 encode", "base64 decode", "file base64"],
  "url-encoder": ["បម្លែង URL", "url decode", "query string", "percent encode"],
  "regex-tester": ["សាកល្បង Regex", "regular expression", "regex match"],
  "uuid-generator": ["បង្កើត UUID", "guid", "unique id"],
  "unix-timestamp": ["បម្លែង Timestamp", "epoch time", "date converter", "time converter"],
  "cron-explainer": ["ពន្យល់ Cron", "cron parser", "schedule expression"],
  "hash-generator": ["បង្កើត Hash", "sha256", "md5", "checksum"],
  "password-generator": ["ពាក្យសម្ងាត់", "strong password", "random password", "passcode"],
};

const ZERO_WIDTH = /[\u200b-\u200d\u2060\ufeff]/g;
const KHMER = /[\u1780-\u17ff]/;

/**
 * Khmer vowels, subscripts and signs are combining marks (\p{M}). They carry meaning, so only the Latin
 * accents in U+0300–036F are removed. Khmer text also contains invisible word breaks that nobody types.
 */
export function normalizeSearchText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(ZERO_WIDTH, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

export function searchTextMatches(searchText: string, query: string) {
  const normalizedQuery = normalizeSearchText(query);

  if (!normalizedQuery) {
    return true;
  }

  const normalizedSearchText = normalizeSearchText(searchText);
  const queryTokens = normalizedQuery.split(" ");
  const compactQuery = normalizedQuery.replace(/\s+/g, "");
  const compactSearchText = normalizedSearchText.replace(/\s+/g, "");

  return (
    normalizedSearchText.includes(normalizedQuery) ||
    compactSearchText.includes(compactQuery) ||
    queryTokens.every(
      (token) =>
        normalizedSearchText.includes(token) ||
        compactSearchText.includes(token),
    )
  );
}

function getToolSearchText(tool: SearchableTool) {
  // Users search with natural names like "wifi qr" or "jpg to pdf", not only exact registry labels.
  return [
    tool.name,
    tool.description,
    tool.category,
    tool.key,
    tool.route,
    ...(TOOL_SEARCH_ALIASES[tool.key] ?? []),
  ].join(" ");
}

export function filterTools<T extends SearchableTool>(
  tools: T[],
  query: string,
) {
  const normalizedQuery = normalizeSearchText(query);

  if (!normalizedQuery) {
    return tools;
  }

  const matches = tools.filter((tool) =>
    searchTextMatches(getToolSearchText(tool), query),
  );
  if (matches.length) return matches;

  // Nothing contains the words as typed, so allow for a misspelling.
  const byKey = new Map(tools.map((tool) => [tool.key, tool]));
  return rankSearch(tools.map((tool) => ({
    key: tool.key,
    names: [tool.name],
    keywords: [tool.key, ...(TOOL_SEARCH_ALIASES[tool.key] ?? [])],
  })), query).map(({ key }) => byKey.get(key)!);
}

/** Damerau–Levenshtein distance, or max + 1 as soon as the words cannot be close enough. */
function editDistance(left: string, right: string, max: number) {
  if (Math.abs(left.length - right.length) > max) return max + 1;
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      const changed = left[row - 1] === right[column - 1] ? 0 : 1;
      let cost = Math.min(previous[column]! + 1, current[column - 1]! + 1, previous[column - 1]! + changed);
      if (row > 1 && column > 1 && left[row - 1] === right[column - 2] && left[row - 2] === right[column - 1]) {
        cost = Math.min(cost, beforePrevious[column - 2]! + 1);
      }
      current.push(cost);
    }
    beforePrevious = previous;
    previous = current;
  }
  return previous[right.length]!;
}

type PreparedDocument = { names: string[]; nameWords: string[]; keywords: string[]; words: string[] };

function prepareDocument(document: SearchDocument): PreparedDocument {
  const names = document.names.map(normalizeSearchText).filter(Boolean);
  const keywords = [document.key, ...document.keywords].map(normalizeSearchText).filter(Boolean);
  const nameWords = names.flatMap((name) => name.split(" "));
  return { names, nameWords, keywords, words: [...new Set([...nameWords, ...keywords.flatMap((word) => word.split(" "))])] };
}

function scoreToken(token: string, document: PreparedDocument) {
  const khmer = KHMER.test(token);
  if (document.names.includes(token)) return 100;
  if (document.names.some((name) => name.startsWith(token))) return 80;
  if (document.nameWords.some((word) => word.startsWith(token))) return 70;
  // Khmer is written without spaces, so a word inside a name is as good as a separate word.
  if (khmer && document.names.some((name) => name.includes(token))) return 65;
  if (document.words.includes(token) || document.keywords.includes(token)) return 55;
  if (document.words.some((word) => word.startsWith(token))) return 45;
  if (token.length > 2 && document.keywords.some((keyword) => keyword.includes(token))) return 25;
  if (khmer || token.length < 3) return 0;

  const max = token.length > 7 ? 2 : 1;
  const closest = (words: string[]) => {
    let best = max + 1;
    for (const word of words) {
      if (word[0] !== token[0]) continue;
      best = Math.min(best, editDistance(token, word, max));
      // Someone may still be typing a longer word.
      if (token.length > 4) best = Math.min(best, editDistance(token, word.slice(0, token.length), max));
    }
    return best <= max ? 18 - best * 4 : 0;
  };
  const inName = closest(document.nameWords);
  return inName ? inName + 5 : closest(document.words);
}

/** Rank by how well the words match, then by how recently the person used the item. */
export function rankSearch<T extends SearchDocument>(
  documents: readonly T[],
  query: string,
  { recentKeys = [], limit = 8 }: { recentKeys?: readonly string[]; limit?: number } = {},
): T[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  const tokens = normalized.split(" ");
  const joined = tokens.join("");

  const ranked = documents.map((document) => {
    const prepared = prepareDocument(document);
    const scores = tokens.map((token) => scoreToken(token, prepared));
    let score = scores.every(Boolean) ? scores.reduce((sum, value) => sum + value, 0) / scores.length : 0;
    if (tokens.length > 1) {
      if (prepared.names.includes(normalized)) score = 100;
      else if ([...prepared.names, ...prepared.keywords].some((text) => text.replaceAll(" ", "") === joined)) score = Math.max(score, 90);
    }
    if (!score) return { document, score };
    const recency = recentKeys.indexOf(document.key);
    return { document, score: score + (document.boost ?? 0) + (recency < 0 ? 0 : Math.max(0, 5 - recency)) };
  }).filter(({ score }) => score > 0).sort((left, right) => right.score - left.score);

  // Once there is a real match, near-misspellings are only noise.
  const strong = (ranked[0]?.score ?? 0) >= 30;
  return ranked.filter(({ score }) => !strong || score >= 25).slice(0, limit).map(({ document }) => document);
}
