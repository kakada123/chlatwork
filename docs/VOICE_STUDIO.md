# Voice Studio audit before implementation

The Nuxt tools/text-to-voice page defaults to Google Translate GET (180 graphemes, language only). The two default voice aliases select filenames, not speaker identities. Browser voices depend on the OS. GeminiSpeech uses a single mutable settings object for every speechChunks request. Nuxt POST refreshes the session and proxies JSON or multipart to JWT-protected Nest SpeechController. SpeechService meters uncached code points per user per process, coalesces requests and caches PCM for ten minutes. It uses @google/genai Interactions v1beta with separate speech_metadata style and a real voice ID. The installed SDK requires extra_body for annotations. recording joins raw PCM with optional fixed gaps and encodeRecording uses the FFmpeg endpoint for MP3.

There is no screenplay parser. Descriptions, speaker labels and stage directions in the editor become literal speech despite the separate style field. No actor map, gender selection or age control exists. Independent 240-code-point calls have no cross-call context, may break unspaced phrases and restart expressive instructions. Speed and timing are suggestions. Unbounded creative directions can conflict with style presets. There is no transcript check, per-turn timing or loudness matching. These are source findings. The code does not randomly change Gemini IDs and there is no listening evidence attributing specific acoustic errors to the provider.

Reference checked against https://ai.google.dev/gemini-api/docs/speech-generation (Khmer, Interactions, two speakers, turn annotations). Native combined audio lacks the isolated takes needed for editing, per-turn processing, verification and stems.

## Workflow

Single Voice starts with one narrator and one editable passage. Paste plain narration and generate directly without analysis or confirmation. For a screenplay, choose Analyze script to remove labels and directions. The spoken passage replaces the editor contents while the project retains the original. Review excluded text before generating. Quotes keep the same speaker. The character has the same name, gender, voice, age, emotion and style choices as a Multi-Actor cast member. Split into lines divides the passage at line breaks, or at sentences when there are none. Each line then has its own emotion, delivery, scene, pauses, cuts, order and take, without confirmation. Back to original script returns to one passage. Importing a single-voice JSON keeps its lines and timing.

Scripts with several speakers use the production workspace described below. A multi-voice JSON from the former Dialogue tab opens there as a project.

Preview a voice with a fixed sample, listen to an individual line or generate the mix. Preview and new takes consume usage. Pause edits and reordering reuse recorded clips. New take changes only that turn's cache discriminator. Download script JSON to retain the cast, scene IDs, notes, settings and original across sessions. Open it again from an empty studio. Import validates settings on the API. Keep private exports safe. Quick Voice itself is not saved. Switching engines or navigating away closes it.

## Shared voice settings

Gemini AI and Voice Studio use the same voice settings, options and defaults. Gemini AI stays a single-speaker editor with a 12,000-character limit. Studio adds the cast, timeline and verification.

- app/composables/useVoiceSettings.ts holds defaults, limits, labels and the preview sentence. The option lists come from api/src/text-to-voice/studio-contract.ts, which .vercelignore uploads for the Nuxt build. Keep that file free of imports.
- app/components/voice contains VoiceSettingsPanel, VoiceCharacterLibrary, VoiceSelector, VoiceAdvancedSettings, VoicePronunciations and VoicePlayer. None of them make requests. The panel shows the character, voice, emotion, style and speed. Everything else is under Advanced settings.
- api/src/text-to-voice/voice-instructions.ts builds the direction for both editors. A new preset needs a description there and a Khmer label in the composable. Tests check both.

| Setting | How it is applied |
| --- | --- |
| Voice | Native Gemini voice ID. The only native speech parameter in use. |
| Gender | Filters the voice list and is described in the direction. |
| Language | Selects the pronunciation direction and the preview sentence. |
| Speed, pitch | FFmpeg, after synthesis. Not mentioned to Gemini, so the change is not applied twice. |
| Pronunciation | Literal substitution in the synthesized text only. |
| Age, emotion, style, tone, accent, texture, custom instructions | Direction in speech_metadata. Approximate, marked ≈ in the interface. |
| Speaker name | Labels files and cast members. Never part of the direction or the spoken text. |

