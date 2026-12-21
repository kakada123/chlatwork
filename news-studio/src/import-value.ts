export function parseBotToken(clipboardText: string) {
  const label = "Telegram bot token";
  const text = clipboardText.trim();
  if (!text)
    return { error: "Clipboard is empty. Copy your " + label + " first." };
  // Never select one entry from a pasted configuration or forward its contents to the UI.
  if (text.length > 650 || /[\r\n\u2028\u2029]/.test(text))
    return { error: "Copy only one " + label + " on a single line." };

  const assignment = /^(?:export\s+)?TELEGRAM_BOT_TOKEN\s*=\s*/i;
  const value = text
    .replace(assignment, "")
    .replace(/^(["'`])(.+)\1$/, "$2")
    .trim();
  if (/[*•…]|\.\./.test(value))
    return {
      error:
        "Copy the full " +
        label +
        " using the provider's Copy button. Masked values cannot be imported.",
    };
  const valid = /^\d{5,16}:[\w-]{25,100}$/.test(value);
  if (!valid)
    return {
      error: "Copy the complete " + label + " without spaces, labels or URLs.",
    };
  return { value };
}
