# 01 – Current UI audit

Inspected 24 December 2026: the repository, plus the live site signed out. Homepage at 390×844, 768×1024, 1440×900 and 1920×1080; 20 routes on mobile, 8 on laptop, 8 product subdomains.

**Overall score: 5.5 / 10.** The base is tidy, the tools work and mobile has had real care. Finding things is the weak point, and finding things is this product's main job.

Not inspected: signed-in screens (Account, Tasks, PrepHub workspace, admin), real phones, Safari, screen readers. Timings came from one desktop network, so read them as weights, not as user-felt speed.

| Before: mobile | Before: laptop |
|---|---|
| ![](screenshots/before-mobile.jpg) | ![](screenshots/before-desktop.jpg) |

## What is there

- Nuxt 4, Vue 3, Tailwind 3, vue-i18n and `lucide-vue-next`. No animation library.
- 322 Vue files, 10 layouts, 35 enabled tools and 11 products on subdomains.
- Khmer is the default language, English is optional. Light, dark and system themes.
- `MobileLandingPage.vue` is the homepage at every width.

## Top 10 problems

| # | Problem | Evidence | Where |
|---|---|---|---|
| 1 | **Khmer search returns wrong tools.** | `ម្ហូប` (food) returns Merge PDF, HTML to PDF and Lucky Draw. `ចែកលុយ` also returns Stopwatch and Kla Klok. `normalizeSearchText` strips every character that is not a letter or number, and Khmer vowels and subscripts are *marks*. `ម្ហូប` becomes `ម ហ ប`, and three loose consonants match almost anything. | `app/lib/tool-search.ts` (no test file covers it) |
| 2 | **Homepage search cannot find ChlatWork's own products.** | `prephub`, `jekluy`, `creator`, `moment`, `food` and `tasks` all return nothing. The header search finds PrepHub and Tasks, but not Jek Luy or Food. | `HomeGlobalSearch.vue`, `default.vue` |
| 3 | **Search sits below 11 app links on tablet and laptop.** | Search starts at 446 px on a 900 px laptop screen and 602 px on tablet. It is the 27th focusable element. | `pages/index.vue`, `ProductDirectory.vue` |
| 4 | **The first visit downloads 2.08 MB of font.** | A 5 MB variable TTF, not subset, not WOFF2. It is about 60% of the page weight. | `main.css`, `app/assets/fonts` |
| 5 | **The main script is 540 KB compressed (2.19 MB raw).** | It contains both complete language catalogs, including developer commands and guide copy, on every page. | `app/lib/i18n.ts` |
| 6 | **The cookie notice covers the action people came for.** | On mobile it covers about 145 px just above the bottom bar on every page until closed. It hides popular tools, form buttons and the lucky-draw wheel. It is also the largest contentful paint. | `CookieConsent.vue` |
| 7 | **The 11 apps look identical.** | Same card, blue text and arrow; no icon, no description. On mobile they are collapsed above the logo. | `ProductDirectory.vue` |
| 8 | **Personalization needs an account.** | Recents load only when signed in. Tapping favorite sends a guest to login. | `useAccountFavorites.ts`, `useToolUsage.ts`, `default.vue` |
| 9 | **Dark mode has no depth.** | Page, card, control and muted card are all `#000000`. CSS overrides force about 20 different surface classes to black, so only borders separate things. | `main.css` |
| 10 | **Text is too small and too tight for Khmer.** | 110 lines use 9–11 px text. Bottom-bar labels are 10 px. Letter-spacing is negative on Khmer body (−0.096 px) and headings (−0.7 px), with heading line height 1.2. | `main.css`, `MobileBottomNav.vue`, others |

## More findings

**Navigation**
- The header has seven unranked links that mix products, content and company pages.
- At 768 px, Khmer labels wrap to two lines ([screenshot](screenshots/before-tablet.jpg)).
- Subdomain header, main header, Creator header and Khmer Calendar header are four different designs.
- Language and theme do not follow people to subdomains: `app-locale` is a host-only cookie and theme is in per-origin `localStorage`.

