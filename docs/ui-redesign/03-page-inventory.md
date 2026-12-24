# Page inventory

98 page files. Every one uses the shared header, footer, frame and tokens. **Verified** means it was opened and looked at in a browser; **Implemented** means it inherits the design but was not viewed, mostly because it needs a session or a real record.

- Verified: 76 of 98 (78%)
- Implemented, not viewed: 22 of 98 (22%)

"Functional Test" means the tool itself was used in the browser. Unit tests are listed in the visual QA report.

| Route | Redesigned | Desktop | Mobile | Dark Mode | Motion | Functional Test | Status |
|---|---|---|---|---|---|---|---|
| `/about` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/account` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/account-link` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/admin/appearance` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/admin/bots` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/admin` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/admin/tools` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/bot/account` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/bot/groups/[id]` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/bot/groups` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/buy-me-coffee` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/cockroach` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/contact` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/cookies` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/creator/[...slug]` | Yes | Yes | Yes | Shared tokens only | Chlat + shared | Not run | Verified |
| `/creator/admin/credits` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/creator/credits` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/creator/history/[id]` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/creator` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/developer-commands` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/developer-guides/[guideSlug]` | Yes | Yes | Yes | Shared tokens only | Shared | Not run | Verified |
| `/developer-guides` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/disclaimer` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/dont-get-mad` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/editorial-policy` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/food` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/guides/[guideSlug]` | Yes | Yes | Yes | Shared tokens only | Shared | Not run | Verified |
| `/guides` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/how-to-[guideSlug]` | Yes | Yes | Yes | Shared tokens only | Shared | Not run | Verified |
| `/i/[token]` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/` | Yes | Yes | Yes | Yes | Chlat + shared | Yes | Verified |
| `/jekluy` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/km` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/link` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/link-alias` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/login` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/love-probation` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/m/[slug]` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/moment/[slug]` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/moments/[id]/edit` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/moments/create` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/moments` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/most-annoying` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/our-story` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/personal` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/portfolio` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/posts/[postSlug]` | Yes | Yes | Yes | Shared tokens only | Shared | Not run | Verified |
| `/posts` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/prephub/[id]` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/prephub/[id]/review` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/prephub` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/prephub/shared/[token]` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/pricing` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/privacy-policy` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/services/invoice-generator` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/tasks` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
| `/terms` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/tools/[categorySlug]` | Yes | Yes | Yes | Shared tokens only | Chlat + shared | Not run | Verified |
| `/tools/barcode` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/base64` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/calculator` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/compress-pdf` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/tools/cron-explainer` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/expense-tracker` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/tools/hash-generator` | Yes | Yes | Yes | Yes | Chlat + shared | Yes | Verified |
| `/tools/html-to-pdf` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/image-compress` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/image-to-pdf` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/invoice-to-pdf` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/json-formatter` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/jwt-decoder` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/khmer-calendar/date/[date]` | Yes | Yes | Yes | Shared tokens only | Shared | Not run | Verified |
| `/tools/khmer-calendar` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/tools/khmer-unicode-fixer` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/kla-klok` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/lucky-draw` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/merge-pdf` | Yes | Yes | Yes | Yes | Chlat + shared | Open and back only | Verified |
| `/tools/password-generator` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/payback-calculator` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/pdf` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/pdf-to-jpg` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/qr` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/regex-tester` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/remove-pdf-pages` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/reorder-pdf-pages` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/scan-barcode` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/scan-qr` | Yes | Yes | Yes | Yes | Chlat + shared | Yes | Verified |
| `/tools/split-pdf` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/stopwatch` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/text-to-pdf` | Yes | Yes | Yes | Yes | Shared | Not run | Verified |
| `/tools/text-to-voice` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/unix-timestamp` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/url-encoder` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/uuid-generator` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/wifi-qr` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/tools/youtube-downloader` | Yes | Yes | Yes | Yes | Chlat + shared | Not run | Verified |
| `/u/[slug]` | Yes | Not viewed | Not viewed | Shared tokens only | Shared | Not run | Implemented |
