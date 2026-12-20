# Voice Studio audit before implementation

The Nuxt tools/text-to-voice page defaults to Google Translate GET (180 graphemes, language only). The two default voice aliases select filenames, not speaker identities. Browser voices depend on the OS. GeminiSpeech uses a single mutable settings object for every speechChunks request. Nuxt POST refreshes the session and proxies JSON or multipart to JWT-protected Nest SpeechController. SpeechService meters uncached code points per user per process, coalesces requests and caches PCM for ten minutes. It uses @google/genai Interactions v1beta with separate speech_metadata style and a real voice ID. The installed SDK requires extra_body for annotations. recording joins raw PCM with optional fixed gaps and encodeRecording uses the FFmpeg endpoint for MP3.

There is no screenplay parser. Descriptions, speaker labels and stage directions in the editor become literal speech despite the separate style field. No actor map, gender selection or age control exists. Independent 240-code-point calls have no cross-call context, may break unspaced phrases and restart expressive instructions. Speed and timing are suggestions. Unbounded creative directions can conflict with style presets. There is no transcript check, per-turn timing or loudness matching. These are source findings. The code does not randomly change Gemini IDs and there is no listening evidence attributing specific acoustic errors to the provider.

Reference checked against https://ai.google.dev/gemini-api/docs/speech-generation (Khmer, Interactions, two speakers, turn annotations). Native combined audio lacks the isolated takes needed for editing, per-turn processing, verification and stems.

## Workflow

Choose AI Voice Studio in the existing tool. Sign in, paste up to 12,000 characters, choose single or multi and analyze, or manually enter spoken lines. Analysis replaces the timeline. Inspect excluded text against the original. Every line starts unconfirmed, including uncertain assignments. Check labels, names, pronunciation, emotion, scene and pauses before confirming. Single mode requires exactly one actor including quoted speech. Reanalysis reuses actors by name in multi mode. Changing the selected speaker or editing speech requires confirmation again.

Preview a voice with a fixed sample, listen to an individual line or generate the mix. Preview and new takes consume usage. Pause edits and reordering reuse recorded clips. New take changes only that turn's cache discriminator. Download script JSON to retain the cast, scene IDs, notes, settings and original across sessions. Open it again from an empty studio. Import validates settings on the API and clears confirmations. Keep private exports safe. There is no automatic cloud project save. Switching engines or navigating away closes the editor.

## HTTP contract

Existing GET, JSON POST and multipart POST /api/text-to-voice remain available. Their limits and defaults are unchanged. Nuxt forwards the following suffixes under /api/text-to-voice/v2 to the JWT-protected Nest controller with the current session. Never send Gemini keys from the browser.

- GET /options returns the curated capability registry in api/src/text-to-voice/studio-contract.ts.
- POST /analyze accepts JSON with original and mode (single or multi). Returns actors, segments and notes. The intervening original substrings are notes in order, including trailing text. Gemini receives untrusted JSON separately from the system instruction. Lookup ignores whitespace and zero-width spaces, then restores the original Unicode slice. Bracketed text is masked. If Gemini fails, returns invalid data or changes dialogue, the API returns an unconfirmed draft with fallback set to provider, invalid or changed respectively. The draft recognizes common speaker labels and directions but cannot infer acting details. Check every line against the source. The model may still omit lines or misclassify labels. Review is mandatory.
- POST /review validates the generation fields from an imported document without synthesizing. The client keeps original and notes separate.
- POST /jobs accepts StudioRequest from studio.dto.ts. Provide mode, actors and ordered segments. Optional dictionary contains word/reading pairs applied in order as literal substitutions only to synthesis. Optional booleans trim, compress and verify default off. Each segment must have confirmed true. Up to 20 actors, 120 lines and 24,000 UTF-16 units per submitted batch. Returns 202 with id.
- GET /jobs/:id returns state and completed results in completion order. Each has id, bytes, backupBytes and optional heard, check or error. Poll every two seconds. POST /jobs/:id/cancel with an empty JSON object stops future work. A call already submitted may finish and consume quota.
- GET /jobs/:id/audio after completion streams raw 24 kHz mono signed little-endian PCM. Read bytes then backupBytes for each result in status order. Reorder by segment ID before mixing. Other accounts receive 404. Retry the same payload to retain successful turns after a failure. Identical active or successful jobs reuse the ID for ten minutes after completion.

## Voice and processing

VoiceActor and Line describe the wire format. Assign stable alphanumeric, underscore or hyphen IDs. Choose a supported voiceId, language km or en, gender preference and performance defaults. Gender groups are casting suggestions. Age, accent, texture, emotion, regional nuance and style are best-effort speech metadata. They have no guaranteed acoustic setting. No fallback voice is substituted. Speed (0.7–1.4) and pitch (±3 semitones) are FFmpeg transformations. The age presets avoid assigning an arbitrary pitch shift to every child or older person.

