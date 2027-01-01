import { app, BrowserWindow, session } from "electron";
import { readFile, writeFile, access } from "node:fs/promises";
import { resolve } from "node:path";
import { generate } from "./generate.mjs";

const local = !app.isPackaged || process.argv.includes("--local");
const origin = local ? "http://localhost:3001" : "https://chlatwork.com";
const [command, input, output, voice, language] = process.argv
  .filter((arg) => !arg.startsWith("--"))
  .slice(app.isPackaged ? 1 : 2);
if (command) app.dock?.hide();

async function run() {
  await app.whenReady();
  const profile = session.fromPartition(
    local ? "persist:voice-studio" : "persist:voice-hosted",
  );
  profile.setPermissionRequestHandler((_contents, _permission, reply) =>
    reply(false),
  );
  if (!command) {
    const win = new BrowserWindow({
      width: 1280,
      height: 900,
      webPreferences: {
        session: profile,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    // Telegram redirects the main window. Google Identity opens a popup.
    const allowed = new Set([
      origin,
      "https://oauth.telegram.org",
      "https://accounts.google.com",
    ]);
    win.webContents.setWindowOpenHandler(({ url }) => ({
      action:
        new URL(url).origin === "https://accounts.google.com"
          ? "allow"
          : "deny",
    }));
    for (const event of ["will-navigate", "will-redirect"]) {
      win.webContents.on(event, (e, url) => {
        if (!allowed.has(new URL(url).origin)) e.preventDefault();
      });
    }
    app.on("window-all-closed", () => app.quit());
    // The studio alone: the tool page would bring the whole site's chrome into the window.
    await win.loadURL(origin + "/desktop/voice");
    return;
  }
  if (
    command !== "generate" ||
    !input?.endsWith(".txt") ||
    !output?.endsWith(".wav")
  )
    throw new Error("Expected generate input.txt output.wav [voice] [km|en]");
  const exists = await access(output).then(
    () => true,
    () => false,
  );
  if (exists) throw new Error("Output already exists. Choose a new WAV path.");
  const signal = AbortSignal.timeout(30 * 60_000);
  async function request(path, body) {
    const response = await profile.fetch(
      origin + "/api/text-to-voice/v2/" + path,
      {
        signal,
        redirect: "error",
        credentials: "include",
        ...(body && {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify(body),
        }),
      },
    );
    if (response.status === 401)
      throw new Error("Open Voice Studio, sign in and close the window first.");
    if (!response.ok) throw new Error("Voice Studio HTTP " + response.status);
    return response;
  }
  const wav = await generate(
    request,
    await readFile(input, "utf8"),
    voice,
    language,
  );
  await writeFile(output, new Uint8Array(await wav.arrayBuffer()), {
    flag: "wx",
    mode: 0o600,
  });
  console.log(resolve(output));
  await profile.cookies.flushStore();
  app.quit();
}

run().catch((error) => {
  console.error(error.message, "Check ChlatWork at", origin);
  app.exit(1);
});
