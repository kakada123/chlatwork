// Finds speakers, scenes and directions in a pasted script without a request and without rewriting:
// every spoken line is an exact slice of what was pasted, and whatever is left out is reported.
import { voiceCharacters, type VoiceCharacter } from "../voice-characters.ts";

export interface ParsedLine { speaker: string; text: string; emotion: string; delivery: string }
export interface ParsedScene { chapter: string; title: string; lines: ParsedLine[] }
export interface ParsedScript {
  scenes: ParsedScene[];
  speakers: { name: string; lines: number }[];
  /** Headings aside, everything that will not be spoken. */
  skipped: string[];
}

const digits = "\\d០-៩";
const chapterHeading = new RegExp(`^(?:ជំពូក|ភាគ|chapter|episode)(?=[\\s${digits}]|ទី|$)`, "iu");
const sceneHeading = new RegExp(`^(?:(?:ឈុត|scene)(?=[\\s${digits}]|ទី|$)|(?:INT|EXT)\\.)`, "iu");
// A label is short, holds no sentence punctuation and is not a time or a web address.
const label = new RegExp(`^([\\p{L}\\p{N}][^៖:។!?«»"“”\\n]{0,39}?)\\s*[៖:](?![${digits}/])\\s*`, "u");
// "He said:" introduces a quotation inside narration. It does not name a speaker.
const quoteIntro = /(?:ថា|said|says|asked|replied)$/iu;
const soundLabel = /^(?:sfx|sound|music|fx|សំឡេង|តន្ត្រី|សូរសំឡេង)$/iu;
const brackets = /\([^()]*\)|\[[^\[\]]*\]|（[^（）]*）|【[^【】]*】/gu;

const cues: readonly [RegExp, string][] = [
  [/whisper|ខ្សឹប/iu, "whispering"],
  [/terrif|panic|រន្ធត់|ស្រែក/iu, "terrified"],
  [/afraid|scared|fear|ភ័យ|ខ្លាច/iu, "afraid"],
  [/nervous|worr|ព្រួយ|បារម្ភ/iu, "nervous"],
  [/angry|angrily|furious|ខឹង/iu, "angry"],
  [/sad|cry|យំ|សោក|កើតទុក្ខ/iu, "sad"],
  [/excite|រំភើប/iu, "excited"],
  [/happy|happily|laugh|smil|សើច|រីករាយ|សប្បាយ|ញញឹម/iu, "happy"],
  [/myster|អាថ៌កំបាំង/iu, "mysterious"],
  [/serious|stern|ម៉ឺងម៉ាត់/iu, "serious"],
  [/calm|ស្ងប់/iu, "calm"],
];
export const cueEmotion = (cue: string) => cues.find(([pattern]) => pattern.test(cue))?.[1] ?? "";
export const narratorFor = (text: string) => (/[\u1780-\u17ff]/u.test(text) ? "អ្នកនិទាន" : "Narrator");

