# Architecture

## Boundaries

Vue 3, Tailwind and PrimeVue run locally in a sandbox with no Node access.
The preload exposes a single typed function. The main process checks the
sending frame and validates each discriminated command with strict Zod objects.
Remote content never becomes renderer navigation. Chromium renders the separate
1080 × 720 card page with local Google Sans and Noto Sans Khmer. The card page
receives escaped text and image bytes, with no IPC bridge. Telegram receives
re-encoded JPEGs as multipart uploads rather than remote image URLs.

The Electron main process owns the OS-backed encryption API and SQLite file
in Electron userData. The Telegram token and source credentials use OS-backed
encryption. The renderer learns only whether each one exists. Content, drafts,
channel identifiers, job history and reviewed media are local plaintext. Protect
this profile and its backups. On macOS the OS keychain protects the encryption
key. On Windows protection is bound to the current user via DPAPI.

The npm package name and `appId` still say News Studio. Electron derives the data
folder and keychain entry from them, so renaming them would orphan existing
workspaces. Stored category and status identifiers are kept for the same reason.
Only their labels changed.

| File | Responsibility |
| --- | --- |
| `contracts.ts` | Zod schemas, identifiers, labels, IPC commands |
| `engine.ts` | Workflows, job transitions, limits, persistence |
| `policy.ts` | Default settings, channel overrides, settings summary |
| `adapters.ts` | One adapter per source type, feed discovery |
| `discover.ts` | Guarded downloads, feed and page parsing |
| `viral.ts` | Scoring |
| `time.ts` | Time zones, publishing hours and days |
| `creator.ts`, `account.ts` | ChlatWork AI requests and session |
| `media.ts` | Image validation and cards |
| `log.ts` | Structured log |
| `main.ts` | Electron lifecycle, vault, IPC, ports |

## Workflows

A 15-second tick offers work to four workers. Each has its own lock, clock, error
and settings. A failure is recorded on that worker and does not stop the others.

| Worker | Claims |
| --- | --- |
| Discovery | Enabled sources, when the discovery interval has passed |
| Generation | Stories over the minimum score, and channel-specific versions |
| Publishing | Approved posts, and unflagged drafts where approval is off |
| Schedule | Scheduled posts at their time, and Publish now requests |

Approval is a state rather than a worker. `jobs.origin` records whether a post
belongs to the automatic, scheduled or manual path, so a scheduled post is never
sent early by automatic publishing and a retry stays on its original path.

`resolvePolicy` returns one channel's effective settings from the global ones and
its overrides. The settings summary uses the same function as the publisher.
Channels saved before version 2 have no `inherit` field and count as custom.
Unreadable automation settings fall back to defaults, which never publish.

Interval publishing keeps one slot per channel. An empty queue leaves the slot
open. Slots missed during sleep are not replayed, and a pass publishes at most one
post per channel. Punctual schedules ignore the automatic gap but still count
toward hourly and daily limits. Overdue schedules are held for review, or sent
with a gap of at least one minute if catching up is enabled.

## Job states

| Stored | Label | Next |
| --- | --- | --- |
| Preparing, Generating | Processing | Review, Auto or Failed |
| Review | Pending approval | Approved, Scheduled, Queued, Dismissed |
| Approved, Auto, Queued | Approved, Ready to publish | Sending |
| Scheduled | Scheduled | Sending, or Review if missed |
| Sending | Publishing | Published, Retry, Failed, Uncertain |
| Retry | Retrying | Sending |
| Uncertain | Check delivery | Published or Queued, by a person |
| Blocked | Blocked | Review rules apply if the source changes |
| Dismissed, Published | Rejected, Published | Final |

A worker claims a post by updating its status with the expected status and version
in the same statement. Every edit, approval or reschedule increments the version,
so a change made during media preparation cancels that send. Deliveries to one
channel are serialized.

Telegram has no general idempotency key for sends. A timeout, malformed response,
server failure or restart during Sending gives Uncertain, which is never retried
automatically. Explicit 429 responses pause every channel and back off up to five
attempts.

## Sources and scoring

Each adapter returns normalized articles. `sourcePatterns` limits platform sources
to their official endpoint. To add one, extend `sourceKinds`, `sourcePatterns`,
`adapters` and `sourceOptions`. Credentials travel in headers, not URLs.

Downloads allow only HTTPS on the standard port, validate DNS results, pin a public
address, reject redirects, enforce size and time limits, consult robots rules for
pages and space requests per origin. Feed discovery follows a few redirects, with
every hop checked again. Conservative disallow matching can reject pages that have a
more specific Allow exception. A failing source backs off exponentially on its own.

