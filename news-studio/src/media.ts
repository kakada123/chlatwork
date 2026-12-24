import { BrowserWindow } from "electron";
import { fetchPublic } from "./discover.ts";
import {
  categoryLabels,
  requiresPhoto,
  type Story,
  type Channel,
} from "./contracts.ts";
import { join } from "node:path";

const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export async function compose(
  s: Story,
  brand: string,
  photo?: Buffer,
  square = false,
) {
  const win = new BrowserWindow({
    show: false,
    width: 1080,
    height: square ? 1080 : 720,
    useContentSize: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  try {
    await win.loadFile(join(__dirname, "card.html"));
    const background = photo
      ? '<img src="data:image/' +
        (photo[0] === 255 ? "jpeg" : "png") +
        ";base64," +
        photo.toString("base64") +
        '">'
      : "";
    const body =
      background +
      (photo
        ? ""
        : "<header>●　" +
          escape(
            (s.draft!.fictional ? "Fiction · " : "") +
              categoryLabels[s.draft!.category],
          ).toUpperCase() +
          "</header><strong>" +
          escape(s.draft!.headline) +
          "</strong><footer>" +
          escape(s.publisher) +
          "</footer>") +
      (brand || !photo
        ? "<aside>" +
          escape(brand || "ChlatWork Viral Content Studio") +
          "</aside>"
        : "");
    await win.webContents.executeJavaScript(
      `(async()=>{document.body.style.background=${JSON.stringify(square && photo ? "#969696" : "#122c39")};document.body.innerHTML=${JSON.stringify(body)};for(const i of document.images)await i.decode();const h=document.querySelector('strong');document.body.offsetHeight;await document.fonts.ready;if(h)while(h.offsetHeight>450&&parseFloat(getComputedStyle(h).fontSize)>24)h.style.fontSize=parseFloat(getComputedStyle(h).fontSize)-2+'px';await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})()`,
    );
    const image = await win.webContents.capturePage();
    if (image.isEmpty()) throw Error("Card unavailable");
    return (
      "data:image/jpeg;base64," +
      image.resize({ width: 1080 }).toJPEG(88).toString("base64")
    );
  } finally {
    win.destroy();
  }
}
export async function media(s: Story, c: Channel, rights: boolean) {
  if (c.format === "Text") return [];
  const result: string[] = [];
  if (rights)
    for (const url of s.images) {
      try {
        result.push(
          await compose(
            s,
            c.brand,
            await fetchPublic(url, "image"),
            c.format === "Compact",
          ),
        );
      } catch {
        continue;
      }
      if (c.format !== "Album" || result.length >= 5) break;
    }
  if (result.length) return result;
  return requiresPhoto(c, s) ? [] : [await compose(s, c.brand)];
}
