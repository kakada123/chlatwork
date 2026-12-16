const GOOGLE_TTS_TEXT_LIMIT = 180;
const SUPPORTED_LANGUAGES = new Set(["km", "en"]);

type TextLanguage = "km" | "en";
const VOICES = {
  "khmer-default": { fileName: "khmer-default" },
  "english-default": { fileName: "english-default" },
};

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const text = String(query.text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const lang = normalizeLanguage(query.lang ?? "km");
  const voice = String(query.voice ?? "auto").toLowerCase();
  const download = String(query.download ?? "") === "1";

  if (!text) {
    throw createError({
      statusCode: 400,
      statusMessage: "Text is required.",
    });
  }

  if (!lang || !SUPPORTED_LANGUAGES.has(lang)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Only Khmer and English text-to-voice are supported.",
    });
  }

  const selectedVoice = resolveVoice(voice, lang);

  if (!selectedVoice) {
    throw createError({
      statusCode: 400,
      statusMessage: "The selected voice is not supported.",
    });
  }

  if (countGraphemes(text, lang) > GOOGLE_TTS_TEXT_LIMIT) {
    throw createError({
      statusCode: 413,
      statusMessage: `Text must be ${GOOGLE_TTS_TEXT_LIMIT} characters or fewer for Google voice.`,
    });
  }

  const upstreamResponse = await synthesizeWithGoogle(text, lang);

  return new Response(upstreamResponse.body, {
    headers: {
      "Cache-Control": "private, max-age=86400",
      ...(download
        ? {
            "Content-Disposition": `attachment; filename="${selectedVoice.fileName}.mp3"`,
          }
        : {}),
      "Content-Type": upstreamResponse.contentType,
      "X-Content-Type-Options": "nosniff",
    },
  });
});

function normalizeLanguage(value: unknown): TextLanguage | null {
  const language = String(value ?? "").toLowerCase();

  if (language.startsWith("km")) {
    return "km";
  }

  if (language.startsWith("en")) {
    return "en";
  }

  return null;
}

function resolveVoice(voice: string, lang: TextLanguage) {
  if (voice === "auto") {
    return VOICES[lang === "km" ? "khmer-default" : "english-default"];
  }

  return voice === "khmer-default" || voice === "english-default"
    ? VOICES[voice]
    : null;
}

async function synthesizeWithGoogle(text: string, lang: string) {
  const upstreamUrl = new URL("https://translate.google.com/translate_tts");
  upstreamUrl.search = new URLSearchParams({
    ie: "UTF-8",
    client: "tw-ob",
    tl: lang,
    q: text,
  }).toString();

  const upstreamResponse = await fetch(upstreamUrl, {
    headers: {
      Accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.8",
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    },
  });

  return normalizeAudioResponse(upstreamResponse);
}

async function normalizeAudioResponse(upstreamResponse: Response) {
  const upstreamContentType =
    upstreamResponse.headers.get("content-type") || "";
  const isAudioResponse =
    upstreamContentType.includes("audio") ||
    upstreamContentType.includes("application/octet-stream");

  if (!upstreamResponse.ok || !upstreamResponse.body || !isAudioResponse) {
    throw createError({
      statusCode: upstreamResponse.status >= 500 ? 502 : 503,
      statusMessage:
        "This voice is temporarily unavailable. Please choose another voice or use Auto.",
    });
  }

  return {
    body: upstreamResponse.body,
    contentType: upstreamContentType.includes("application/octet-stream")
      ? "audio/mpeg"
      : upstreamContentType || "audio/mpeg",
  };
}

function countGraphemes(value: string, lang: TextLanguage = "km") {
  const Segmenter = (Intl as any).Segmenter;

  if (Segmenter) {
    const segmenter = new Segmenter(lang, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value)).length;
  }

  return Array.from(value).length;
}
