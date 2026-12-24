// The API validates against this same dependency-free contract, so both editors offer exactly what it accepts.
import {
  capabilities,
  type VoiceActor,
} from "../../api/src/text-to-voice/studio-contract";
import { useLanguage } from "~/composables/useLanguage";

export type Pronunciation = { word: string; reading: string };

export const voiceLimits = {
  name: 80,
  tone: 40,
  trait: 60,
  instructions: 500,
  speed: { min: 0.7, max: 1.4, step: 0.05 },
  pitch: { min: -3, max: 3, step: 0.5 },
  dictionary: 30,
} as const;

const presets: Record<string, string> = {
  child: "កុមារ",
  teenager: "វ័យជំទង់",
  "young adult": "យុវវ័យ",
  adult: "ពេញវ័យ",
  "middle-aged": "វ័យកណ្ដាល",
  elderly: "ចាស់ជរា",
  natural: "ធម្មជាតិ",
  happy: "រីករាយ",
  sad: "សោកសៅ",
  angry: "ខឹង",
  afraid: "ភ័យខ្លាច",
  nervous: "ភ័យព្រួយ",
  excited: "រំភើប",
  serious: "ម៉ឺងម៉ាត់",
  calm: "ស្ងប់ស្ងាត់",
  mysterious: "អាថ៌កំបាំង",
  whispering: "ខ្សឹប",
  terrified: "ភ័យរន្ធត់",
  "casual conversation": "សន្ទនាធម្មតា",
  "internet storytelling": "និទានរឿងតាមអ៊ីនធឺណិត",
  "horror storytelling": "និទានរឿងភ័យរន្ធត់",
  podcast: "ផតខាស្ត",
  "news reporting": "អានព័ត៌មាន",
  "professional narration": "និទានបែបវិជ្ជាជីវៈ",
  "friendly teacher": "គ្រូរួសរាយ",
  "commercial advertisement": "ផ្សាយពាណិជ្ជកម្ម",
  "cinematic acting": "សម្ដែងបែបភាពយន្ត",
  friendly: "រួសរាយ",
  storytelling: "និទានរឿង",
  "children education": "ការអប់រំកុមារ",
  emotional: "បញ្ចេញអារម្មណ៍",
  energetic: "ស្វាហាប់",
};

const voiceNotes: Record<string, [string, string]> = {
  Kore: ["Firm · Presentations", "រឹងមាំ · បទបង្ហាញ"],
  Puck: ["Upbeat · Conversation", "រីករាយ · សន្ទនា"],
  Zephyr: ["Bright · Advertising", "ភ្លឺថ្លា · ផ្សាយពាណិជ្ជកម្ម"],
  Charon: ["Informative · News", "ច្បាស់លាស់ · ព័ត៌មាន"],
  Fenrir: ["Excitable · Promotions", "រំភើប · ផ្សព្វផ្សាយ"],
  Leda: ["Youthful · Lessons", "ក្មេងស្រស់ · មេរៀន"],
  Aoede: ["Breezy · Stories", "ស្រទន់ · រឿងនិទាន"],
  Iapetus: ["Clear · Alphabet", "ច្បាស់ · អក្ខរក្រម"],
};

export function createVoice(overrides: Partial<VoiceActor> = {}): VoiceActor {
  return {
    id: "speaker",
    name: "Narrator",
    gender: "any",
    ageGroup: "adult",
    language: "km",
    provider: "gemini",
    voiceId: "Kore",
    accent: "",
    texture: "",
    tone: "",
    speed: 1,
    pitch: 0,
    defaultEmotion: "natural",
    speakingStyle: "casual conversation",
    instructions: "",
    ...overrides,
  };
}

export function voicesFor(gender: VoiceActor["gender"]) {
  const { female, male } = capabilities.voices;
  return gender === "any" ? [...female, ...male] : capabilities.voices[gender];
}

/** Everything that can change the audio. The name only labels files, so renaming keeps finished takes. */
export function voicePerformance(voice: VoiceActor) {
  const { id: _id, name: _name, ...performance } = voice;
  return performance;
}

export const isIncomplete = (row: Pronunciation) =>
  Boolean(row.word.trim()) !== Boolean(row.reading.trim());
export const usedPronunciations = (rows: Pronunciation[]) =>
  rows.filter((row) => row.word.trim() || row.reading.trim());

export const voiceSample = (language: VoiceActor["language"]) =>
  language === "km"
    ? "សួស្តី! ថ្ងៃនេះយើងមានរឿងមួយចង់ប្រាប់អ្នក។"
    : "Hello! Today we have a story to share.";

/** Labels and options shared by Gemini AI and AI Voice Studio. */
export function useVoiceSettings() {
  const { isKhmer } = useLanguage();
  const l = (en: string, km: string) => (isKhmer.value ? km : en);
  const sentenceCase = (value: string) =>
    value.charAt(0).toUpperCase() + value.slice(1);
  return {
    l,
    capabilities,
    preset: (value: string) => l(sentenceCase(value), presets[value] ?? value),
    voiceNote: (id: string) => voiceNotes[id]?.[isKhmer.value ? 1 : 0] ?? "",
  };
}
