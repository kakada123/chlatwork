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
  powerMonitor,
} from "electron";
import { join } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  command,
  type Command,
  type CredentialKind,
  type Reply,
} from "./contracts.ts";
import { discover, findFeeds } from "./adapters.ts";
import { fetchPublic, enrich } from "./discover.ts";
import { Desk, Notice } from "./engine.ts";
import { creatorAccount } from "./account.ts";
import { testBot, send } from "./providers.ts";
import { credentialLabels, parseCredential } from "./import-value.ts";
import { fileLog } from "./log.ts";
import { compose, media } from "./media.ts";
let win: BrowserWindow,
  tray: Tray,
  quitting = false;
const show = () => {
  win.show();
  win.focus();
};
// The data folder and OS keychain entry follow the package name, which predates
// the rename. Changing it would hide existing sources, posts and credentials.
const APP_TITLE = "ChlatWork Viral Content Studio";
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
      const file = join(app.getPath("userData"), "news.sqlite");
      const existing = existsSync(file);
      const db = new DatabaseSync(file);
      const version = Number(
        db.prepare("pragma user_version").get()?.user_version,
      );
      const backup = file.replace(".sqlite", `-before-v3.sqlite`);
      // Keep a restorable copy before the first upgrade changes the schema.
      if (existing && version > 0 && version < 3 && !existsSync(backup))
        db.prepare("VACUUM INTO ?").run(backup);
      const log = fileLog(join(app.getPath("userData"), "logs", "studio.log"));
      const account = creatorAccount(db);
      const key = (name: CredentialKind) => {
        const row = db
          .prepare("SELECT ciphertext FROM vault WHERE name=?")
          .get(name);
        if (!row) throw new Notice("Import the " + credentialLabels[name]);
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
          feed: (s) => discover(s, key),
          enrich,
          ai: account.generate,
          media,
          send: (c, text, files) =>
            c.sender === "creator"
              ? account.publish(c.chat, text, files)
              : send(key("bot"), c, text, files),
          log,
        },
        readFileSync(join(__dirname, "002.sql"), "utf8"),
        readFileSync(join(__dirname, "003.sql"), "utf8"),
      );
      session.defaultSession.setPermissionRequestHandler((_w, _p, reply) =>
        reply(false),
      );
      session.defaultSession.setPermissionCheckHandler(() => false);
      win = new BrowserWindow({
        title: APP_TITLE,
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
      let stopped = false;
      app.on("before-quit", (e) => {
        quitting = true;
        if (stopped) return;
        // Let a request that already reached Telegram save its receipt.
        e.preventDefault();
        void desk.stop().finally(() => {
          stopped = true;
          db.close();
          app.quit();
        });
      });
      tray = new Tray(
        nativeImage
          .createFromPath(join(__dirname, "tray.png"))
          .resize({ width: 18, height: 18 }),
      );
      tray.setToolTip(APP_TITLE);
      tray.on("click", show);
      const menu = () =>
        tray.setContextMenu(
          Menu.buildFromTemplate([
            { label: "Open Viral Content Studio", click: show },
            {
              label: desk.settings.running
                ? "Pause all automation"
                : "Resume all automation",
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
            const label = credentialLabels[q.key];
            const result = await dialog.showMessageBox(win, {
              message: `Save ${label} from clipboard?`,
              detail:
                "Copy the full value first. The main process will encrypt it locally and clear your clipboard. Clipboard history may retain a copy.",
              buttons: ["Cancel", "Save securely"],
              cancelId: 0,
              defaultId: 0,
            });
            if (!result.response) return {};
            const raw = await clipboard.readText();
            const parsed = parseCredential(q.key, raw);
            if (parsed.value === undefined) throw new Notice(parsed.error);
            db.prepare("INSERT OR REPLACE INTO vault VALUES(?,?)").run(
              q.key,
              safeStorage.encryptString(parsed.value),
            );
            // Do not clear unrelated text copied while the OS vault was unlocking.
            if ((await clipboard.readText()) === raw) await clipboard.clear();
            return { state: desk.state(), message: label + " saved locally." };
          }
          case "source":
            desk.saveSource(q.data);
            break;
          case "find": {
            const feeds = await findFeeds(q.url);
            return {
              feeds,
              message: feeds.length
                ? undefined
                : "No public RSS or Atom feed found. Try the Public website type.",
            };
          }
          case "automation":
            desk.settings = { ...desk.settings, quota: q.quota };
            desk.automation = q.data;
            return { state: desk.state(), message: "Automation saved." };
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
            await desk.work("discovery", true);
            break;
          case "generate": {
            // A run can take minutes. Progress is visible in the worker status.
            void desk.work("generation", true).catch(() => {});
            return { state: desk.state(), message: "Generating drafts…" };
          }
          case "process":
            await desk.process(q.id);
            break;
          case "regenerate":
            if (q.job) await desk.processJob(q.job);
            else await desk.process(q.id, { again: true });
            break;
          case "delete":
            desk.remove(q.id);
            break;
          case "bulk":
            desk.scheduleMany(q.ids, q.at, q.every);
            return {
              state: desk.state(),
              message: `${q.ids.length} posts scheduled.`,
            };
          case "edit":
            desk.edit(q.id, q.data, q.job);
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
            if (!channel || channel.format === "Text")
              throw new Notice("This channel publishes text only.");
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
                channel.format === "Compact",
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
        // Workers guard their own rows, so only user actions wait for each other.
        const lock = !["state", "settings", "image"].includes(q.type);
        if (lock && working)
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
      let asleep = false;
      powerMonitor.on("suspend", () => (asleep = true));
      // Networking returns after the system does. Sending too early would leave
      // posts in an uncertain state.
      powerMonitor.on("resume", () =>
        setTimeout(() => (asleep = false), 20000),
      );
      const tick = () => {
        if (!asleep && !quitting)
          void desk.tick().catch(() => {
            // The database may be unwritable, so the pause itself can fail too.
            try {
              desk.settings = { ...desk.settings, running: false };
              menu();
            } catch {}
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
        "ChlatWork Viral Content Studio",
        "Unable to initialize the local workspace.",
      );
      app.quit();
    });
