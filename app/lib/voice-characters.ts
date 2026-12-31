// ChlatWork Original Characters: the single registry of character presets for Gemini AI and Voice Studio.
// A character is an acting preset layered on one of Gemini's base voices. It is never a new provider voice,
// so characters that share a voiceId share its timbre and differ only in direction, speed and pitch.
import {
  capabilities,
  type VoiceActor,
} from "../../api/src/text-to-voice/studio-contract.ts";

export type Localized = readonly [en: string, km: string];

/** Everything a character decides about the audio. The actor's id and name stay with the project. */
export type VoicePreset = Readonly<Omit<VoiceActor, "id" | "name">>;

export const characterCategories = {
  comedy: ["Comedy", "កំប្លែង"],
  horror: ["Horror", "រឿងខ្មោច"],
  education: ["Education", "អប់រំ"],
  narration: ["Narration", "និទាន និងព័ត៌មាន"],
  podcast: ["Podcast", "ផតខាស្ត"],
  advertisement: ["Advertisement", "ផ្សាយពាណិជ្ជកម្ម"],
} as const satisfies Record<string, Localized>;

export type CharacterCategory = keyof typeof characterCategories;

export interface VoiceCharacter {
  readonly id: string;
  readonly name: Localized;
  /** One emoji for originals, the first letter of the name for a user's own characters. */
  readonly avatar: string;
  readonly personality: Localized;
  readonly category: CharacterCategory;
  readonly tags: readonly Localized[];
  /** A short Khmer line in character, spoken when previewing. */
  readonly sample: string;
  /**
   * A reviewed recording under public/, served instead of asking Gemini.
   * Set it only after a native listener approves the take, because direction is approximate.
   */
  readonly preview?: string;
  readonly preset: VoicePreset;
  readonly custom?: true;
}

const preset = (
  voice: Pick<VoicePreset, "gender" | "voiceId"> & Partial<VoicePreset>,
): VoicePreset => ({
  ageGroup: "adult",
  provider: "gemini",
  language: "km",
  accent: "",
  texture: "",
  tone: "",
  speed: 1,
  pitch: 0,
  defaultEmotion: "natural",
  speakingStyle: "casual conversation",
  instructions: "",
  ...voice,
});