The former Gemini AI styles remain. Friendly, storytelling, children education, emotional and energetic were added to the shared list. Natural, professional, news and advertisement map to casual conversation, professional narration, news reporting and commercial advertisement. Calm is an emotion.

## ChlatWork Original Characters

A character is an acting preset on one of Gemini's eight base voices: a voice ID with its own speed, pitch, emotion, style and direction. It is not a new provider voice. Characters that share a voice ID share its timbre, and the interface shows each character's base voice. Age, accent and personality remain approximate directions that can vary between takes.

- app/lib/voice-characters.ts is the only registry. Add a character there. tests/voice-characters.test.ts rejects any value the API would not accept, duplicate presets and missing Khmer copy.
- Choosing a character copies its preset into the actor, so later edits never change the registry. The actor contract is unchanged and saved projects open as before. A reopened voice is matched to its character by preset, then by name.
- A name set by the user or by script analysis is kept when a character is cast. Placeholder names such as Narrator or Actor 2 take the character's name.
- Favourites, recently used and a person's own characters stay in that browser's localStorage. They are checked against the same limits when read back.
- Previews: the first request for a voice and sentence goes to Gemini, then the PCM is kept in Cache Storage (48 entries) and replayed. Audio that skipped FFmpeg processing is not kept.
- Approved previews: listen to a character, download the take you approve, save it as public/voice-previews/<id>.wav and set `preview: "/voice-previews/<id>.wav"` on the character. That file then plays without any request while the voice still equals the preset and no pronunciation is set.

The Studio shows Quick Voice, the three production workflows, Voice Library and History as tabs. History lists finished mixes from the current visit only. Nothing is stored on the server.

## Production workspace

Story & Animation, Game Dialogue and Podcast & Conversation are one workspace (app/components/voice/production) with different templates. Game projects also show dialogue IDs, event types, event keys and next-dialogue links. No API change was needed.

- app/lib/voice-production/project.ts is the document: chapters, scenes, cast, lines and takes. parseProject repairs everything read from storage or a file, including the older studio JSON.
- script-parser.ts finds speakers, scenes and directions locally. Spoken text is always an exact slice of the source, and nothing is added before the user confirms the casting. Analyze with Gemini is optional, for scripts without speaker labels.
- engine.ts sends batches of up to six lines, one job at a time. The API's limit of 20 actors applies to a job, so a project's cast has no such limit. Each finished batch is stored before the next starts. The running job is saved with the project, and a reload within ten minutes collects it instead of paying again.
- lineKey hashes only what changes a recording: voice, emotion, delivery, pronounced text, silence trimming and compression. Pauses, cuts, names, scenes and IDs never cause a new recording. Lines with the same key share one.
- Native two-speaker generation is not used. It returns one combined recording, which rules out per-line takes, regeneration and game files.
- useProduction.ts holds one open project: autosave, generation, the single player and exports.

Projects and audio are stored in IndexedDB, per account, **in that browser only**. The API has no audio storage. Clearing site data deletes them, and another device does not see them. Project JSON moves the script and cast without audio. Saving checks a revision, so a second tab cannot overwrite newer work.

The ZIP holds manifest.json, subtitles.srt, project.json, the full mix, and chapter-NN/scene-NN/NNN-speaker files with a scene mix. Speaker names are transliterated for file names. Use the dialogue IDs in the manifest, not file names, as stable references, because numbers follow the line order. MP3 packages encode one file per request and slow down at the API's 60 requests a minute.

Test it with a production build and a disposable API that replaces only sign-in and Gemini:

```sh
CHLATWORK_NUXT_BUILD_DIR="$PWD/.tmp/voice-production/nuxt" CHLATWORK_NITRO_OUTPUT_DIR="$PWD/.tmp/voice-production/output" npx nuxt build --preset node-server --dotenv .env.example
node tests/e2e/voice-production.e2e.mjs
node tests/e2e/voice-soundscape.e2e.mjs
```

## Sound: effects, ambience, music and the mix

