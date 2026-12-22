import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname } from "node:path";

/** JSON lines with one rotated file. Callers pass identifiers, never content or credentials. */
export function fileLog(path: string, limit = 1000000) {
  mkdirSync(dirname(path), { recursive: true });
  return (event: string, data: Record<string, string | number> = {}) => {
    try {
      if ((statSync(path, { throwIfNoEntry: false })?.size || 0) > limit)
        renameSync(path, path + ".1");
      appendFileSync(
        path,
        JSON.stringify({ at: new Date().toISOString(), event, ...data }) + "\n",
      );
    } catch {
      /* A full disk must not stop delivery bookkeeping. */
    }
  };
}
