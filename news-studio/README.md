# ChlatWork Viral Content Studio

A desktop studio for Mac and Windows that discovers content, scores its viral
potential, writes Khmer posts with ChlatWork AI and publishes them to Telegram.
News is one of 15 categories. The app was called ChlatWork News Studio before
version 2.0.

New workspaces start paused, with approval required and automatic publishing
off. Use only sources whose terms permit the intended processing and
republication.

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

## Upgrading from News Studio 1.x

The first launch upgrades the existing workspace in place. Sources, channels,
stories, drafts, schedules, history and the Telegram token are kept.

- Before the schema changes, the app writes `news-before-v3.sqlite` beside
  `news.sqlite`.
- Existing behavior is carried over. Drafts stay professional Khmer news
  summaries, approval rules stay per channel, and automatic publishing is on
  only if an enabled channel already published automatically.
- Channels saved earlier keep their own settings until you switch them to the
  global ones.
- The installer adds an application with the new name. Quit and remove the old
  ChlatWork News Studio application so both are not started at login. They share
  one data folder, `chlatwork-news-studio`, in the system's application data
  directory. Keep that folder.
- Version 1.x cannot be relied on to open an upgraded workspace. To go back,
  see [troubleshooting](TROUBLESHOOTING.md#return-to-version-1x).

## Backend compatibility

The hosted client uses https://chlatwork.com and the existing Creator endpoint
`POST /api/creator-ai/posts/generate`. There is no other AI provider or fallback.

| Generation settings | Needs |
| --- | --- |
| News summary, Professional, Medium, Khmer | The TELEGRAM post format. The request is unchanged from 1.x |
| Any other format, tone, length or language | The updated `api/src/creator-ai` module deployed |

New workspaces default to the Viral Khmer post format, so deploy the API first
or choose the first row in **Automation Settings**. An older API rejects the new
options and the item appears in Failed Jobs.

The shared Telegram bot uses the authenticated POST routes
`/api/creator-ai/telegram/check` and `/api/creator-ai/telegram/publish`. The
server uses its existing CREATOR_TELEGRAM_BOT_TOKEN configuration. Desktop builds
never deploy anything.

To run locally, start the development API and web app in separate terminals
using `npm run dev:api` and `npm run dev`, then run
`npm --prefix news-studio run local`. This targets localhost port 3001 with a
separate desktop profile.

## First use

1. **Content Sources**: add a source, review its terms and confirm permission.
   For a normal website address choose **Find feeds**. Leave image rights off
   unless every image is cleared for your channel. A branded card replaces
   photographs by default.
2. **AI Settings**: sign in to ChlatWork. Generation uses your Creator account and
   its existing POST credit price. Review your usage and account balance.
3. **Telegram Channels**: choose ChlatWork Creator Bot or your own bot, enter the
   handle or ID, test the connection and save. Both you and the bot need
   permission to post. Testing publishes nothing. Keep one entry per destination.
4. **Automation Settings**: set each workflow. The summary on the page describes
   what will happen before you save.
5. Choose **Discover now**, open a draft, check names, numbers and claims against
   the original, then approve, schedule or publish it.
6. Resume automation when a private test channel behaves as expected.

The app follows the system's light or dark mode.

Closing or minimizing keeps the app in the tray. Quit from the tray to exit.

**Desktop automation runs only while the app is open and the computer is awake.**
Nothing is discovered, generated or published during sleep or shutdown. Continuous
operation needs the scheduler moved to a server, described in
[architecture](ARCHITECTURE.md#moving-the-scheduler-to-nestjs).

## Sources

| Source | Credential | Notes |
| --- | --- | --- |
| RSS or Atom | None | Finds feeds from a normal website address |
| Public website page | None | Reads headline links from one page, respects robots rules |
| Google Trends | None | Official trending RSS by country. Raises matching stories |
| Wikipedia most read | None | CC BY-SA text needs attribution |
| Hacker News | None | Links to other publishers |
| Reddit | Reddit app `client_id:secret` | Commercial or AI use can need Reddit's written approval |
| YouTube popular videos | YouTube Data API key | Uses the free quota of your Google project |
| Facebook Page | Page access token with `pages_read_engagement` | Only Pages you manage |
| TikTok account | User token with `video.list` | Only your own videos. Tokens expire daily |

Copy a credential, then choose import on the source. It is encrypted by the
operating system, and the clipboard is cleared. The page shows whether each
integration is ready or needs a credential.

Sources set to **Discovery and scoring only** never supply posts. Their items cannot be generated,
approved or published. Google Trends, Hacker News, Reddit and YouTube suggest this
setting when you add them.

## Automation settings

**Pause all** stops every workflow. Buttons such as Discover now, Generate and
Publish still work while paused.

| Section | Settings | New workspace |
| --- | --- | --- |
| Discovery | On, interval, items per run | On, 15 minutes, 100 |
| Generation | On, immediate or interval, minimum score, items per run, parallel requests, daily credit budget, format, tone, length, language | On, immediate, 40, 5, 1, no budget, Viral Khmer post, Natural, Medium, Khmer |
| Approval | Require approval, always hold viral stories | Both on |
| Automatic publishing | On, immediate or interval, posts per interval, hourly and daily limits, minimum score, gap, hours, days, order, categories | Off, 30 minutes, 1, 4, 24, 50, 1 minute, all day, every day, highest score |
| Scheduled publishing | On, missed post handling, grace period | On, hold for review, 15 minutes |
| General | Time zone, enabled categories, score weights | Asia/Phnom_Penh, all, see architecture |

The daily AI request cap is on the same page. A daily limit counts the last 24
hours. Zero means no limit for the hourly, daily and credit settings.

Common setups:

| Goal | Approval | Automatic publishing | Scheduled |
| --- | --- | --- | --- |
| Fully automatic | Off | On | Optional |
| Discover often, publish slowly | Either | On, with a longer interval | Optional |
| Approve, then publish automatically | On | On | Optional |
| Only chosen times | Either | Off | On |
| Drafts only | On | Off | Off |
| Everything by hand | On | Off, with discovery and generation off | Off |

Turning approval off applies to new drafts and does not release every one. Items with weak attribution,
sensitive topics, numbers missing from the source or unconfirmed viral claims
still wait for a person. These checks do not replace fact-checking.

### Per-channel settings

A channel follows the global settings or uses its own approval, timing, limits,
minimum score, hours, format and caption template. Automatic publishing must also
be on globally. A channel with its own content format uses one more AI request per
item. Changing the layout, brand, template or sender returns its waiting posts to
review. Changing the timing does not.

**Only post with a real picture** stops the headline card from being used. A post
whose source has no usable or permitted photo waits in Approval Queue until you
choose one. Google Trends and Hacker News supply no photos, so they use the card.
**Leave out the article link** keeps the source name but not the address. Wikipedia
posts then name their license, CC BY-SA. **Leave out the source line** removes the
publisher as well, which some publishers and the Wikipedia license do not allow.
Changing any of these options returns waiting
posts to review.

Telegram limits photo captions to 1,024 characters. Use the Text layout for Long
content.

## Statuses

| Status | Meaning |
| --- | --- |
| Pending approval | Needs a person |
| Approved, Ready to publish | Waiting for the next publishing opportunity |
| Scheduled | Has a chosen time. Automatic publishing never sends it early |
| Retrying | Telegram asked the app to wait |
| Check delivery | The result is unknown. Look in Telegram before retrying |
| Blocked | The source allows discovery only |
| Rejected | Dismissed by a person |

## Analytics

Figures come from local records: items found, drafts, posts, failures, AI requests
and credits. AI usage covers 30 days. Telegram bots cannot read channel views or
reactions, so the app shows no engagement figures for published posts.

## Verification and packaging

```sh
npm run news:test
npm --prefix news-studio run smoke
npm run news:build:mac
npm run news:build:win
```

Tests use isolated SQLite databases and mocked services. The smoke test upgrades a
version 1 fixture and drives a real desktop window in a temporary profile. To test
a packaged app, pass its executable to `node tests/smoke.mjs`.

Run the Mac build on Apple Silicon. The Windows target is x64 NSIS. On Apple
Silicon without Rosetta the build script uses native Homebrew makensis if
installed. Outputs are under `.tmp/news-release/`. The local Mac build is ad hoc
signed and the Windows build unsigned. Before public distribution configure
Developer ID, hardened runtime, notarization and Windows signing, then verify
installation and updates on clean machines.

See [architecture](ARCHITECTURE.md) and [troubleshooting](TROUBLESHOOTING.md).