export const voiceCharacters: readonly VoiceCharacter[] = [
  {
    id: "sokha",
    name: ["Sokha", "សុខា"],
    avatar: "🎙️",
    personality: ["Warm, trusted documentary narrator", "អ្នកនិទានឯកសារ កក់ក្ដៅ គួរឱ្យទុកចិត្ត"],
    category: "narration",
    tags: [["documentary", "ឯកសារ"], ["calm", "ស្ងប់"]],
    sample: "សួស្តី ខ្ញុំសុខា។ ថ្ងៃនេះ ខ្ញុំនឹងនាំអ្នកទៅស្គាល់រឿងរ៉ាវដ៏គួរឱ្យចាប់អារម្មណ៍មួយ។",
    preset: preset({
      gender: "male",
      voiceId: "Charon",
      defaultEmotion: "calm",
      speakingStyle: "professional narration",
      tone: "Warm and trustworthy",
      texture: "Smooth and resonant",
      instructions: "Measured documentary pacing. Let each key fact land before moving on.",
    }),
  },
  {
    id: "rotha",
    name: ["Rotha", "រដ្ឋា"],
    avatar: "🎧",
    personality: ["Easygoing podcast host who talks like a friend", "ពិធីករផតខាស្ត និយាយស្រួលស្ដាប់ដូចមិត្ត"],
    category: "podcast",
    tags: [["host", "ពិធីករ"], ["friendly", "រួសរាយ"]],
    sample: "សួស្តីបងប្អូន! ខ្ញុំរដ្ឋា។ ថ្ងៃនេះ យើងមកជជែកគ្នាលេងពីរឿងជីវិតបន្តិច។",
    preset: preset({
      gender: "male",
      voiceId: "Puck",
      ageGroup: "young adult",
      defaultEmotion: "happy",
      speakingStyle: "podcast",
      tone: "Relaxed and curious",
      instructions: "Talk to one listener. Keep it loose, with small natural reactions.",
    }),
  },
  {
    id: "pu-jek",
    name: ["Pu Jek", "ពូជេក"],
    avatar: "🤣",
    personality: ["Cheeky uncle who cannot resist a joke", "ពូកំប្លែង ចូលចិត្តនិយាយលេងសើច"],
    category: "comedy",
    tags: [["funny", "កំប្លែង"], ["uncle", "ពូ"]],
    sample: "អូយ! ពូជេកមកដល់ហើយ។ អ្នកណាមិនសើច ពូមិនឱ្យទៅផ្ទះទេណា!",
    preset: preset({
      gender: "male",
      voiceId: "Fenrir",
      ageGroup: "middle-aged",
      speed: 1.1,
      pitch: 0.5,
      defaultEmotion: "happy",
      tone: "Cheeky and teasing",
      texture: "Bright, slightly nasal",
      instructions: "Playful comic timing. Hold a short beat before each punchline, with a hint of laughter.",
    }),
  },
  {
    id: "pu-jorm",
    name: ["Pu Jorm", "ពូជុំ"],
    avatar: "👻",
    personality: ["Low-voiced uncle who tells ghost stories after dark", "ពូសំឡេងធ្ងន់ និទានរឿងខ្មោចពេលយប់"],
    category: "horror",
    tags: [["ghost story", "រឿងខ្មោច"], ["suspense", "រន្ធត់"]],
    sample: "យប់នោះ ភ្លៀងធ្លាក់រលឹមៗ... ហើយពូបានឮសំឡេងជើងដើរ នៅពីក្រោយខ្នង។",
    preset: preset({
      gender: "male",
      voiceId: "Charon",
      ageGroup: "middle-aged",
      speed: 0.85,
      pitch: -2,
      defaultEmotion: "mysterious",
      speakingStyle: "horror storytelling",
      tone: "Ominous and hushed",
      texture: "Deep and gravelly",
      instructions: "Build dread slowly. Drop the volume before each reveal and leave long pauses.",
    }),
  },
  {
    id: "ming-tha",
    name: ["Ming Tha", "មីងថា"],
    avatar: "💁‍♀️",
    personality: ["Chatty market auntie with all the gossip", "មីងនៅផ្សារ និយាយច្រើន ដឹងគ្រប់រឿង"],
    category: "comedy",
    tags: [["auntie", "មីង"], ["gossip", "និយាយដើម"]],
    sample: "អូ ក្មួយអើយ! ដឹងរឿងអីទេ? មីងថាទើបតែឮមកពីផ្សារអម្បាញ់មិញ!",
    preset: preset({
      gender: "female",
      voiceId: "Kore",
      ageGroup: "middle-aged",
      speed: 1.1,
      defaultEmotion: "excited",
      tone: "Dramatic and nosy",
      instructions: "Fast, lively gossip. Stretch surprised words and react to your own news.",
    }),
  },
  {
    id: "nita",
    name: ["Nita", "នីតា"],
    avatar: "✨",
    personality: ["Bright, upbeat voice for product promotions", "សំឡេងស្រស់ថ្លា សម្រាប់ផ្សព្វផ្សាយផលិតផល"],
    category: "advertisement",
    tags: [["promotion", "ប្រូម៉ូសិន"], ["bright", "ស្រស់ថ្លា"]],
    sample: "ពិសេសសម្រាប់ថ្ងៃនេះ! ទិញមួយ ថែមមួយ។ កុំឱ្យខកខានណា!",
    preset: preset({
      gender: "female",
      voiceId: "Zephyr",
      ageGroup: "young adult",
      speed: 1.05,
      defaultEmotion: "excited",
      speakingStyle: "commercial advertisement",
      tone: "Bright and inviting",
      instructions: "Smile while speaking. Lift product names, prices and offers.",
    }),
  },
  {
    id: "dana",
    name: ["Teacher Dana", "អ្នកគ្រូដាណា"],
    avatar: "👩‍🏫",
    personality: ["Gentle kindergarten teacher for children's videos", "អ្នកគ្រូមត្តេយ្យ ទន់ភ្លន់ សម្រាប់វីដេអូកុមារ"],
    category: "education",
    tags: [["children", "កុមារ"], ["teacher", "អ្នកគ្រូ"]],
    sample: "សួស្តីក្មួយៗ! អ្នកគ្រូដាណាមកហើយ។ តោះ អានតាមអ្នកគ្រូទាំងអស់គ្នា។ ក កា កិ កី។",
    preset: preset({
      gender: "female",
      voiceId: "Leda",
      ageGroup: "young adult",
      speed: 0.9,
      defaultEmotion: "happy",
      speakingStyle: "children education",
      tone: "Gentle and encouraging",
      instructions: "Speak to small children. Say every example word clearly and leave time to repeat it.",
    }),
  },
  {
    id: "mimi",
    name: ["Mimi", "មីមី"],
    avatar: "🐣",
    personality: ["Curious little girl who loves to learn", "ក្មេងស្រីតូច ចង់ចេះចង់ដឹង"],
    category: "education",
    tags: [["child", "ក្មេង"], ["cartoon", "តុក្កតា"]],
    sample: "សួស្តីមិត្តៗ! ខ្ញុំឈ្មោះមីមី។ តោះ មករៀនរាប់លេខជាមួយគ្នា!",
    preset: preset({
      gender: "female",
      voiceId: "Leda",
      ageGroup: "child",
      pitch: 2,
      defaultEmotion: "excited",
      speakingStyle: "friendly",
      tone: "Innocent and curious",
      texture: "Small and bright",
      instructions: "A young child speaking. Simple, eager and a little breathless with excitement.",
    }),
  },
  {
    id: "vuthy",
    name: ["Lok Kru Vuthy", "លោកគ្រូវុទ្ធី"],
    avatar: "👨‍🏫",
    personality: ["Patient teacher who explains step by step", "លោកគ្រូអត់ធ្មត់ ពន្យល់មួយជំហានម្ដងៗ"],
    category: "education",
    tags: [["lesson", "មេរៀន"], ["explainer", "ពន្យល់"]],
    sample: "សួស្តីសិស្សទាំងអស់គ្នា។ ថ្ងៃនេះ យើងនឹងរៀនមេរៀនថ្មីមួយជាមួយគ្នា។",
    preset: preset({
      gender: "male",
      voiceId: "Iapetus",
      speed: 0.95,
      defaultEmotion: "calm",
      speakingStyle: "friendly teacher",
      tone: "Patient and clear",
      instructions: "Explain step by step. Stress key terms and pause after each idea.",
    }),
  },
  {
    id: "ta-sao",
    name: ["Ta Sao", "តាសៅ"],
    avatar: "🕯️",
    personality: ["Village elder recalling what he saw long ago", "តាចាស់ក្នុងភូមិ រំឭករឿងដែលធ្លាប់ជួប"],
    category: "horror",
    tags: [["elder", "ចាស់ទុំ"], ["legend", "រឿងព្រេង"]],
    sample: "កាលតានៅក្មេង ភូមិនេះគ្មានអ្នកណាហ៊ានដើរកាត់ដើមពោធិ៍នោះ ពេលយប់ទេ។",
    preset: preset({
      gender: "male",
      voiceId: "Iapetus",
      ageGroup: "elderly",
      speed: 0.8,
      pitch: -1.5,
      defaultEmotion: "serious",
      speakingStyle: "horror storytelling",
      tone: "Grave and knowing",
      texture: "Dry and weathered",
      instructions: "An old man remembering. Unhurried, with a tired breath between sentences.",
    }),
  },
  {
    id: "chantha",
    name: ["Chantha", "ចន្ថា"],
    avatar: "🌫️",
    personality: ["Whispering voice that feels much too close", "សំឡេងខ្សឹបៗ ស្ដាប់ទៅដូចនៅក្បែរត្រចៀក"],
    category: "horror",
    tags: [["whisper", "ខ្សឹប"], ["creepy", "ព្រឺព្រួច"]],
    sample: "កុំងាកក្រោយ... នាងនៅតែឈរមើលអ្នក ពីក្នុងភាពងងឹត។",
    preset: preset({
      gender: "female",
      voiceId: "Aoede",
      speed: 0.85,
      defaultEmotion: "whispering",
      speakingStyle: "horror storytelling",
      tone: "Cold and intimate",
      texture: "Soft and breathy",
      instructions: "Whisper close to the microphone. Keep every word intelligible.",
    }),
  },
  {
    id: "yeay-phal",
    name: ["Yeay Phal", "យាយផល"],
    avatar: "👵",
    personality: ["Grandmother telling folk tales at bedtime", "យាយនិទានរឿងព្រេងឱ្យចៅស្ដាប់មុនគេង"],
    category: "narration",
    tags: [["folk tale", "រឿងព្រេង"], ["grandmother", "យាយ"]],
    sample: "កាលពីព្រេងនាយ មានទន្សាយមួយ រស់នៅក្បែរមាត់ព្រៃ។ ចៅៗស្ដាប់យាយនិទានណា។",
    preset: preset({
      gender: "female",
      voiceId: "Aoede",
      ageGroup: "elderly",
      speed: 0.85,
      pitch: -1,
      defaultEmotion: "calm",
      speakingStyle: "storytelling",
      tone: "Tender and wise",
      texture: "Soft and aged",
      instructions: "A grandmother telling a bedtime story. Gentle, slow and affectionate.",
    }),
  },
  {
    id: "piseth",
    name: ["Piseth", "ពិសិដ្ឋ"],
    avatar: "📰",
    personality: ["Composed news anchor", "អ្នកអានព័ត៌មាន ម៉ឺងម៉ាត់ ច្បាស់លាស់"],
    category: "narration",
    tags: [["news", "ព័ត៌មាន"], ["formal", "ផ្លូវការ"]],
    sample: "សូមជម្រាបសួរ។ នេះជាព័ត៌មានសំខាន់ៗប្រចាំថ្ងៃនេះ។",
    preset: preset({
      gender: "male",
      voiceId: "Charon",
      speed: 1.05,
      pitch: -0.5,
      defaultEmotion: "serious",
      speakingStyle: "news reporting",
      tone: "Authoritative and neutral",
      instructions: "Broadcast delivery. Even pace, crisp numbers and names, no personal emotion.",
    }),
  },
  {
    id: "sophea",
    name: ["Sophea", "សុភា"],
    avatar: "💼",
    personality: ["Polished presenter for reports and corporate videos", "ពិធីការិនីបែបវិជ្ជាជីវៈ សម្រាប់របាយការណ៍ និងវីដេអូក្រុមហ៊ុន"],
    category: "narration",
    tags: [["corporate", "ក្រុមហ៊ុន"], ["presentation", "បទបង្ហាញ"]],
    sample: "សូមស្វាគមន៍។ ខាងក្រោមនេះ ជាសេចក្ដីសង្ខេបលទ្ធផលការងារប្រចាំឆ្នាំរបស់យើង។",
    preset: preset({
      gender: "female",
      voiceId: "Kore",
      defaultEmotion: "serious",
      speakingStyle: "professional narration",
      tone: "Confident and polished",
      instructions: "Clear business presentation. Steady pace with firm sentence endings.",
    }),
  },
  {
    id: "tuy",
    name: ["Tuy", "ទុយ"],
    avatar: "🪁",
    personality: ["Mischievous village boy, always running", "ក្មេងប្រុសរពិស រត់លេងពេញភូមិ"],
    category: "comedy",
    tags: [["boy", "ក្មេងប្រុស"], ["cartoon", "តុក្កតា"]],
    sample: "ហេ! ចាំខ្ញុំផង! ខ្ញុំរត់លឿនជាងគេក្នុងភូមិ ដឹងអត់?",
    preset: preset({
      gender: "male",
      voiceId: "Puck",
      ageGroup: "child",
      speed: 1.15,
      pitch: 2.5,
      defaultEmotion: "excited",
      speakingStyle: "energetic",
      tone: "Mischievous",
      texture: "Light and squeaky",
      instructions: "A playful boy bursting with energy. Quick, bouncy and a little out of breath.",
    }),
  },
  {
    id: "sreyleak",
    name: ["Sreyleak", "ស្រីល័ក្ខ"],
    avatar: "☕",
    personality: ["Thoughtful co-host for lifestyle talk", "ពិធីការិនីផតខាស្ត ជជែកពីជីវិតប្រចាំថ្ងៃ"],
    category: "podcast",
    tags: [["co-host", "ពិធីការិនី"], ["lifestyle", "ជីវិត"]],
    sample: "សួស្តីអ្នកទាំងអស់គ្នា ខ្ញុំស្រីល័ក្ខ។ សូមស្វាគមន៍មកកាន់កម្មវិធីរបស់យើង។",
    preset: preset({
      gender: "female",
      voiceId: "Zephyr",
      ageGroup: "young adult",
      defaultEmotion: "happy",
      speakingStyle: "podcast",
      tone: "Warm and thoughtful",
      instructions: "A conversational co-host. Sound interested, with a light laugh where it fits.",
    }),
  },
  {
    id: "bopha",
    name: ["Bopha", "បុប្ផា"],
    avatar: "🌙",
    personality: ["Soothing late-night voice for calm listening", "សំឡេងស្រទន់ពេលយប់ ស្ដាប់ហើយស្ងប់ចិត្ត"],
    category: "podcast",
    tags: [["relaxing", "សម្រាក"], ["night", "ពេលយប់"]],
    sample: "ដកដង្ហើមវែងៗ... បណ្ដោយឱ្យចិត្តស្ងប់។ យប់នេះ សូមសម្រាកឱ្យបានស្កប់ស្កល់។",
    preset: preset({
      gender: "female",
      voiceId: "Aoede",
      speed: 0.85,
      pitch: -0.5,
      defaultEmotion: "calm",
      speakingStyle: "emotional",
      tone: "Soothing",
      texture: "Soft and airy",
      instructions: "Slow and soothing, like a late-night radio host. Long, gentle pauses.",
    }),
  },
  {
    id: "vichet",
    name: ["Vichet", "វិចិត្រ"],
    avatar: "📣",
    personality: ["High-energy announcer for big sales", "អ្នកប្រកាសស្វាហាប់ សម្រាប់ប្រូម៉ូសិនធំៗ"],
    category: "advertisement",
    tags: [["sale", "បញ្ចុះតម្លៃ"], ["announcer", "អ្នកប្រកាស"]],
    sample: "បញ្ចុះតម្លៃធំបំផុតប្រចាំឆ្នាំ! ប្រញាប់ឡើង ចំនួនមានកំណត់!",
    preset: preset({
      gender: "male",
      voiceId: "Fenrir",
      speed: 1.15,
      defaultEmotion: "excited",
      speakingStyle: "commercial advertisement",
      tone: "Bold and urgent",
      instructions: "Big promotional energy. Punch the offer and the deadline.",
    }),
  },
];

