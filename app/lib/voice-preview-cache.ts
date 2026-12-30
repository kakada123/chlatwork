// Previews are short, fixed sentences. Keeping the audio in the browser means a voice that was
// already heard plays again without another Gemini request, even after a reload.
const CACHE_NAME = "voice-previews-v1";
const LIMIT = 48;
const memory = new Map<string, Blob>();

/** One address per distinct sound: the voice, its processing settings and the sentence. */
async function address(parts: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return (
    "/voice-preview/" +
    Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")
  );
}

function remember(key: string, pcm: Blob) {
  memory.delete(key);
  memory.set(key, pcm);
  if (memory.size > LIMIT) memory.delete(memory.keys().next().value!);
}

// Private browsing and insecure origins have no Cache Storage. Memory still serves the session.
const storage = async () =>
  typeof caches === "undefined" ? undefined : caches.open(CACHE_NAME);

export async function readPreview(parts: unknown) {
  try {
    const key = await address(parts);
    const held = memory.get(key);
    if (held) return held;
    const stored = await (await storage())?.match(key);
    if (!stored) return undefined;
    const pcm = await stored.blob();
    remember(key, pcm);
    return pcm;
  } catch {
    return undefined;
  }
}

/** Best effort. A preview that cannot be stored is simply requested again next time. */
export async function writePreview(parts: unknown, pcm: Blob) {
  try {
    const key = await address(parts);
    remember(key, pcm);
    const cache = await storage();
    if (!cache) return;
    await cache.put(
      key,
      new Response(pcm, { headers: { "Content-Type": "application/octet-stream" } }),
    );
    const keys = await cache.keys();
    await Promise.all(
      keys.slice(0, Math.max(0, keys.length - LIMIT)).map((old) => cache.delete(old)),
    );
  } catch {
    // Storage is full or blocked.
  }
}
