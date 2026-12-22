# Troubleshooting

- **Nothing runs automatically** — Check that automation is resumed and the workflow
  is on in Automation Settings. The dashboard shows each worker's state, last error
  and next run. Work stops while the computer sleeps or the app is closed.
- **No stories** — Check the source is enabled and its category is on. RSS sources
  must return RSS or Atom. Use Find feeds for a normal website. Robots restrictions,
  private DNS answers, redirects and oversized responses are rejected. A failing
  source waits longer after each error. Do not use logged-in URLs or paywall
  workarounds.
- **Find feeds returns nothing** — The site may not publish a feed or may block
  automated access. Try its feed address directly or the Public website type.
- **Reddit, YouTube, Facebook or TikTok fails** — Import the credential again and
  check its permissions and quota. TikTok user tokens expire daily.
- **Draft missing** — Check ChlatWork sign-in, Creator credits, the request cap, the
  credit budget and the minimum score. Look for duplicate status or Failed Jobs.
  Confirm usage before regenerating a failed request.
- **Every new format fails but News summary works** — The server has not received the
  updated Creator API. Deploy it, or use News summary, Professional, Medium, Khmer.
- **A draft waits although approval is off** — Open it to see the flags. Weak
  attribution, sensitive topics, unmatched numbers and viral claims always need a
  person. The sensitive-topic rule also matches many horror stories.
- **An approved post is not published** — Check that automatic publishing is on
  globally and for the channel, then the hours, days, categories, gap and limits.
  Otherwise use Publish now or a schedule.
- **A scheduled post returned to approval** — It was missed for longer than the grace
  period. Choose a new time. Automation Settings can publish missed posts instead.
- **Blocked** — The source is set to Discovery and scoring only. Change it only if its terms allow
  republication.
- **No photograph** — Check republication rights, robots rules and JPEG/PNG
  availability. Invalid, oversized or unavailable images use a branded card.
  Select Album to include up to five available photographs.
- **Cannot publish** — Check the bot is an administrator and test the channel.
  Shorten the draft if the final post exceeds 1,024 UTF-16 units for photos or 4,096
  for text.
- **Check delivery** — Search Telegram for the headline and source link. Choose
  Mark as delivered if it exists. Only retry after confirming it is absent.
- **Credential unavailable** — Use the original OS profile or import a replacement.
  Never paste keys into a draft, issue, log or screenshot.
- **Windows packaging on Apple Silicon** — An Intel-only makensis can fail
  with error -86. Use native Homebrew NSIS or run the Windows build on Windows.
  The NSIS launcher can be PE32 while the installed application is x64.

## Return to version 1.x

1. Quit the studio from the tray.
2. In the application data folder `chlatwork-news-studio`, move `news.sqlite`,
   `news.sqlite-wal` and `news.sqlite-shm` to a safe place.
3. Copy `news-before-v3.sqlite` to `news.sqlite`.
4. Open version 1.x.

Work done after the upgrade stays only in the files you moved. Before resuming
automation, compare the publishing queue with Telegram, because posts sent after the
upgrade appear unsent in the backup.

The backup is written once and is not replaced by later upgrades.