URLs drop common trackers. Title fingerprints and character trigrams detect the same
topic across sources. AI also compares against up to 20 earlier items. Duplicates
stay visible, create no posts, and add their publisher to the original as
corroboration. Deleted items keep their row so discovery does not restore them.

The viral score is a weighted average from 0 to 100. Weights are adjustable from 0
to 10.

| Factor | Default weight | Basis |
| --- | --- | --- |
| Engagement | 3 | Measured platform counts |
| Velocity | 3 | Measured growth, search traffic or other publishers |
| Freshness | 2 | Measured age |
| Cambodia relevance | 2 | Rule |
| Share, comment, emotion, value | 1 each | Category rule, then AI estimate after generation |
| Originality | 1 | Rule |

The interface labels each factor as measured, rule-based or AI-estimated. A missing
measurement is omitted from the average rather than counted as zero. The score is a
ranking aid and does not predict reach.

## AI generation

The main process checks the account through `/api/auth/me` using an isolated
persistent Electron session and posts article text with earlier candidates to
`/api/creator-ai/posts/generate`. NestJS authenticates the user, reserves the
standard POST price, validates structured results and refunds failures through the
Creator path.

`news.studio` carries the format, length and category. It is omitted for the 1.x
combination, which keeps the original request. `studio-prompt.ts` on the server
builds the other prompts. Source text is sent as untrusted JSON, separate from
instructions. Fiction is marked by the server response and labelled in the caption.

A usage record is written before each request, so parallel requests cannot exceed the
cap. The same item reuses its reservation key after a failure, letting the server
return a result that was already paid for. Interrupted or invalid responses need a
human retry. Requests are at least 10 seconds apart.

Risk rules run after generation, after edits and again before an automatic send.
They cover attribution, age, sensitive topics, unmatched numbers and viral claims.
They cannot guarantee accuracy.

## Persistence and migrations

`PRAGMA user_version` selects the migrations to run. Each runs in a transaction.

| Migration | Change |
| --- | --- |
| 001 | Initial schema |
| 002 | Per-post captions and approved photos |
| 003 | `jobs`: origin, approved, version, draft. `stories`: found, fingerprint, deleted, virtual feed and score. `usage`: credits. Four indexes |

Migration 003 only adds columns. The one value it derives is `origin`, set to
`schedule` for posts already scheduled or retrying. An `upgraded` marker tells the
engine to seed `config.automation` from existing behavior instead of new-workspace
defaults. The main process first copies the database with `VACUUM INTO` to
`news-before-v3.sqlite`.

`003.down.sql` returns the schema to version 2 for development. It drops channel
versions and automation settings and moves newer states to Review. Down migrations
001 and 002 delete data and are only for disposable databases. To restore a real
workspace, use the backup file.

A unique story and channel pair prevents repeated jobs. Do not mix numeric IDs and
usernames for the same destination. Usage records are kept for 30 days. Prepared
media is cached by job and layout, and cleared after publishing or dismissal.

## Lifecycle and logs

Quitting stops new claims and waits up to 10 seconds for requests in flight. After
sleep the tick waits 20 seconds for networking. On restart, interrupted sends become
Uncertain and interrupted AI requests need a manual retry.

`logs/studio.log` in the data folder holds JSON lines with event names, identifiers
and outcomes. It contains no content or credentials and keeps one rotated file.

## Telegram sender

The server-backed sender binds the channel's numeric ID and signed-in account
on save. CreatorChannelController uses the existing bot profile and linked
social account. It checks current Telegram channel permissions for the human
and the Creator bot before publishing. The backend builds a single sendPhoto
multipart request for one image and its caption. Text and albums use separate
Telegram methods. The optional custom bot mode sends directly using the local
vault. The two senders do not silently fall back to each other.

## Moving the scheduler to NestJS

`engine.ts`, `policy.ts`, `viral.ts` and `time.ts` have no Electron import. Supply
the engine's Ports for discovery, metadata, authenticated Creator requests, media,
Telegram, credentials and logging from a Nest provider. Replace safeStorage with
server-managed encryption, implement a headless Chromium media worker, and use a
single scheduler owner. Worker locks and channel queues are held in memory, so before
scaling out move them, job transitions and rate counters into shared transactions
with worker leases and tenant-scoped uniqueness. Avoid running both schedulers
against one channel during cutover.