**Search behaviour**
- No typo tolerance: `comprss`, `expence`, `khmer calender` and `qrr` return nothing.
- No ranking: `expense` lists PayBack above Expense Tracker, because results follow registry order.
- No arrow keys and no Cmd/Ctrl + K. The empty state is a dead end.
- Search is implemented twice, with different results.

**Consistency**
- 431 distinct hex colors in Vue files; 4,119 `dark:` classes against 61 uses of the existing `--app-*` tokens.
- Both `slate` (2,408) and `gray` (626) are used as neutrals, plus `stone` and `zinc`. The default accent is `sky`, but `cyan` in dark mode.
- 20 corner-radius variants and over a dozen one-off shadows.
- Primary buttons are black, navy, sky, violet, rose and orange depending on the page.
- Khmer Calendar and YouTube Downloader have no icon and fall back to the same wrench. QR Scanner's icon is a plain scan line.
- PayBack Calculator and Jek Luy solve the same problem and never mention each other.

**Accessibility**
- Muted grays fail 4.5:1 almost everywhere: 4.01 for descriptions, 3.84 for the active nav label, 2.73 for the Favorite button, 2.66 for footer headings.
- Card favorite buttons are 28×28 px.
- No skip link. Mobile `/`, `/tools` and `/tools/expense-tracker` have two `h1`s in the page (some are visually hidden).
- `useColorMode` labels are hard-coded English for Khmer screen-reader users.

**Performance**
- `telegram-web-app.js` loads synchronously in the `<head>` of every page, although only Mini App users need it.
- 110–137 requests on a cold homepage load.
- Popular tools re-order after load. When data is thin, `shuffledToolKeys()` fills the row at random, so tools move between visits.

**Leftovers**
- `HeroSection`, `LandingFaq`, `LandingMomentsSection`, `LandingToolCard`, `LandingCTA`, `LandingDeveloperSection`, `LandingWhyUse` and `ToolCategorySection` are no longer rendered by any page; several are only read by tests.

## Scores

| Area | Score | Why |
|---|---:|---|
| Visual identity | 5 | Clean, but it could belong to any Tailwind site. Navy is the only ownable element. |
| Information hierarchy | 4 | Apps, search, categories and a campaign compete. The weakest list comes first. |
| Navigation | 5 | Predictable mobile bar; crowded desktop header. |
| Tool discovery and search | 3 | Broken in Khmer, incomplete in English. |
| Mobile usability | 6.5 | Good safe areas, keyboard handling and press states. Hurt by tiny labels and the cookie notice. |
| Individual tools | 7 | Focused, honest and private. Action styles differ from tool to tool. |
| Khmer experience | 5.5 | Broad translation and a good font. Spacing, size and search let it down. |
| Dark mode | 4 | Works without a flash, but flat. |
| Motion and feedback | 5 | Sensible, reduced-motion aware, mobile only. No shared timing. |
| Accessibility | 5.5 | Good labels and focus rings; contrast and target size fail. |
| Performance | 4 | No visible layout shift, but about 3.2 MB on a cold load. |
| Code consistency | 5 | Good central registries; styling is not centralized. |

## By audience

| Audience | What happens today |
|---|---|
| First-time visitor | Meets a list of product names with no explanation. |
| Returning user, signed out | Starts from zero each time. |
| Cambodian user | Reads Khmer comfortably, then searches in Khmer and gets wrong answers. |
| Non-technical user | Sees "JSON" suggested in the main search box. |
| Mobile user | Must close a cookie notice to see tools, on a multi-megabyte first load. |
| Developer | No keyboard shortcut, though 11 developer tools exist. |
| Content creator | Creator is one of 11 identical cards and is missing from homepage search. |

## Keep these

The tool registry and feature flags, no-flash theme script, subdomain policy, localization checks, privacy messaging, mobile keyboard handling, `prefers-reduced-motion` coverage and route skeletons.

## After the redesign

This audit describes the site before the work. For the current state see the [final report](07-final-report.md).