A scene holds sound cues beside its lines. An effect is tied to a line with an offset. An ambience or music bed covers its scene and is looped locally. When consecutive scenes use the same bed it plays on unbroken. Speech providers are never asked for sound: ElevenLabs makes effects, ambience and (on a paid plan) music, and Google Lyria makes 30-second music clips. A provider is offered only when the deployment has its key and switch (`api/.env.example`). With none configured the editor still plans cues and plays library sounds, and says generation is not set up.

**Storage and queue.** Run `database/updates/2026-12-31-add-audio-studio.sql` before deploying the API. Generated files are kept per account in `audio_assets` (bytes in Postgres, as moment photos are), work in `audio_jobs`, and every provider request in `audio_provider_calls`. The worker in AudioJobs polls the queue, so accepted work survives a restart. `AudioStore` is the seam for moving bytes to object storage later.

**What costs a request, and what never does.**

- A sound is identified by the SHA-256 of provider, model, kind, normalised prompt, length, loop and variation. The same sound is found again in any project of the account: enqueueing it returns the library asset and sends nothing. The same sound still queued is joined, not asked for twice.
- Volume, speed and pitch, fades, timing, looping, trimming and mixing are done in the browser with the Web Audio API. Changing them never marks a cue as changed.
- Story to Soundscape sends every new or changed scene in one analysis request. Each scene remembers a hash of what was analysed, so an unchanged scene is not sent again. Suggestions are proposals: they are neither generated nor mixed until accepted.
- The analysis is told to repeat a prompt exactly when a sound returns. Economy and Balanced vary a repeated effect by playback speed. Only Quality asks for a second generation.
- Before generating, the estimate endpoint returns requests, list-price cost, sounds reused from the library and money saved. It asks no provider.
- Budgets: `AUDIO_<PROVIDER>_RPM`, `_RPD` and `_UPM` (units a minute: tokens for the analysis model) are counted from `audio_provider_calls`, so they hold across restarts and instances. A job is held as waiting before a limit would be passed. A provider's own refusal stops all dispatch to it until the time it gave. `AUDIO_DAILY_BUDGET_USD` and `AUDIO_STORAGE_MB` cap one account.
- Failures retry after 5, 10 and 20 seconds, then fail. A refusal of the prompt fails at once.
- Speech verification stays off unless the project turns it on.

Modes set how much is generated: Economy 2 s effects, 8 s ambience, 20 s music and two cues a scene, Balanced (default) 3, 12, 30 and four, Quality 5, 22, 60 and six.

**Not done:** consecutive lines are not merged into one speech request. Gemini returns one recording without timestamps, so splitting it back into lines would be a guess and subtitles would drift. Identical lines in the same voice are already recorded once.

**Licence.** ElevenLabs forbids offering its output as isolated files or a library, so its sounds carry `standalone: false`: no download button, no file in the package and no path in the timeline. They are heard in the mix files only. Check the plan's commercial terms before enabling it for customers.

**Export.** With sound, WAV exports are the full mix at 44.1 kHz stereo and MP3 uses the existing encoder at 24 kHz mono. Stems are `voice` and `sound`. `timeline.json` (`chlatwork-audio-timeline`) lists four tracks of clips with scene, actor and dialogue IDs, file path, start, duration, volume, fades, rate and loop, for PixiJS, Remotion, FFmpeg or a game to rebuild the mix.

## HTTP contract

Existing GET, JSON POST and multipart POST /api/text-to-voice remain available. The existing request shapes remain supported. Gemini requests share the model limits below. Nuxt forwards the following suffixes under /api/text-to-voice/v2 to the JWT-protected Nest controller with the current session. Never send Gemini keys from the browser.

