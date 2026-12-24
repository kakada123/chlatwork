import type { VoiceActor } from './studio-contract';

// Gemini accepts only a voice ID as a native speech parameter. Every other trait has to be
// described in words, so presets are spelled out here instead of being sent as bare labels.
const ages: Record<string, { male: string; female: string; any: string; sound: string }> = {
  child: { male: 'a young boy', female: 'a young girl', any: 'a young child', sound: 'light, small and bright' },
  teenager: { male: 'a teenage boy', female: 'a teenage girl', any: 'a teenager', sound: 'youthful and fresh' },
  'young adult': { male: 'a young man', female: 'a young woman', any: 'a young adult', sound: 'clear, youthful and lively' },
  adult: { male: 'an adult man', female: 'an adult woman', any: 'an adult', sound: 'mature and steady' },
  'middle-aged': { male: 'a middle-aged man', female: 'a middle-aged woman', any: 'a middle-aged person', sound: 'settled, fuller and experienced' },
  elderly: { male: 'an elderly man', female: 'an elderly woman', any: 'an elderly person', sound: 'aged, softer and slightly weathered, with unhurried phrasing' },
};

const emotions: Record<string, string> = {
  natural: 'Natural and unforced.',
  happy: 'Happy. A smiling voice with warm, lifted intonation.',
  sad: 'Sad. Heavy and subdued, with falling intonation and softer phrase endings.',
  angry: 'Angry. Tense and forceful, with hard emphasis.',
  afraid: 'Afraid. Uneasy and breathy, with a slight tremble and hesitant phrasing.',
  nervous: 'Nervous. Unsettled and uncertain, with small hesitations.',
  excited: 'Excited. Energetic and eager, with lively pitch movement.',
  serious: 'Serious. Grave, controlled and focused, with little pitch movement.',
  calm: 'Calm. Relaxed and soothing, with soft breathing.',
  mysterious: 'Mysterious. Low and secretive, holding back before important words.',
  whispering: 'Whispering. Quiet, close and breathy, yet still intelligible.',
  terrified: 'Terrified. Shaking and short of breath, close to panic.',
};

const styles: Record<string, string> = {
  'casual conversation': 'Casual conversation. Relaxed everyday speech, as if talking to one person.',
  'internet storytelling': 'Internet storytelling. Hook the listener and keep curiosity high with varied emphasis.',
  'horror storytelling': 'Horror storytelling. Build dread slowly with quiet tension and suspenseful pauses.',
  podcast: 'Podcast host. Personal, engaged and conversational.',
  'news reporting': 'News reporting. Neutral and precise, with clear transitions.',
  'professional narration': 'Professional documentary narration. Polished, articulate and measured.',
  'friendly teacher': 'Friendly teacher. Patient, gentle and encouraging, with clear diction and time to follow.',
  'commercial advertisement': 'Commercial advertisement. Persuasive, with lively emphasis on key words.',
  'cinematic acting': 'Cinematic acting. A believable in-character performance with subtext.',
  friendly: 'Friendly. Welcoming and approachable, like a close friend.',
  storytelling: 'Warm storytelling. Expressive phrasing, with pauses that let each moment land.',
  'children education':
    'Kindergarten teacher for children aged 3 to 6. Cheerful, playful and encouraging. Pronounce every consonant and example word clearly, slowly enough to repeat, with a natural pause between items.',
  emotional: 'Heartfelt. Sincere and openly expressive.',
  energetic: 'Energetic. Animated and enthusiastic, with rhythmic emphasis.',
};

export const pronunciation = (language: 'km' | 'en') =>
  language === 'km' ? 'Native Cambodian Khmer pronunciation.' : 'Natural English pronunciation.';

const note = (label: string, value = '') => {
  // One line per note, so free text cannot pose as a separate section of the direction.
  const text = value.replace(/\s+/gu, ' ').trim();
  return text && `${label}: ${text}`;
};

type Traits = Pick<
  VoiceActor,
  'gender' | 'ageGroup' | 'language' | 'accent' | 'texture' | 'defaultEmotion' | 'speakingStyle' | 'instructions'
> & { tone?: string };

/**
 * Describes a voice for speech metadata, which travels apart from the transcript.
 * The speaker's name is left out on purpose: it is a label for people and must never be spoken.
 * Speed and pitch are left out too, since FFmpeg applies them exactly and asking twice would compound.
 */
export function buildVoiceInstructions(
  voice: Traits,
  line: { emotion?: string; delivery?: string; repair?: boolean } = {},
) {
  const age = ages[voice.ageGroup] ?? ages.adult;
  const emotion = line.emotion || voice.defaultEmotion;
  return [
    'Silent direction for the performer. Never speak, quote or describe these notes.',
    'Read the transcript verbatim, without additions, omissions or translation. Phrase names, dates and numbers naturally. Preserve mixed languages.',
    // Long scripts are split into separate requests, each receiving this same text.
    'This is one part of a longer recording. Keep one speaker with the same timbre, pitch, energy and pace throughout, even in quotes. Breathe and pause naturally at punctuation.',
    pronunciation(voice.language),
    `Speaker: ${age[voice.gender]}. The voice sounds ${age.sound}.`,
    note('Voice texture', voice.texture),
    note('Accent', voice.accent),
    note('Speaking style', styles[voice.speakingStyle] ?? voice.speakingStyle),
    note('Emotion', emotions[emotion] ?? emotion),
    note('Tone', voice.tone),
    ...(line.repair
      ? ['Speak only the transcript. No labels or descriptions.']
      : [note('Delivery only', voice.instructions), note('This line only', line.delivery)]),
  ]
    .filter(Boolean)
    .join('\n');
}
