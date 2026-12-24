# 06 – Mobile experience

| Home | Search | Apps | Dark |
|---|---|---|---|
| ![](screenshots/after-mobile.jpg) | ![](screenshots/after-mobile-search.jpg) | ![](screenshots/after-mobile-apps.jpg) | ![](screenshots/after-mobile-dark.jpg) |

## Bottom bar

**Home, Search, Apps, Account.** Search is widest because it is the fastest way to anything, and it sits under the thumb.

- Labels go from 10 px to 12 px, and contrast from about 4.0:1 to 5.9:1.
- The bar sits on the edge instead of floating, which gives back space and removes content showing around it.
- Tools leaves the bar because the homepage now holds the full list. `/tools` stays as it is for links and search engines.
- Quick Expense keeps its opt-in centre action for people who enabled it. Five items need a separate layout check at 360 px.
- Existing keyboard detection and safe-area spacing are kept.

Subdomain apps keep their own bottom navigation. Apps is reachable from their header.

## Search sheet

Opens with the keyboard ready. Results start directly under the field, at 60 px per row. The first result is selected, so the keyboard's Go key opens it.

## Cookie notice

One line of text and two equal buttons, placed in the page flow under the search area on first visit, so it covers nothing. Consent logic must not change. **Have the wording and choices checked before release**: today's notice offers settings and close, but no clear accept or decline.

## Tool pages

- Header: back, tool name, save. Today the name appears twice and Favorite takes its own row, so the tool starts about 230 px down. Target: 130 px.
- One main action. Keep it visible above the bottom bar once the form is valid.
- Say plainly what stays on the device, near the file picker.
- After success: the result, the main action (Download), Share, then one next step.

## Low-end phones and weak connections

| Budget, first visit | Today | Target |
|---|---|---|
| Fonts | 2.08 MB | 200 KB |
| Main script, compressed | 540 KB | 250 KB |
| Total transferred | about 3.2 MB | under 1 MB |
| LCP, mid-range Android on 4G | not measured | under 2.5 s |
| INP | not measured | under 200 ms |

System Khmer text shows immediately while the web font loads.

## Test on

360×800, 390×844 and 430×932; iPhone Safari with the bottom address bar; a low-end Android in Chrome; Telegram and Facebook in-app browsers; text enlarged to 200%; landscape with the keyboard open.
