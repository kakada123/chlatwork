import type { CredentialKind } from "./contracts.ts";

export const credentialLabels: Record<CredentialKind, string> = {
  bot: "Telegram bot token",
  reddit: "Reddit app credential (client_id:secret)",
  youtube: "YouTube Data API key",
  facebook: "Facebook Page access token",
  tiktok: "TikTok user access token",
};
const rules: Record<CredentialKind, { name: string; format: RegExp }> = {
  bot: { name: "TELEGRAM_BOT_TOKEN", format: /^\d{5,16}:[\w-]{25,100}$/ },
  reddit: { name: "REDDIT_CREDENTIAL", format: /^[\w-]{10,40}:[\w-]{20,60}$/ },
  youtube: { name: "YOUTUBE_API_KEY", format: /^[\w-]{30,60}$/ },
  facebook: { name: "FACEBOOK_PAGE_TOKEN", format: /^[A-Za-z0-9]{40,500}$/ },
  tiktok: { name: "TIKTOK_ACCESS_TOKEN", format: /^act\.[\w.!%*-]{20,500}$/ },
};
export function parseCredential(kind: CredentialKind, clipboardText: string) {
  const label = credentialLabels[kind];
  const text = clipboardText.trim();
  if (!text)
    return { error: "Clipboard is empty. Copy your " + label + " first." };
  // Never select one entry from a pasted configuration or forward its contents to the UI.
  if (text.length > 650 || /[\r\n\u2028\u2029]/.test(text))
    return { error: "Copy only one " + label + " on a single line." };

  const assignment = new RegExp(
    "^(?:export\\s+)?" + rules[kind].name + "\\s*=\\s*",
    "i",
  );
  const value = text
    .replace(assignment, "")
    .replace(/^(["'`])(.+)\1$/, "$2")
    .trim();
  // TikTok tokens may legitimately contain an asterisk.
  if ((kind === "tiktok" ? /[•…]/ : /[*•…]|\.\./).test(value))
    return {
      error:
        "Copy the full " +
        label +
        " using the provider's Copy button. Masked values cannot be imported.",
    };
  if (!rules[kind].format.test(value))
    return {
      error: "Copy the complete " + label + " without spaces, labels or URLs.",
    };
  return { value };
}
export const parseBotToken = (text: string) => parseCredential("bot", text);