export const defaultCharacter = voiceCharacters[0]!;

export type PresetLimits = {
  name: number;
  tone: number;
  trait: number;
  instructions: number;
  speed: { min: number; max: number };
  pitch: { min: number; max: number };
};

const presetKeys = Object.keys(defaultCharacter.preset) as (keyof VoicePreset)[];

/** Why the API would reject this preset. Empty when every value is one the capabilities offer. */
export function presetProblems(value: VoicePreset, limits: PresetLimits) {
  const { male, female } = capabilities.voices;
  const text = (key: "accent" | "texture" | "tone" | "instructions", max: number) =>
    typeof value[key] === "string" && value[key].length <= max;
  const within = (key: "speed" | "pitch") =>
    Number.isFinite(value[key]) &&
    value[key] >= limits[key].min &&
    value[key] <= limits[key].max;
  const checks: Record<keyof VoicePreset, boolean> = {
    gender: ["male", "female", "any"].includes(value.gender),
    ageGroup: capabilities.ages.includes(value.ageGroup),
    provider: value.provider === capabilities.provider,
    voiceId:
      value.gender === "male" || value.gender === "female"
        ? capabilities.voices[value.gender].includes(value.voiceId)
        : [...male, ...female].includes(value.voiceId),
    language: capabilities.languages.includes(value.language),
    accent: text("accent", limits.trait),
    texture: text("texture", limits.trait),
    tone: text("tone", limits.tone),
    speed: within("speed"),
    pitch: within("pitch"),
    defaultEmotion: capabilities.emotions.includes(value.defaultEmotion),
    speakingStyle: capabilities.styles.includes(value.speakingStyle),
    instructions: text("instructions", limits.instructions),
  };
  return presetKeys.filter((key) => !checks[key]);
}

