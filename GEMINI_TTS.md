# Text to Voice

## Providers and configuration

Google remains the default. GET /api/text-to-voice?lang=km&voice=auto&text=ក&download=1 returns MP3 with the existing 180-grapheme request limit and private cache. The page chunks longer Google input as before. Browser speech stays local to the browser engine. Retired Narakeet IDs now return 400. Remove the obsolete provider key from hosting separately.

For Gemini, configure the **Nest API only** using the existing AI_USE_GEMINI=true and GEMINI_API_KEY. Keep the existing Gemini configuration required by api/src/config/environment.ts. Changing the shared flag can also affect other AI features. No new browser credentials are required.

| Optional setting | Default | Meaning |
| --- | --- | --- |
| GEMINI_TTS_MODEL | gemini-3.8-flash-tts | Also accepts gemini-3.8-flash-lite-tts. Other IDs fail closed. |
| GEMINI_TTS_DAILY_CHARS | 30000 | Unicode code points reserved on cache misses per authenticated user per UTC day per API process. Zero disables new calls. |
| FFMPEG_PATH | ffmpeg | Executable with libmp3lame on the API host. Required only for MP3. |

[Google's Flash TTS model card](https://aistudio.google.com/docs/models/gemini-3.8-flash-tts) lists Khmer, 8,192 input tokens and 16,384 output tokens. The stable model uses the v1beta Interactions endpoint. Verify access for the deployed project before launch. The [speech guide](https://aistudio.google.com/docs/speech-generation) describes speech metadata, audio formats and built-in voices.

The supported subset is Kore (firm), Zephyr (bright), Puck (upbeat), Charon (informative), Leda (youthful), Fenrir (excitable), Aoede (breezy) and Iapetus (clear). Usage recommendations are editorial. Gender is omitted where unverified.

Style IDs are natural, friendly, professional, storytelling, children-education, news, advertisement, emotional, calm and energetic. The UI and API use the same IDs. Speed (0.7–1.4), tone and emotion (40 characters each), instructions (500 characters) and optional pauseDuration (0–3000 ms) guide delivery through speech_metadata. Spoken speed, punctuation and word fidelity are generative. Check the audio before publishing.

The page now sends the voice settings shared with AI Voice Studio instead of these fields. See Shared voice settings in docs/VOICE_STUDIO.md. The fields above still work for existing API callers.

## Request and response

Sign in first. The Nuxt route refreshes the existing session and forwards the request to JWT-guarded Nest POST /text-to-voice. Google and browser mode never switch to Gemini automatically.

```http
POST /api/text-to-voice
Content-Type: application/json

{"provider":"gemini","lang":"km","text":"ក។ កា។ ខ។ ខ្លា។ គ។ គោ។","voice":"Kore","style":"children-education","speed":0.9,"pauseDuration":800,"format":"mp3"}
```

A successful response is HTTP 200 with binary audio/mpeg, audio/wav (default), or application/octet-stream for pcm. Use lang km or en. All speech requests require provider, lang and text. The default voice is Kore and the default style is natural. A new optional take ID (up to 40 characters) intentionally bypasses previous takes.

## Long recordings and timing

The **page** supports 12,000 Unicode code points. One POST handles up to 240. Use app/lib/gemini-speech.ts for client orchestration. Intl.Segmenter plus Khmer coeng handling keeps clusters together, preferring sentence punctuation, then whitespace. Whitespace-only chunks need no speech. The app passes the original transcript separately from style metadata via the existing @google/genai SDK's extra_body option. This accommodates the installed SDK's older annotation types. It requests store=false and 24 kHz mono signed little-endian 16-bit PCM. Only completed responses with valid PCM length are accepted.

Requests run in sequence. Resume continues at the failed segment while the form stays open. Stop cancels browser work. An already dispatched generation may still incur cost. Refreshing discards the browser recording. For alphabet video, select the Children education style and enable separate sentences. Use one item per sentence or line. Individual WAVs exclude inserted silence. Combined WAV adds exactly 24 silent samples per millisecond between clips, in addition to any provider pauses. Changing that delay reassembles locally. A single JSON pauseDuration is only a direction to the model.

The timeline uses the assembled WAV. MP3 export sends overlapping PCM blocks as multipart field pcm to the same Nuxt POST, routed to /text-to-voice/encode. FFmpeg uses pipes, 96 kbps CBR, no reservoir or file tags. The client trims duplicate frames to avoid repeated encoder padding. No second synthesis or temporary audio files are needed. Preserve WAV for editing.

## Operations and cost

The Nuxt deployment sets 60 seconds per function. [Vercel limits](https://vercel.com/docs/functions/limitations) default to 4.5 MB. Generation uses a 45-second total provider budget and at most two backoff retries for 500/502/503. PCM is bounded to 4 MB (about 83 seconds). MP3 subprocesses have 15 seconds. The UI uses separate requests for encoding. The optional api/Dockerfile.youtube-downloader installs FFmpeg. Verify the actual Nest runtime with ffmpeg -encoders and check for libmp3lame. No FFmpeg is needed on Vercel.

Nest's global throttle applies (60 requests/minute per tracker). Each process allows eight pending generations and three encoders. Duplicate requests coalesce. Up to 32 PCM clips are reused for ten minutes with lazy expiry. The SHA-256 key covers user, model, voice, full directions, text and take. Format conversion uses the same PCM. Budget and cache reset on restart and are independent across replicas. Set provider quotas for shared limits. No Creator credits are debited. Previews, retries and regeneration may be billable. Audio and text go to Google under the project's data terms.

[Standard Flash pricing](https://aistudio.google.com/docs/models/gemini-3.8-flash-tts#pricing) per million tokens through December 31, 2026 is $0.50 text and $9 audio. At 25 audio tokens/second, one minute costs about $0.0135 plus input. From January 1, 2027 posted rates are $1 and $18, or $0.027 per minute plus input. Local silence adds no Gemini usage. Check current rates for Lite separately.

## Troubleshooting and acceptance

- 400 indicates a rejected option or passage. Check length, voice, style and language. 401 requires sign-in.
- 429 indicates throttling, daily usage, capacity or provider quota. Wait before resuming.
- 502 or 504 indicates provider failure, incompatible audio, excessive length or timeout. Try a shorter passage. For 503 verify configuration, project access and the encoder. WAV remains usable if MP3 fails.
- Run node --test --experimental-strip-types tests/gemini-speech.test.ts at root. In api run TEST_SPEECH_ENCODER=1 node node_modules/jest/bin/jest.js --runInBand speech.spec with FFmpeg available.
- On phone and desktop check both themes, preview, cancel, resume, playback, downloads and a 10,000-character passage. Have a native Khmer speaker review ក។ កា។ ខ។ ខ្លា។ គ។ គោ។ ឃ។ ឃ្មុំ។ ង។ ងា។ and all 33 consonants, prices, dates and mixed English. Compare every word, breath and join to the script. Mocked tests cannot verify pronunciation.
