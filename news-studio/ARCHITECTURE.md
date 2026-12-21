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
in Electron userData. The Telegram token uses OS-backed encryption. News, drafts, channel
identifiers, job history and reviewed media are local plaintext. Protect this
profile and its backups. On macOS the OS keychain protects the encryption key.
On Windows protection is bound to the current user via DPAPI.

## Collection and editorial control

A single scheduler checks due work every 15 seconds. Each enabled source has a
15-minute success interval and exponential failure backoff. The parser reads
the first 20 feed entries per pass and keeps up to 5,000 characters of source
text. Missing metadata can be supplemented from a public page's OG fields.
Only HTTPS on the standard port is allowed. The client validates DNS results,
pins a public address, rejects redirects, enforces size and time limits,
consults robots rules per origin and spaces requests. Conservative disallow
matching can reject pages that have a more specific Allow exception.

Ranking uses freshness at collection, numerical comment counts when provided,
and matching headlines or content from other publishers. These are local
signals, not measurements of global popularity. URLs drop common trackers.
Character trigrams compare against 300 recent originals. Gemini compares
against up to 20 earlier candidates. Duplicate stories remain visible but do
not generate delivery jobs. AI receives untrusted JSON separately from system
instructions. The main process checks the account via /api/auth/me using an isolated
persistent Electron session. It posts article text and up to 20 earlier
candidates to /api/creator-ai/posts/generate. The renderer gets connection
status only. NestJS authenticates the user and reserves the standard POST
price. Structured results are validated before completion. Failures follow
the Creator refund path. The same payload and article reuse a reservation
key until a confirmed refund advances its revision. No Gemini key or provider
SDK is required on desktop. A local usage record
is written before generation. Explicit rate limits pause further requests.
Invalid or interrupted responses require human retry. Provider flags, weak
evidence, sensitive topics, unrecognized numbers and viral stories require
review. These checks cannot guarantee accuracy or catch every disputed story.

## Persistence and recovery

New profiles install migration 001. Migration 002 adds job-specific captions
and approved image replacements to both existing and new workspaces. Rollback
scripts drop local data and are only for disposable databases, newest first. Back up a
closed profile before a schema change. A unique story/channel pair prevents
repeated jobs for that exact identifier. Do not mix numeric IDs and usernames
for the same destination. Channel changes reset pending deliveries to review.
Prepared media is cached by job and caption, format, rights, URLs and brand.
Successful and dismissed preview caches are cleared on a later cycle.
Recent views show up to 300 recent entries plus unresolved publishing jobs.

Jobs move from Review to Scheduled, or directly to Auto when enabled and
unflagged. The worker checks limits, claims Sending before the network call
and stores Telegram message IDs on success. Explicit 429 responses back off
with a bot-wide cooldown. A timeout, malformed response, server failure or
restart during Sending yields Uncertain. Telegram does not provide a general
idempotency key for these sends. Operators must reconcile uncertain deliveries.
The system deliberately avoids automatic replay in that state.

## Telegram sender

The server-backed sender binds the channel's numeric ID and signed-in account
on save. CreatorChannelController uses the existing bot profile and linked
social account. It checks current Telegram channel permissions for the human
and the Creator bot before publishing. The backend builds a single sendPhoto
multipart request for one image and its caption. Text and albums use separate
Telegram methods. An ambiguous API response requires manual verification.
The optional custom bot mode sends directly using the local vault. The two
senders do not silently fall back to each other.

## Moving the scheduler to NestJS

The Desk engine has no Electron import. Supply its Ports for collection,
metadata, authenticated Creator requests, media rendering, Telegram and key availability from a Nest
provider. Replace safeStorage with server-managed encryption, implement a
headless Chromium media worker, and use a single scheduler owner. Before
scaling out, move SQLite job transitions and rate counters into shared
transactions with worker leases and tenant-scoped uniqueness. Avoid running
both schedulers against one channel during cutover.
