export const capabilities = {
  provider: 'gemini',
  languages: ['km', 'en'],
  voices: {
    male: ['Charon', 'Puck', 'Fenrir', 'Iapetus'],
    female: ['Kore', 'Leda', 'Zephyr', 'Aoede'],
  },
  nativeSpeakers: 2,
  chunkLimit: 420,
  formats: ['pcm'],
  emotion: 'style hint',
  style: true,
  age: 'style hint',
  accent: 'style hint',
  speed: 'ffmpeg',
  pitch: 'ffmpeg',
  ages: ['child', 'teenager', 'young adult', 'adult', 'middle-aged', 'elderly'],
  emotions: [
    'natural',
    'happy',
    'sad',
    'angry',
    'afraid',
    'nervous',
    'excited',
    'serious',
    'calm',
    'mysterious',
    'whispering',
    'terrified',
  ],
  styles: [
    'casual conversation',
    'internet storytelling',
    'horror storytelling',
    'podcast',
    'news reporting',
    'professional narration',
    'friendly teacher',
    'commercial advertisement',
    'cinematic acting',
    'friendly',
    'storytelling',
    'children education',
    'emotional',
    'energetic',
  ],
};

export interface VoiceActor {
  id: string;
  name: string;
  gender: 'male' | 'female' | 'any';
  ageGroup: string;
  provider: 'gemini';
  voiceId: string;
  language: 'km' | 'en';
  accent: string;
  texture: string;
  tone: string;
  speed: number;
  pitch: number;
  defaultEmotion: string;
  speakingStyle: string;
  instructions: string;
}
export interface Line {
  id: string;
  actorId: string;
  sceneId: string;
  spokenText: string;
  emotion: string;
  actingInstructions: string;
  pauseBeforeMs: number;
  pauseAfterMs: number;
  trimStartMs: number;
  trimEndMs: number;
  confirmed: boolean;
  take: string;
}
