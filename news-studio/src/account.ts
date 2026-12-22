import { app, BrowserWindow, session } from "electron";
import type { DatabaseSync } from "node:sqlite";
import {
  creatorTelegram,
  generateNews,
  SessionExpired,
  Refunded,
} from "./creator.ts";
import { Notice } from "./engine.ts";
import type { AiOptions, Article, Story } from "./contracts.ts";

export function creatorAccount(db: DatabaseSync) {
  const local = !app.isPackaged && process.argv.includes("--local");
  const origin = local ? "http://localhost:3001" : "https://chlatwork.com";
  const profile = session.fromPartition(
    local ? "persist:creator-local" : "persist:creator-hosted",
  );
  profile.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  profile.setPermissionCheckHandler(() => false);
  const configKey = "creator:" + origin;
  const read = (name: string) =>
    db.prepare("SELECT value FROM config WHERE name=?").get(name)?.value;
  const write = (name: string, value: string) =>
    db.prepare("INSERT OR REPLACE INTO config VALUES(?,?)").run(name, value);
  const request: typeof fetch = (url, opts) =>
    profile.fetch(url instanceof URL ? url.href : url, opts);
  async function identity() {
    const response = await request(origin + "/api/auth/me", {
      credentials: "include",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401) return "";
    if (!response.ok) throw new Notice("Unable to verify ChlatWork account.");
    const id = (await response.json()).user?.id;
    return typeof id === "string" ? id : "";
  }
  async function login(parent: BrowserWindow) {
    if (read(configKey)) return;
    const auth = new BrowserWindow({
      parent,
      width: 560,
      height: 780,
      webPreferences: {
        session: profile,
        nodeIntegration: false,
        sandbox: true,
        contextIsolation: true,
      },
    });
    const trusted = new Set([
      origin,
      "https://oauth.telegram.org",
      "https://accounts.google.com",
    ]);
    const restrict = (e: Electron.Event, url: string) => {
      if (!trusted.has(new URL(url).origin)) e.preventDefault();
    };
    auth.webContents.on("will-navigate", restrict);
    auth.webContents.on("will-redirect", restrict);
    auth.webContents.setWindowOpenHandler(({ url }) => ({
      action:
        new URL(url).origin === "https://accounts.google.com"
          ? "allow"
          : "deny",
    }));
    await new Promise<void>((resolve, reject) => {
      let checking = false;
      const check = async () => {
        if (checking || auth.isDestroyed()) return;
        checking = true;
        try {
          const user = await identity();
          if (user && !auth.isDestroyed()) {
            write(configKey, user);
            resolve();
            auth.close();
          }
        } catch {
          /* A pending OAuth redirect can temporarily interrupt the session check. */
        } finally {
          checking = false;
        }
      };
      const timer = setInterval(check, 3000);
      auth.once("closed", () => {
        clearInterval(timer);
        resolve();
      });
      auth.loadURL(origin + "/login").catch(() => {
        if (!auth.isDestroyed()) {
          reject(new Notice("Unable to load ChlatWork login."));
          auth.close();
        }
      });
    });
  }
  async function verifiedAccount() {
    const user = read(configKey);
    if (!user || (await identity()) !== user) {
      write(configKey, "");
      throw new Notice("Sign in to ChlatWork again.");
    }
    return String(user);
  }
  return {
    connected: () => Boolean(read(configKey)),
    login,
    async logout() {
      write(configKey, "");
      await profile.clearStorageData();
    },
    async checkChannel(chat: string, bind = false) {
      const user = await verifiedAccount();
      const channelId = await creatorTelegram(request, origin, chat);
      if (bind) {
        // Bind schedules to the verified account and numeric channel, even if a public handle later changes hands.
        write("channel:" + chat, JSON.stringify({ user, channelId }));
      }
      return channelId;
    },
    async publish(chat: string, text: string, media: string[]) {
      const user = await verifiedAccount();
      const bound = JSON.parse(String(read("channel:" + chat) || "null"));
      if (!bound || bound.user !== user)
        throw new Notice(
          "Save this channel again under your ChlatWork account.",
        );
      return creatorTelegram(request, origin, bound.channelId, { text, media });
    },
    async generate(a: Article, related: Story[], options: AiOptions) {
      const user = await verifiedAccount();
      const retry = "news-revision:" + user + ":" + a.url;
      // Regenerating and a confirmed refund both require a fresh request key.
      const n = Number(read(retry) || 0);
      const revision = n + 1000 * (a.revision || 0);
      try {
        return await generateNews(
          request,
          origin,
          a,
          related,
          revision,
          options,
        );
      } catch (e) {
        if (e instanceof SessionExpired) write(configKey, "");
        if (e instanceof Refunded) write(retry, String(n + 1));
        throw e;
      }
    },
  };
}
