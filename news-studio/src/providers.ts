import type { Channel } from "./contracts.ts";
import { Notice, Rejected } from "./engine.ts";
export async function telegram(token: string, method: string, body: FormData) {
  const response = await fetch(
    "https://api.telegram.org/bot" + token + "/" + method,
    {
      method: "POST",
      body,
      redirect: "error",
      signal: AbortSignal.timeout(45000),
    },
  );
  const data = await response.json();
  if (data.ok === false && data.error_code < 500)
    throw new Rejected(
      data.error_code === 429 ? Number(data.parameters?.retry_after) || 60 : 0,
    );
  if (!response.ok || !data.ok || !data.result) throw Error("Unknown delivery");
  return data.result;
}
export async function testBot(token: string, chat: string) {
  const me = await telegram(token, "getMe", new FormData());
  const form = new FormData();
  form.set("chat_id", chat);
  form.set("user_id", String(me.id));
  const member = await telegram(token, "getChatMember", form);
  if (!member.can_post_messages && member.status !== "creator")
    throw new Notice("Bot needs permission to post");
}
export function payload(c: Channel, text: string, media: string[]) {
  const form = new FormData();
  form.set("chat_id", c.chat);
  if (!media.length) {
    form.set("text", text);
    form.set("link_preview_options", '{"is_disabled":true}');
    return { method: "sendMessage", form };
  }
  const album = media.map((url, i) => {
    const key = media.length === 1 ? "photo" : "image" + i;
    form.set(
      key,
      new Blob([Buffer.from(url.split(",")[1], "base64")], {
        type: "image/jpeg",
      }),
      key + ".jpg",
    );
    return {
      type: "photo",
      media: "attach://" + key,
      ...(!i ? { caption: text } : {}),
    };
  });
  if (media.length === 1) form.set("caption", text);
  else form.set("media", JSON.stringify(album));
  return { method: media.length === 1 ? "sendPhoto" : "sendMediaGroup", form };
}
export async function send(
  token: string,
  c: Channel,
  text: string,
  media: string[],
) {
  const { method, form } = payload(c, text, media);
  const result = await telegram(token, method, form);
  const messages = [result].flat();
  if (!messages.length || messages.some((m) => !Number.isInteger(m.message_id)))
    throw Error("Missing receipt");
  return messages.map((m) => m.message_id).join(",");
}