export function parseScript(source: string): ParsedScript {
  const scenes: ParsedScene[] = [];
  const skipped: string[] = [];
  const narrator = narratorFor(source);
  let chapter = "";
  let speaker = "";
  let scene: ParsedScene | undefined;
  const open = (title: string) => {
    scene = { chapter, title, lines: [] };
    scenes.push(scene);
    return scene;
  };
  for (const row of source.split(/\r?\n/)) {
    const line = row.replace(/^\s*(?:[-–—•]\s+)?/u, "").trimEnd();
    if (!line.trim()) {
      // After a blank line, unlabelled text belongs to the narrator and not to whoever spoke last.
      speaker = "";
      continue;
    }
    const plain = line.replace(/^#{1,6}\s*|\*\*/gu, "").trim();
    if (chapterHeading.test(plain) && plain.length <= 120) {
      chapter = plain;
      scene = undefined;
      speaker = "";
      continue;
    }
    if ((sceneHeading.test(plain) || /^#{1,6}\s/u.test(line)) && plain.length <= 120) {
      open(plain);
      speaker = "";
      continue;
    }
    let spoken = line.replace(/^\*\*([^*]+?)\*\*/u, "$1");
    let delivery = "";
    // A direction may stand between the name and the colon: "ពូសៅ (ខ្សឹប): ..."
    const cued = spoken.match(/^([^()（）\[\]៖:]{1,40}?)\s*[(（\[]([^()（）\[\]]*)[)）\]]\s*(?=[៖:])/u);
    if (cued && label.test(cued[1] + ": ")) {
      delivery = cued[2]!.trim();
      spoken = cued[1] + spoken.slice(cued[0].length);
    }
    const named = spoken.match(label);
    const name = named?.[1]!.trim() ?? "";
    if (named && soundLabel.test(name)) {
      skipped.push(line.trim());
      continue;
    }
    if (named && !quoteIntro.test(name)) {
      speaker = name;
      spoken = spoken.slice(named[0].length);
    }
    const directions = delivery ? [delivery] : [];
    // Text on both sides of a direction stays as written. It becomes separate lines, never a joined one.
    const parts: string[] = [];
    let at = 0;
    for (const match of spoken.matchAll(brackets)) {
      parts.push(spoken.slice(at, match.index));
      const cue = match[0].slice(1, -1).trim();
      if (cue) directions.push(cue);
      at = match.index + match[0].length;
    }
    parts.push(spoken.slice(at));
    const speech = parts.map((part) => part.trim()).filter((part) => /[\p{L}\p{N}]/u.test(part));
    if (!speech.length) {
      if (line.trim()) skipped.push(line.trim());
      continue;
    }
    const target = scene ?? open("");
    const cue = directions.join(", ").slice(0, 300);
    for (const text of speech)
      target.lines.push({ speaker: speaker || narrator, text, emotion: cueEmotion(cue), delivery: cue });
  }
  const spokenScenes = scenes.filter((entry) => entry.lines.length);
  const counts = new Map<string, number>();
  for (const { lines } of spokenScenes)
    for (const line of lines) counts.set(line.speaker, (counts.get(line.speaker) ?? 0) + 1);
  return {
    scenes: spokenScenes,
    speakers: Array.from(counts, ([name, lines]) => ({ name, lines })),
    skipped,
  };
}

// Khmer names usually carry kinship, which says more about age and gender than anything else in a script.
const roles: readonly [RegExp, readonly string[]][] = [
  [/និទាន|narrat|ពិធីករ(?!ិនី)|host/iu, ["sokha", "rotha", "piseth"]],
  [/ពិធីការិនី/iu, ["sreyleak", "sophea"]],
  [/^(?:យាយ|ជីដូន)|grandm/iu, ["yeay-phal"]],
  [/^(?:លោកតា|តា(?=[\s\u1780-\u17a2]|$)|ជីតា)|grandf|old man/iu, ["ta-sao"]],
  [/^(?:អ្នកគ្រូ)|teacher|ម៉ាក់|ម្ដាយ|ម្តាយ|mother|\bmom/iu, ["dana", "sophea"]],
  [/^(?:លោកគ្រូ|គ្រូ|គ្រូពេទ្យ)|doctor|ប៉ា|ឪពុក|father|\bdad/iu, ["vuthy", "piseth"]],
  [/^(?:ពូ|អ៊ំ|លោក)|uncle|guard|landlord/iu, ["pu-jorm", "pu-jek", "piseth"]],
  [/^(?:មីង|អ៊ី)|aunt/iu, ["ming-tha", "sophea"]],
  [/ក្មេងស្រី|កូនស្រី|little girl|\bgirl/iu, ["mimi"]],
  [/ក្មេង|កូន|child|\bboy|\bkid/iu, ["tuy", "mimi"]],
  [/ខ្មោច|ព្រាយ|ghost|spirit/iu, ["chantha", "pu-jorm"]],
  [/ស្រី|នាង|បុប្ផា|woman|lady/iu, ["nita", "sreyleak", "bopha"]],
  [/តួឯក|អ្នកលេង|player|hero|បុរស/iu, ["rotha", "vichet"]],
];

/** One suggestion per speaker. A character, then a base voice, is repeated only when none is left. */
export function suggestCharacters(
  speakers: readonly string[],
  characters: readonly VoiceCharacter[] = voiceCharacters,
) {
  const used = new Set<string>();
  const voices = new Set<string>();
  const picks = new Map<string, string>();
  const take = (speaker: string, character: VoiceCharacter) => {
    picks.set(speaker, character.id);
    used.add(character.id);
    voices.add(character.preset.voiceId);
  };
  const byId = (id: string) => characters.find((character) => character.id === id);
  // Exact names first, so a guess for one speaker cannot take another speaker's own character.
  for (const speaker of speakers) {
    const own = characters.find((c) => c.name.some((name) => name.toLowerCase() === speaker.trim().toLowerCase()));
    if (own && !used.has(own.id)) take(speaker, own);
  }
  for (const speaker of speakers) {
    if (picks.has(speaker)) continue;
    const ids = roles.find(([pattern]) => pattern.test(speaker.trim()))?.[1] ?? [];
    const fitting = ids.map(byId).filter((character) => character && !used.has(character.id));
    // Two speakers on one base voice sound alike, so an unused voice matters more than the closest role.
    const match = fitting.find((character) => !voices.has(character!.preset.voiceId)) ?? fitting[0];
    if (match) take(speaker, match);
  }
  for (const speaker of speakers) {
    if (picks.has(speaker)) continue;
    const free = characters.filter((character) => !used.has(character.id));
    const next = free.find((c) => !voices.has(c.preset.voiceId)) ?? free[0] ?? characters[picks.size % characters.length];
    if (next) take(speaker, next);
  }
  return picks;
}
