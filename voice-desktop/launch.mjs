import { spawn } from "node:child_process";
import electron from "electron";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
if (
  args.length &&
  (args[0] !== "generate" ||
    args.length < 3 ||
    args.length > 5 ||
    args.some((arg) => arg.startsWith("-")))
) {
  console.error(
    "Usage: npm run voice [-- generate input.txt output.wav [Kore] [km|en]]",
  );
  process.exit(1);
}

// Codex and some editors launch shells in Electron's Node compatibility mode.
delete process.env.ELECTRON_RUN_AS_NODE;
const child = spawn(
  electron,
  [dirname(fileURLToPath(import.meta.url)), ...args],
  {
    stdio: "inherit",
  },
);
child.on("exit", (code) => (process.exitCode = code ?? 1));