- POST /api/text-to-voice also accepts actor (a VoiceActor) and dictionary beside provider, lang, format and text. The actor replaces the older voice, style, speed, tone, emotion and instructions fields, and its audio passes through the same FFmpeg step as a Studio line. Previews and final audio use this one request. If FFmpeg fails, the original take is returned with X-Speech-Warning: unprocessed.
- GET /options returns the curated capability registry in api/src/text-to-voice/studio-contract.ts.
- POST /analyze accepts JSON with original and mode (single or multi). Returns actors, segments and notes. The intervening original substrings are notes in order, including trailing text. Gemini receives untrusted JSON separately from the system instruction. Lookup ignores whitespace and zero-width spaces, then restores the original Unicode slice. Bracketed text is masked. If Gemini fails, returns invalid data or changes dialogue, the API returns a draft with fallback set to provider, invalid or changed respectively. The draft recognizes common speaker labels and directions but cannot infer acting details. Check every line against the source. The model may still omit lines or misclassify labels. Multi-Actor requires confirmation. The analysis schema omits array bounds and large preset lists to keep the provider grammar small. The API enforces limits locally.
- POST /review validates the generation fields from an imported document without synthesizing. The client keeps original and notes separate.
- POST /jobs accepts StudioRequest from studio.dto.ts. Provide mode, actors and ordered segments. Optional dictionary contains word/reading pairs applied in order as literal substitutions only to synthesis. Optional booleans trim, compress and verify default off. Send a boolean confirmed for each segment. Only Multi-Actor requires it to be true. Up to 20 actors, 120 lines and 24,000 UTF-16 units per submitted batch. Returns 202 with id.
- GET /jobs/:id returns state and completed results in completion order. Each has id, bytes, backupBytes and optional heard, check or error. Poll every two seconds. A running job can report waitingMs while it waits for a local minute slot. A finished partial job can report retryAfterMs and dailyLimit. Unfinished turns have no audio. POST /jobs/:id/cancel with an empty JSON object stops future work. A call already submitted may finish and consume quota.
- GET /jobs/:id/audio after completion streams raw 24 kHz mono signed little-endian PCM. Read bytes then backupBytes for each result in status order. Reorder by segment ID before mixing. Other accounts receive 404. Retry the same payload to retain successful turns after a failure. Identical active or successful jobs reuse the ID for ten minutes after completion.

## Voice and processing

VoiceActor and Line describe the wire format. Assign stable alphanumeric, underscore or hyphen IDs. Choose a supported voiceId, language km or en, gender preference and performance defaults. Gender groups are casting suggestions. Age, accent, texture, emotion, regional nuance and style are best-effort speech metadata. They have no guaranteed acoustic setting. No fallback voice is substituted. Speed (0.7–1.4) and pitch (±3 semitones) are FFmpeg transformations. The age presets avoid assigning an arbitrary pitch shift to every child or older person.

GeminiStudioProvider uses the installed @google/genai 2.22.0 SDK. Each turn uses one voice. A conservative studio ceiling of 420 code points per request leaves room for slow delivery under the existing PCM safety limit. This is an application limit. Khmer graphemes and coeng links stay together. Sentence boundaries and ICU words take priority over hard splits. No spelling correction, date expansion or script normalization is applied. Use the explicit dictionary for difficult pronunciations. Review substitutions carefully since literal matches can occur inside other words.

The API joins chunk PCM before per-turn FFmpeg processing. Optional start/end cuts refer to milliseconds removed from each end of the source. Edge silence trimming preserves interior pauses. Optional compression precedes loudness normalization targeting −18 LUFS, peak limiting and 5 ms fades. No music, reverb or denoising is added. Confirm short or whispered turns by ear. Verification transcribes the processed turn, compares text ignoring punctuation, whitespace and case, and flags differences. Clear substring extras or repeats trigger one new take without freeform direction and a second check. The original is downloadable. No automatic deletion, biometric identification, pronunciation score or forced alignment. Verification failures are displayed for manual review.

The browser joins PCM with exact silence and derives JSON/SRT boundaries from sample counts. These are clip boundaries including breaths, not word onsets. WAV is the timing reference for video editors. MP3 may add encoder delay. Actor WAVs are aligned stems. Scene WAVs compact matching turns. ZIP includes mixes, stems, scenes, clips, available backups, source, script JSON, timeline and SRT. Large ZIPs above the browser memory guard require individual downloads.

## FFmpeg recovery

