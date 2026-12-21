import { GoogleGenAI } from '@google/genai';

export const DEFAULT_TEXT_MODEL = 'gemini-3.5-flash-lite';

export function createGeminiClient(apiKey: string, timeout: number) {
  return new GoogleGenAI({
    apiKey,
    // Retrying an ambiguous response can charge the same reservation twice.
    httpOptions: { timeout, retryOptions: { attempts: 1 } },
  });
}
