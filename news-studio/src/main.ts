import {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  ipcMain,
  safeStorage,
  clipboard,
  dialog,
  session,
} from "electron";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { command, type Command, type Reply } from "./contracts.ts";
import { articles, fetchPublic, enrich } from "./discover.ts";
import { Desk, Notice } from "./engine.ts";
import { creatorAccount } from "./account.ts";
import { testBot, send } from "./providers.ts";
import { parseBotToken } from "./import-value.ts";
import { compose, media } from "./media.ts";
let win: BrowserWindow,
  tray: Tray,
  quitting = false;
const show = () => {
  win.show();
  win.focus();
};
// Keep development feeds, account sessions and publishing queues separate from the installed app.
if (!app.isPackaged && process.argv.includes("--local"))
  app.setPath(
    "userData",
    join(app.getPath("appData"), "ChlatWork News Studio Local"),
  );
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(() => {
      const db = new DatabaseSync(join(app.getPath("userData"), "news.sqlite"));
      const account = creatorAccount(db);
      const key = (name: "bot") => {
        const row = db
          .prepare("SELECT ciphertext FROM vault WHERE name=?")
          .get(name);
        if (!row) throw new Notice("Import the key first");
        return safeStorage.decryptString(
          Buffer.from(row.ciphertext as Uint8Array),
        );
      };
      const desk = new Desk(
        db,
        readFileSync(join(__dirname, "001.sql"), "utf8"),
        {
          has: (name) =>
            name === "ai"
              ? account.connected()
              : !!db.prepare("SELECT 1 FROM vault WHERE name=?").get(name),
          feed: async (s) =>
            articles((await fetchPublic(s.url, "rss")).toString(), s),
          enrich,
          ai: account.generate,
          media,
          send: (c, text, files) =>
            c.sender === "creator"
              ? account.publish(c.chat, text, files)
              : send(key("bot"), c, text, files),
        },
        readFileSync(join(__dirname, "002.sql"), "utf8"),
      );
      session.defaultSession.setPermissionRequestHandler((_w, _p, reply) =>
        reply(false),
      );
      session.defaultSession.setPermissionCheckHandler(() => false);
      win = new BrowserWindow({
        title: "ChlatWork News Studio",
        width: 1420,
        height: 920,
        minWidth: 1050,
        minHeight: 720,
        webPreferences: {
          preload: join(__dirname, "preload.cjs"),
          sandbox: true,
          nodeIntegration: false,
          contextIsolation: true,
          webSecurity: true,
        },
      });
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (e) => e.preventDefault());
      win.on("close", (e) => {
        if (!quitting) {
          e.preventDefault();
          win.hide();
        }
      });
      win.on("minimize", () => win.hide());
      app.on("second-instance", show);
      app.on("activate", show);
      app.on("before-quit", () => (quitting = true));
      tray = new Tray(
        nativeImage
          .createFromPath(join(__dirname, "tray.png"))
          .resize({ width: 18, height: 18 }),
      );
      tray.setToolTip("ChlatWork News Studio");
      tray.on("click", show);
      const menu = () =>
        tray.setContextMenu(
          Menu.buildFromTemplate([
            { label: "Open News Studio", click: show },
            {
              label: desk.settings.running
                ? "Pause automation"
                : "Resume automation",
              click: () => {
                desk.settings = {
                  ...desk.settings,
                  running: !desk.settings.running,
                };
                menu();
              },
            },
            { label: "Quit", click: () => app.quit() },
          ]),
        );
      menu();
      let working = false;
      async function handle(q: Command): Promise<Reply> {
        switch (q.type) {
          case "state":
            return { state: desk.state() };
          case "settings":
            if (q.data.startup !== desk.settings.startup)
              app.setLoginItemSettings({ openAtLogin: q.data.startup });
            desk.settings = q.data;
            menu();
            break;
          case "login":
            // Connecting an account must not start charging for an existing backlog.
            desk.settings = { ...desk.settings, running: false };
            menu();
            await account.login(win);
            return {
              state: desk.state(),
              message: account.connected()
                ? "Connected. Resume automation when ready."
                : "Sign-in cancelled.",
            };
          case "logout":
            await account.logout();
            break;
          case "import": {
            if (
              !safeStorage.isEncryptionAvailable() ||
              (process.platform === "linux" &&
                safeStorage.getSelectedStorageBackend() === "basic_text")
            )
              throw new Notice("OS secure storage unavailable");
            const result = await dialog.showMessageBox(win, {
              message: "Save Telegram bot token from clipboard?",
              detail:
                "Copy the full value first. The main process will encrypt it locally and clear your clipboard. Clipboard history may retain a copy.",
              buttons: ["Cancel", "Save securely"],
              cancelId: 0,
              defaultId: 0,
            });
            if (!result.response) return {};
            const raw = await clipboard.readText();
            const resultValue = parseBotToken(raw);
            if (resultValue.value === undefined)
              throw new Notice(resultValue.error);
            db.prepare("INSERT OR REPLACE INTO vault VALUES(?,?)").run(
              q.key,
              safeStorage.encryptString(resultValue.value),
            );
            // Do not clear unrelated text copied while the OS vault was unlocking.
            if ((await clipboard.readText()) === raw) await clipboard.clear();
            return {
              state: desk.state(),
              message: "Telegram token saved locally.",
            };
          }
          case "source":
            desk.saveSource(q.data);
            break;
          case "channel":
            if (q.data.sender === "creator" && q.data.enabled)
              await account.checkChannel(q.data.chat, true);
            desk.saveChannel(q.data);
            break;
          case "test":
            if (q.sender === "creator") await account.checkChannel(q.chat);
            else await testBot(key("bot"), q.chat);
            return { message: "Bot can publish to " + q.chat };
          case "collect":
            await desk.tick(true);
            break;
          case "process":
            await desk.process(q.id);
            break;
          case "edit":
            desk.edit(q.id, q.data);
            break;
          case "review":
            desk.review(q.id, q.action, q.at);
            if (["send", "retry"].includes(q.action)) await desk.deliver(q.id);
            break;
          case "caption":
            desk.updatePost(q.id, { caption: q.text });
            break;
          case "attach": {
            const job = desk.one(
              "SELECT story,chat FROM jobs WHERE id=?",
              q.id,
            );
            const channel = desk.channels.find((c) => c.chat === job?.chat);
            if (!channel || channel.format !== "Compact")
              throw new Notice("Choose Photo + short caption");
            const choice = await dialog.showOpenDialog(win, {
              title: "Choose a photo you have permission to publish",
              buttonLabel: "Use authorized photo",
              properties: ["openFile"],
              filters: [{ name: "Photo", extensions: ["jpg", "jpeg", "png"] }],
            });
            if (choice.canceled) return {};
            const file = await import("node:fs/promises");
            const path = choice.filePaths[0];
            const info = await file.lstat(path);
            if (
              !info.isFile() ||
              info.size > 5000000 ||
              !/[.](jpe?g|png)$/i.test(path)
            )
              throw new Notice("Choose a JPG or PNG up to 5 MB.");
            const bytes = await file.readFile(path);
            if (
              bytes.subarray(0, 3).toString("hex") !== "ffd8ff" &&
              bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
            )
              throw new Notice("Invalid photo");
            desk.updatePost(q.id, {
              photo: await compose(
                desk.story(job.story),
                channel.brand,
                bytes,
                true,
              ),
            });
            break;
          }
          case "preview": {
            const { media, text } = await desk.prepare(q.id);
            return { media, text };
          }
          case "image": {
            const s = desk.story(q.id);
            if (!s.images.length) return {};
            const bytes = await fetchPublic(s.images[0], "image");
            return {
              media: [
                "data:image/" +
                  (bytes[0] === 255 ? "jpeg" : "png") +
                  ";base64," +
                  bytes.toString("base64"),
              ],
            };
          }
        }
        return { state: desk.state() };
      }
      ipcMain.handle("studio", async (e, value): Promise<Reply> => {
        if (
          e.sender !== win.webContents ||
          e.senderFrame !== win.webContents.mainFrame
        )
          return { error: "Access denied" };
        const parsed = command.safeParse(value);
        if (!parsed.success)
          return {
            error: "Check the fields: " + parsed.error.issues[0].path.join("."),
          };
        const q = parsed.data;
        const lock = !["state", "settings", "image"].includes(q.type);
        if (lock && (working || desk.busy))
          return { error: "Background task in progress. Try again shortly." };
        if (lock) working = true;
        try {
          return await handle(q);
        } catch (err) {
          return {
            error:
              err instanceof Notice
                ? err.message
                : "Operation failed. Check configuration and connectivity.",
          };
        } finally {
          if (lock) working = false;
        }
      });
      const tick = () => {
        if (!working)
          void desk.tick().catch(() => {
            desk.settings = { ...desk.settings, running: false };
            menu();
            dialog.showErrorBox(
              "Automation paused",
              "Check local database and available disk space.",
            );
          });
      };
      setInterval(tick, 15000);
      tick();
      return win.loadFile(join(__dirname, "index.html"));
    })
    .catch(() => {
      dialog.showErrorBox(
        "News Studio",
        "Unable to initialize the local workspace.",
      );
      app.quit();
    });
