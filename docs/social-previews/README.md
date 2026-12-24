# Share previews

The card that Facebook, Telegram, LinkedIn, Discord and X show when someone shares a ChlatWork page.

- `gallery.html` shows every picture; open it in a browser.
- `routes.md` lists which page uses which picture.

## How it works

| Part | File |
| --- | --- |
| Which pages have a picture, and which robot | `app/data/social-pages.ts` |
| Addresses, languages and privacy rules | `app/lib/social-preview.ts` |
| Tags in the first HTML response | `app/plugins/social-preview.server.ts` |
| Drawing the pictures | `scripts/generate-social-images.mjs`, `scripts/social-images/` |
| List of drawn pictures (generated) | `app/data/social-images.ts` |

Pages keep setting their own title and description. The plugin completes the card on the server, because chat apps
never run scripts. It also replaces duplicates, so one page cannot send two pictures.

A Khmer card is the plain address; an English card has `?lang=en`. The address decides the language of the page too.

## Add a tool or change its text

1. Add the tool as usual. An indexable page joins by itself, and `/tools/<key>` uses the robot drawn for `<key>`.
   To pick another robot, add one line to `ROBOTS` in `app/data/social-pages.ts`.
2. Start the site (`npm run dev`), then run `npm run og:generate`. Only changed pictures are drawn again. It needs Google Chrome.
3. Commit `public/og`, `app/data/social-images.ts` and this folder.

`tests/social-preview.test.ts` fails when a public page has no picture.

| Command | Use |
| --- | --- |
| `npm run og:generate -- --only /tools/qr` | Draw some pages |
| `npm run og:generate -- --force` | Draw all again |
| `npm run og:check` | Fail when a picture is out of date |
| `npm run og:verify -- --base https://chlatwork.com` | Read every page as five chat apps do |

## Deployment

- The pictures are ordinary files in `public/og`, so Vercel serves them without a function or a browser.
- Each address ends in a version (`?v=…`) that changes with the picture, so chat apps fetch it again only then.
- `NUXT_PUBLIC_DOMAINS_MAIN_ORIGIN` must be the public `https://` origin.
- Chat apps cannot open a preview deployment that asks for a login.
- An app that has already seen a link keeps its old card until its cache expires. Facebook's Sharing Debugger and
  Telegram's @WebpageBot refresh one address at a time.

## Privacy

Invitations (`/i/…`), shared PrepHub links, accounts and other workspaces always use the site's own title, text and
picture. A card's address never includes query values other than `lang`.