export const presetOf = (voice: VoicePreset): VoicePreset =>
  Object.fromEntries(presetKeys.map((key) => [key, voice[key]])) as VoicePreset;

export const samePreset = (voice: VoicePreset, other: VoicePreset) =>
  presetKeys.every((key) => voice[key] === other[key]);

export const characterName = (character: VoiceCharacter, khmer: boolean) =>
  character.name[khmer ? 1 : 0];

/** A fresh copy of the preset, so editing the actor can never change the registry. */
export const characterVoice = (character: VoiceCharacter, khmer: boolean) => ({
  ...character.preset,
  name: characterName(character, khmer),
});

/** The untouched character first, then one the name still points to after customizing. */
export function findCharacter(
  voice: Pick<VoiceActor, "name"> & VoicePreset,
  characters: readonly VoiceCharacter[],
) {
  return (
    characters.find((character) => samePreset(voice, character.preset)) ??
    characters.find((character) => character.name.includes(voice.name.trim()))
  );
}

/** Names the app assigned itself. A name from the user or the script is kept when casting a character. */
export const isPlaceholderName = (
  name: string,
  characters: readonly VoiceCharacter[],
) =>
  /^(?:|Narrator|Speaker|Actor \d+)$/.test(name.trim()) ||
  characters.some((character) => character.name.includes(name.trim()));

