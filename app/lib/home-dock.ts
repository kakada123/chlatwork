import { DEFAULT_TOOL_KEYS } from "~/lib/app-catalog";

export const HOME_DOCK_SIZE = 8;

/** Always fills the row, in order of how sure we are the visitor wants the tool, so it never changes height. */
export function pickDockKeys(
  sources: readonly (readonly string[])[],
  isAvailable: (key: string) => boolean,
  size = HOME_DOCK_SIZE,
) {
  return [...new Set([...sources.flat(), ...DEFAULT_TOOL_KEYS])].filter(isAvailable).slice(0, size);
}