The API applies manual cuts to the original PCM before mastering. Cuts that remove the entire take remain invalid. If automatic silence trimming empties the take, the server retries processing without silence removal using the same recording. If FFmpeg cannot run or process audio, the segment returns a warning and the manually cut source. Listen before exporting because speed, pitch, compression, fades and loudness adjustments are skipped. MP3 requires a working encoder. ZIP still includes WAV when MP3 fails.

Check the executable from the API runtime with `ffmpeg -version`, `ffmpeg -filters` and `ffmpeg -encoders`. Set FFMPEG_PATH to the executable alone if it is outside PATH. The optional api/Dockerfile.youtube-downloader installs FFmpeg. Other images must provide it separately. Debian 12 ships FFmpeg 5.1, which cannot infer the channel layout after loudnorm. The filter chain declares mono there, so keep that step and test filter changes against 5.1 as well as newer versions. The API logs the FFmpeg diagnostic under VoiceStudioAudio.

## Operations

Use the existing server configuration AI_USE_GEMINI, GEMINI_API_KEY, GEMINI_TTS_MODEL (default gemini-3.8-flash-tts), GEMINI_TTS_DAILY_CHARS (30,000) and FFMPEG_PATH (defaults to ffmpeg on PATH, with loudnorm and libmp3lame). Optional VOICE_ANALYSIS_MODEL falls back to GEMINI_TEXT_MODEL then gemini-3.5-flash-lite and GEMINI_TRANSCRIPTION_MODEL to gemini-3.5-transcribe. Verify model access before rollout. VOICE_CONCURRENCY defaults to 1 worker per job, clamped to 1–3 with three active processing slots per instance. VOICE_AI_DAILY_UNITS defaults to 60,000 per account per UTC day for analysis and verification combined. Analysis reserves at least 1,000 units or the source length. Verification reserves at least 250 or 100 per second. These operational limits are separate from TTS usage.

The local limits default to the reported project tier. VOICE_TTS_RPM and VOICE_TRANSCRIBE_RPM each default to 10 attempts per rolling minute. VOICE_TTS_RPD and VOICE_TRANSCRIBE_RPD each default to 100 per Pacific calendar day. Change these only to match actual provider limits. Each model counts uncached attempts and retries independently. A long Single Voice take can use multiple TTS requests. Verification is optional and consumes Transcribe quota. The counters only observe this service process and cannot see usage elsewhere in the Google project. See [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits).

Studio waits automatically for a local minute slot. A Gemini TTS 429 stops new turns and retains completed clips. The client shows one message and enables resume after the indicated wait. A daily rejection waits until Pacific midnight or a later provider hint. Unclassified 429s use Retry-After, RetryInfo or a 60-second fallback. The indicated time does not guarantee availability. Transcription throttling leaves the recording available and marks verification incomplete. Keep the editor open to reuse finished clips. Download completed WAVs before closing the tab. A partly synthesized long take can reuse cached chunks while they remain available.

Use one long-lived Nest process. No Redis/Bull queue is wired in this API. Jobs, limits and audio caches live in process memory. There is no cross-replica coordination or restart recovery. Limit retained output to 64 MB per job and 192 MB total. Split oversized projects. Review peak memory, provider costs and proxy streaming limits before wider deployment. The TTS cache is user/model/voice/style/text/take scoped, expires after ten minutes and holds up to 32 entries. Processing settings operate on cached raw audio. ASR and analysis send data to Gemini only when selected.

## Validation and release gate

Run from the repository root with dependencies installed.

```sh
node --test --experimental-strip-types tests/gemini-speech.test.ts tests/voice-studio.test.ts tests/voice-settings.test.ts tests/voice-characters.test.ts tests/voice-production.test.ts
(cd api && TEST_SPEECH_ENCODER=1 node_modules/.bin/jest --runInBand text-to-voice)
```

Tests use fixture Gemini responses, an HTTP test guard, real FFmpeg and generated PCM. Before rollout, use a designated test account to render the five Khmer scenarios in studio.spec.ts. Compare each output against source including quoted speech, scene cuts and instructions. Have a native listener review gender preference, timbre across chunks, age, restrained emotion, dates, mixed-language names and breaths. Verify private access from a second account, quota behavior and exported alignment in the target editor. Live Gemini quality and deployed auth are not established by local tests.