export const previewLine = (
  voice: Pick<VoiceActor, "language">,
  character: VoiceCharacter | undefined,
  fallback: string,
) => (voice.language === "km" && character?.sample) || fallback;

/** The reviewed recording, only while the voice is still exactly what was reviewed. */
export const approvedPreview = (voice: VoicePreset, character?: VoiceCharacter) =>
  character?.preview && samePreset(voice, character.preset)
    ? character.preview
    : undefined;

export type CharacterFilter = "all" | "favorites" | "recent" | "mine" | CharacterCategory;

export type CharacterLibrary = {
  favorites: string[];
  recent: string[];
  custom: VoiceCharacter[];
};

export const libraryLimits = { recent: 6, custom: 100, personality: 120, avatar: 8 } as const;

export const emptyLibrary = (): CharacterLibrary => ({
  favorites: [],
  recent: [],
  custom: [],
});

export function createCustomCharacter(
  id: string,
  details: { name: string; personality: string; category: CharacterCategory; avatar?: string },
  voice: VoicePreset,
): VoiceCharacter {
  const name = details.name.trim();
  const personality = details.personality.trim();
  return {
    id: "custom-" + id,
    name: [name, name],
    avatar: details.avatar?.trim() || (Array.from(name)[0] ?? "?").toUpperCase(),
    personality: [personality, personality],
    category: details.category,
    tags: [],
    sample: "",
    preset: presetOf(voice),
    custom: true,
  };
}

