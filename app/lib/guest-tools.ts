export const GUEST_TOOLS_STORAGE_KEY = "chlatwork-guest-tools:v1";
const MAX_SAVED = 50;
const MAX_RECENT = 12;

export type GuestTools = { saved: string[]; recent: string[] };

export function emptyGuestTools(): GuestTools {
  return { saved: [], recent: [] };
}

function keys(value: unknown, max: number) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key): key is string => typeof key === "string" && /^[a-z0-9-]{1,64}$/.test(key)))].slice(0, max);
}

/** Stored data can be edited, truncated or left over from an older release, so nothing is trusted. */
export function parseGuestTools(raw: string | null): GuestTools {
  if (!raw) return emptyGuestTools();
  try {
    const value = JSON.parse(raw) as Partial<GuestTools> | null;
    return { saved: keys(value?.saved, MAX_SAVED), recent: keys(value?.recent, MAX_RECENT) };
  } catch {
    return emptyGuestTools();
  }
}

export function toggleSavedTool(tools: GuestTools, key: string): GuestTools {
  const saved = tools.saved.includes(key) ? tools.saved.filter((item) => item !== key) : [key, ...tools.saved];
  return { ...tools, saved: saved.slice(0, MAX_SAVED) };
}

export function addRecentTool(tools: GuestTools, key: string): GuestTools {
  return { ...tools, recent: [key, ...tools.recent.filter((item) => item !== key)].slice(0, MAX_RECENT) };
}
