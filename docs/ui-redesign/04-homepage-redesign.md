# 04 – Homepage and tool discovery

## Structure

```text
Laptop                                        Phone
┌──────────────────────────────────────┐      ┌──────────────────┐
│ ChlatWork         Apps  EN  ☾  You   │      │ ChlatWork EN ☾ ○ │
│ What do you want to do today?        │      │ Question         │
│ [ Search                        ⌘K ] │      │ [ Search       ] │
│ four example tasks                   │      │ examples →       │
│ Your tools  ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢          │      │ ▢ ▢ ▢ ▢          │
│ Apps              │ All tools        │      │ ▢ ▢ ▢ ▢          │
│ ▢ Name            │ tabs             │      │ Apps ▢ ▢ ▢ ▢     │
│   what it does    │ ▢ Tool  ▢ Tool   │      │ All tools        │
└──────────────────────────────────────┘      │ Home [Search]Apps│
                                              └──────────────────┘
```

| Measure | Today | Prototype* |
|---|---|---|
| Search position, laptop | 446 px | 231 px |
| Search position, tablet | 602 px | about 210 px |
| Tools visible on first laptop screen | 0 of 8 fully | 8, plus the start of apps and all tools |
| Focus stops before search | 26 | 5 |

*Includes the prototype's own 42 px control bar.

## Navigation

- Desktop: logo, Apps, language, theme, account. A compact search appears once the main one scrolls away.
- Tools, Guides and About move: Tools is on the homepage and in search, Guides and About are in the footer and search. **Keep their links server-rendered** so search engines still find them.
- Apps lists all 11 products with icons, using `destination()` for subdomains and `websiteEnabled()` for feature flags. It appears in the product header too, so every app can reach every other app.
- Language and theme become shared `.chlatwork.com` preference cookies. Existing saved choices are read first and migrated.

## Search

One palette replaces the two searches. It opens from the field, the bottom bar or Cmd/Ctrl + K.

| Need | Behaviour |
|---|---|
| Khmer | Keep vowels and subscripts; drop zero-width characters |
| Both languages | Always match Khmer, English and aliases, whatever the interface language |
| Products | All 11 are included |
| Ranking | Exact name, name start, word start, inside Khmer name, alias, description; recent use breaks ties |
| Typos | One edit for short Latin words, two for words over seven letters. None for Khmer yet |
| Keyboard | ↑ ↓ Enter Esc; combobox and listbox roles; ignores Enter during text composition |
| Empty query | Recent tools, or popular on a first visit |
| No match | Say so, then offer three common tools |

Guides, posts and pages stay searchable as a second group below tools.

Prototype results:

| Query | Live today | Prototype |
|---|---|---|
| `ម្ហូប` | Merge PDF, HTML to PDF, Lucky Draw | Food |
| `ចែកលុយ` | PayBack, Stopwatch, Kla Klok | Jek Luy, PayBack |
| `prephub` | nothing | PrepHub |
| `comprss` | nothing | Compress image |
| `khmer calender` | nothing | Khmer Calendar |
| `expense` | PayBack, then Expense Tracker | Expense Tracker, then PayBack |

28 queries are checked by the prototype script. They should become the first real test file for search.

## Personalization without login

- Guests' recent and saved tools stay in `localStorage` as tool keys only. Never inputs or results.
- On sign-in, offer to merge guest favorites into the account. Do not merge silently.
- The dock shows saved, then recent, then popular, always eight. It does not re-order while the page is open.
- Popular uses the existing endpoint. The random fill is replaced by the fixed curated list.
- Subdomain visits cannot be read from guest storage on the main site. That needs an account.
- "Clear recent tools" goes in the account and cookie settings.

"Contextual recommendations" stays small: PayBack and Jek Luy point to each other, and image tools suggest the usual next step, such as compress then PDF. No opaque recommendation engine.

## Copy

Existing Khmer strings are reused. These prototype strings are **new and need a native review** before use: ឧបករណ៍របស់អ្នក, ត្រឡប់ក្រោយ, បានដកចេញ, ប្តូរពន្លឺ, សាកល្បងឧបករណ៍ទាំងនេះ, and the app descriptions. All production text goes in `app/locales/en` and `app/locales/km`.