/** Rebuilds the saved library from storage, dropping anything the editors could not send to the API. */
export function parseLibrary(raw: string | null, limits: PresetLimits): CharacterLibrary {
  const library = emptyLibrary();
  let saved: Record<string, unknown>;
  try {
    saved = JSON.parse(raw ?? "") ?? {};
  } catch {
    return library;
  }
  const ids = (value: unknown) =>
    Array.isArray(value)
      ? Array.from(new Set(value.filter((id) => typeof id === "string"))).slice(0, 100)
      : [];
  library.favorites = ids(saved.favorites);
  library.recent = ids(saved.recent).slice(0, libraryLimits.recent);
  for (const entry of Array.isArray(saved.custom) ? saved.custom : []) {
    const name = entry?.name?.[0];
    const personality = entry?.personality?.[0] ?? "";
    if (
      library.custom.length >= libraryLimits.custom ||
      typeof entry?.id !== "string" ||
      !/^custom-[\w-]{1,60}$/.test(entry.id) ||
      library.custom.some((character) => character.id === entry.id) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > limits.name ||
      typeof personality !== "string" ||
      personality.length > libraryLimits.personality ||
      !Object.hasOwn(characterCategories, entry.category) ||
      typeof entry.preset !== "object" ||
      !entry.preset ||
      presetProblems(entry.preset, limits).length
    )
      continue;
    library.custom.push(
      createCustomCharacter(
        entry.id.slice("custom-".length),
        {
          name,
          personality,
          category: entry.category,
          avatar: typeof entry.avatar === "string" ? entry.avatar.slice(0, libraryLimits.avatar) : "",
        },
        entry.preset,
      ),
    );
  }
  return library;
}

