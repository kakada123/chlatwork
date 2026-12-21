import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import electron from "electron";

if (process.platform !== "darwin") throw new Error("Run this build on macOS.");
const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, ".tmp/voice-mac");
mkdirSync(output, { recursive: true });
const stage = mkdtempSync(join(output, "build-"));
const image = join(stage, "image");
const name = "ChlatWork Voice Studio";
const bundle = join(image, name + ".app");
const contents = join(bundle, "Contents");
const resources = join(contents, "Resources");
const app = join(resources, "app");
const plist = join(contents, "Info.plist");
const run = (tool, ...args) => execFileSync(tool, args, { stdio: "inherit" });
const runtime = resolve(dirname(electron), "../..");
run("ditto", runtime, bundle);
renameSync(
  join(resources, "default_app.asar"),
  join(stage, "default_app.asar"),
);
run("plutil", "-remove", "ElectronAsarIntegrity", plist);
renameSync(
  join(contents, "MacOS/Electron"),
  join(contents, "MacOS/ChlatWorkVoice"),
);
for (const [key, value] of Object.entries({
  CFBundleName: name,
  CFBundleDisplayName: name,
  CFBundleExecutable: "ChlatWorkVoice",
  CFBundleIdentifier: "com.chlatwork.voicestudio",
  CFBundleShortVersionString: "1.0.0",
  CFBundleVersion: "1",
  LSApplicationCategoryType: "public.app-category.music",
}))
  run("plutil", "-replace", key, "-string", value, plist);

// Copy only the desktop entry points and the shared voice contract and WAV encoder.
for (const path of [
  "voice-desktop/main.mjs",
  "voice-desktop/generate.mjs",
  "api/src/text-to-voice/studio-contract.ts",
  "app/lib/gemini-speech.ts",
]) {
  mkdirSync(dirname(join(app, path)), { recursive: true });
  copyFileSync(join(root, path), join(app, path));
}
writeFileSync(
  join(app, "package.json"),
  JSON.stringify({
    name: "chlatwork-voice-studio",
    productName: name,
    type: "module",
    main: "voice-desktop/main.mjs",
    version: "1.0.0",
  }),
);
for (const file of ["LICENSE", "LICENSES.chromium.html"])
  copyFileSync(join(dirname(runtime), file), join(resources, file));
run("codesign", "--force", "--deep", "--sign", "-", bundle);
run("codesign", "--verify", "--deep", "--strict", bundle);
symlinkSync("/Applications", join(image, "Applications"));
const dmg = "ChlatWork-Voice-Studio-" + process.arch + ".dmg";
run(
  "hdiutil",
  "create",
  "-volname",
  name,
  "-srcfolder",
  image,
  "-format",
  "UDZO",
  join(stage, dmg),
);
renameSync(join(stage, dmg), join(output, dmg));
console.log(join(output, dmg));
