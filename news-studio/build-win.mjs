import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  symlinkSync,
} from "node:fs";
import { join, resolve } from "node:path";

// Legacy electron-builder bundles an Intel compiler. Keep its plugins and
// stubs, but use the native Homebrew compiler on Apple Silicon without Rosetta.
const native = "/opt/homebrew/bin/makensis";
if (
  process.platform === "darwin" &&
  process.arch === "arm64" &&
  existsSync(native)
) {
  const { getMakeNsisPath } =
    await import("app-builder-lib/out/toolsets/windows.js");
  const bundle = (await getMakeNsisPath()).env?.NSISDIR;
  if (bundle) {
    const temp = resolve("../.tmp");
    mkdirSync(temp, { recursive: true });
    const directory = mkdtempSync(join(temp, "news-nsis-"));
    for (const file of readdirSync(bundle))
      if (file !== "mac")
        symlinkSync(join(bundle, file), join(directory, file));
    mkdirSync(join(directory, "mac"));
    symlinkSync(native, join(directory, "mac/makensis"));
    process.env.ELECTRON_BUILDER_NSIS_DIR = directory;
  }
}
execFileSync(
  process.execPath,
  [
    "node_modules/electron-builder/cli.js",
    "--win",
    "nsis",
    "--x64",
    "--publish",
    "never",
  ],
  { stdio: "inherit" },
);