export const touchRecent = (recent: readonly string[], id: string) =>
  [id, ...recent.filter((other) => other !== id)].slice(0, libraryLimits.recent);

export type CharacterTraits = { gender?: string; ageGroup?: string };

/** Search covers both languages, so a Khmer interface still finds "Pu Jek". */
export function filterCharacters(
  characters: readonly VoiceCharacter[],
  library: Pick<CharacterLibrary, "favorites" | "recent">,
  filter: CharacterFilter,
  query: string,
  traits: CharacterTraits = {},
) {
  const needle = query.trim().toLowerCase();
  const rank = (character: VoiceCharacter) => {
    const recent = library.recent.indexOf(character.id);
    if (filter === "recent") return recent;
    // With no filter, favourites lead and recently used characters follow.
    if (library.favorites.includes(character.id)) return -1;
    return recent < 0 ? libraryLimits.recent : recent;
  };
  return characters
    .filter(
      (character) =>
        (filter === "all" ||
          (filter === "favorites" && library.favorites.includes(character.id)) ||
          (filter === "recent" && library.recent.includes(character.id)) ||
          (filter === "mine" && character.custom) ||
          filter === character.category) &&
        (!traits.gender || character.preset.gender === traits.gender) &&
        (!traits.ageGroup || character.preset.ageGroup === traits.ageGroup) &&
        (!needle ||
          [
            ...character.name,
            ...character.personality,
            ...characterCategories[character.category],
            ...character.tags.flat(),
            character.preset.voiceId,
          ].some((text) => text.toLowerCase().includes(needle))),
    )
    .map((character, order) => ({ character, order }))
    .sort((a, b) => rank(a.character) - rank(b.character) || a.order - b.order)
    .map(({ character }) => character);
}