GeminiStudioProvider uses the installed @google/genai 2.22.0 SDK. Each turn uses one voice. A conservative studio ceiling of 420 code points per request leaves room for slow delivery under the existing PCM safety limit. This is an application limit. Khmer graphemes and coeng links stay together. Sentence boundaries and ICU words take priority over hard splits. No spelling correction, date expansion or script normalization is applied. Use the explicit dictionary for difficult pronunciations. Review substitutions carefully since literal matches can occur inside other words.

The API joins chunk PCM before per-turn FFmpeg processing. Optional start/end cuts refer to milliseconds removed from each end of the source. Edge silence trimming preserves interior pauses. Optional compression precedes loudness normalization targeting −18 LUFS, peak limiting and 5 ms fades. No music, reverb or denoising is added. Confirm short or whispered turns by ear. Verification transcribes the processed turn, compares text ignoring punctuation, whitespace and case, and flags differences. Clear substring extras or repeats trigger one new take without freeform direction and a second check. The original is downloadable. No automatic deletion, biometric identification, pronunciation score or forced alignment. Verification failures are displayed for manual review.

The browser joins PCM with exact silence and derives JSON/SRT boundaries from sample counts. These are clip boundaries including breaths, not word onsets. WAV is the timing reference for video editors. MP3 may add encoder delay. Actor WAVs are aligned stems. Scene WAVs compact matching turns. ZIP includes mixes, stems, scenes, clips, available backups, source, script JSON, timeline and SRT. Large ZIPs above the browser memory guard require individual downloads.

## FFmpeg recovery

The API applies manual cuts to the original PCM before mastering. Cuts that remove the entire take remain invalid. If automatic silence trimming empties the take, the server retries processing without silence removal using the same recording. If FFmpeg cannot run or process audio, the segment returns a warning and the manually cut source. Listen before exporting because speed, pitch, compression, fades and loudness adjustments are skipped. MP3 requires a working encoder. ZIP still includes WAV when MP3 fails.

Check the executable from the API runtime with `ffmpeg -version`, `ffmpeg -filters` and `ffmpeg -encoders`. Set FFMPEG_PATH to the executable alone if it is outside PATH. The optional api/Dockerfile.youtube-downloader installs FFmpeg. Other images must provide it separately.

## Operations

Use the existing server configuration AI_USE_GEMINI, GEMINI_API_KEY, GEMINI_TTS_MODEL (default gemini-3.8-flash-tts), GEMINI_TTS_DAILY_CHARS (30,000) and FFMPEG_PATH (defaults to ffmpeg on PATH, with loudnorm and libmp3lame). Optional VOICE_ANALYSIS_MODEL falls back to GEMINI_TEXT_MODEL then gemini-3.5-flash-lite and GEMINI_TRANSCRIPTION_MODEL to gemini-3.5-transcribe. Verify model access before rollout. VOICE_CONCURRENCY defaults to 2 workers per job, clamped to 1–3 with three active processing slots per instance. VOICE_AI_DAILY_UNITS defaults to 60,000 per account per UTC day for analysis and verification combined. Analysis reserves at least 1,000 units or the source length. Verification reserves at least 250 or 100 per second. These operational limits are separate from TTS usage.

Use one long-lived Nest process. No Redis/Bull queue is wired in this API. Jobs, limits and audio caches live in process memory. There is no cross-replica coordination or restart recovery. Limit retained output to 64 MB per job and 192 MB total. Split oversized projects. Review peak memory, provider costs and proxy streaming limits before wider deployment. The TTS cache is user/model/voice/style/text/take scoped, expires after ten minutes and holds up to 32 entries. Processing settings operate on cached raw audio. ASR and analysis send data to Gemini only when selected.

## Validation and release gate

Run from the repository root with dependencies installed.

```sh
node --test --experimental-strip-types tests/gemini-speech.test.ts tests/voice-studio.test.ts
(cd api && TEST_SPEECH_ENCODER=1 node_modules/.bin/jest --runInBand text-to-voice)
```

Tests use fixture Gemini responses, an HTTP test guard, real FFmpeg and generated PCM. Before rollout, use a designated test account to render the five Khmer scenarios in studio.spec.ts. Compare each output against source including quoted speech, scene cuts and instructions. Have a native listener review gender preference, timbre across chunks, age, restrained emotion, dates, mixed-language names and breaths. Verify private access from a second account, quota behavior and exported alignment in the target editor. Live Gemini quality and deployed auth are not established by local tests.
