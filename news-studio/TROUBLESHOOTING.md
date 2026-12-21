# Troubleshooting

- **No stories** — Check the source is enabled, public, direct HTTPS and
  returns RSS or Atom rather than a web page. Redirects, robots restrictions,
  private DNS answers and oversized responses are rejected. Respect retry
  delays. Do not use logged-in URLs or paywall workarounds.
- **Draft missing** — Check ChlatWork sign-in, Creator credits, API version and local usage. A cycle
  attempts one story. Look for duplicate status or Failed Jobs. Confirm
  provider usage before manually regenerating a failed request.
- **No photograph** — Check republication rights, robots rules and JPEG/PNG
  availability. Invalid, oversized or unavailable images use a branded card.
  Select Album to include up to five available photographs.
- **Cannot publish** — Check the bot is an administrator and test the channel.
  Save a shorter draft if the final post exceeds 1,024 UTF-16 units for photos
  or 4,096 for text. Check the channel category, posting interval, daily cap,
  source status and automation switch. A future scheduled time is local.
- **Uncertain** — Search Telegram for the headline and source link. Choose
  Mark as delivered if it exists. Only retry after confirming it is absent.
- **Telegram token unavailable** — Use the original OS profile or import a replacement.
  Never paste keys into a draft, issue, log or screenshot.
- **Windows packaging on Apple Silicon** — An Intel-only makensis can fail
  with error -86. Use native Homebrew NSIS or run the Windows build on Windows.
  The NSIS launcher can be PE32 while the installed application is x64.
