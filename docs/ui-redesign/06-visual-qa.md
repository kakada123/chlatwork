# Visual QA

Checked in Chrome through Playwright, against the development server, on 24 December 2026.

| Check | Result |
|---|---|
| Homepage at 0–100% scroll, 1440 light and dark, 390 light and dark | Looks right |
| Scrolling up | Story returns; repeated positions draw the same picture |
| Scrolling speed | Median frame 16.7 ms, 95th percentile 16.8 ms (one desktop machine) |
| Layout shift on the homepage | 0.056 after a fix (was 0.128) |
| Hover, open a tool, Back | Character acts and flies; scroll, filter and focus return |
| Touch | One tap opens the tool |
| Reduced motion | Still picture; nothing hidden |
| JavaScript off | Title, search and 49 links visible |
| Real states | Failed QR scan shows error; hash shows success |
| All 68 characters, light and dark | Looks right |
| Mascot against page content, 1440 and 390 | See the final report |

**Not checked:** Safari and Firefox, a real phone, a screen reader, and pages that need a real session or record.

**Known console errors, older than this work:** `/api/appearance` returns 500 locally, Google sign-in origin, Telegram script blocked by the security policy.
