# ChlatWork News Studio

A local Khmer editorial queue for Mac and Windows. AI generation requires the updated
ChlatWork Creator API. Network collection and publishing start disabled.
Use only feeds whose terms permit the intended processing and republication.

## Run from this checkout

Use Node 22.22+ and npm. From the repository root, install dependencies for
the web workspace (Playwright), desktop and, for local backend testing, API.
Skip installs for workspaces already installed.

```sh
npm ci --ignore-scripts
npm ci --prefix api --ignore-scripts
npm ci --prefix news-studio
npm run news
```

## Backend compatibility

The hosted client uses https://chlatwork.com. Deploy the NestJS changes that
accept TELEGRAM on the existing POST /api/creator-ai/posts/generate proxy before
using generation in the installed app. Enable the existing Creator service and
Gemini provider on the server. Older API versions reject the new format.
There is no desktop provider fallback. The shared Telegram bot also requires
the updated Nuxt proxy and NestJS controller for the authenticated POST routes
`/api/creator-ai/telegram/check` and `/api/creator-ai/telegram/publish`.
The server uses its existing CREATOR_TELEGRAM_BOT_TOKEN configuration.
No production deployments are performed by the desktop build.

To run locally, start the configured development API and web app in separate
terminals using `npm run dev:api` and `npm run dev`, then run
`npm --prefix news-studio run local`. This targets localhost port 3001 with
a separate desktop profile. The ordinary news command uses the hosted site.

## First use

1. In **News Sources**, enter a direct public HTTPS RSS or Atom URL, publisher
   and category. Review terms and confirm permission. Leave image rights off
   unless every image is cleared for your channel, including attribution and
   watermark requirements. A card replaces photographs by default. Review
   the feed and its linked domains before trusting it. No third-party feeds
   are enabled by default.
2. In **AI Settings**, sign in to ChlatWork. The desktop uses your signed-in
   Creator account and existing POST credit price. Review the rolling request
   cap, pending stories and account balance before resuming automation.
   A local attempt can count even if the server rejects or refunds it.
   News Studio 1.1 no longer accepts or uses a desktop Gemini key. Old encrypted
   values are left untouched. Disconnect clears this app's ChlatWork session,
   leaving the local newsroom, bot settings and publishing queue in place.
3. In **Telegram Channels**, choose ChlatWork Creator Bot. Enter the channel
   handle or ID, test the connection and save. The linked Telegram account
   needs approved Creator bot access. Both the user and the bot need permission
   to post. Testing does not publish anything. Existing custom bot channels
   retain their sender until changed. The optional My own bot mode uses a
   locally encrypted personal token. Keep one channel entry per destination.
   Choose categories, spacing and a rolling 24-hour limit. Leave automatic
   publishing off while testing.
4. Choose **Collect now**. This runs discovery and processes one pending
   article if configured, even while paused. Check News Feed and Drafts.
   Review the original URL, title, names, numbers and claims independently.
   Edit and save the Khmer copy, then select its channel for Telegram preview.
   New channels default to **Photo + short caption**. This sends a single
   image with plain Khmer text below it. Use Choose photo for an authorized
   JPEG or PNG up to 5 MB. Save caption updates only that channel's post and
   resets approval. Keep required source attribution in the caption or choose
   Photo + full news for automatic attribution, links and hashtags. Video
   attachments are outside this release.
5. **Approve & publish** sends immediately subject to channel limits.
   Schedule uses local time. Start automation for continued collection, AI
   processing, retries and scheduled delivery. Auto-publish only after testing
   each selected category in a private channel. A provider and rule-based
   review flag is not independent fact-checking.
6. Closing or minimizing keeps the tray running. Quit from the tray to exit.
   Use launch at login from the installed application. Sleep and shutdown
   suspend work. Overdue jobs resume after startup if automation was enabled.

## Verification and packaging

```sh
npm run news:test
npm --prefix news-studio run smoke
npm run news:build:mac
npm run news:build:win
```

Tests use an isolated SQLite database and mocked services. The smoke test
runs a real desktop window in a temporary profile with fixture data. Run
the Mac build on Apple Silicon. The Windows target is x64 NSIS. On Apple
Silicon without Rosetta the build script uses native Homebrew makensis if
installed. Outputs are under `.tmp/news-release/`. The local Mac build is
ad hoc signed and the Windows build unsigned. Before public distribution
configure Developer ID, hardened runtime, notarization and Windows signing,
then verify installation and updates on clean machines.

See [architecture](ARCHITECTURE.md) and [troubleshooting](TROUBLESHOOTING.md).
