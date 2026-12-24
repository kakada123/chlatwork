# 08 – Implementation roadmap

Each phase is a separate, reviewable change that can be released alone. Phase 0 was not in the brief: it fixes real faults without any redesign, so it should not wait.

Size: **S** a few files, **M** one area, **L** several areas with wide testing.

| Phase | Size | Risk | Depends on |
|---|---|---|---|
| 0. Fix search and page weight | M | Low to medium | – |
| 1. Foundation and tokens | M | Medium | – |
| 2. Shared components and icons | M | Low | 1 |
| 3. Navigation and app launcher | M | Medium | 2 |
| 4. Homepage | M | Medium | 2, 3 |
| 5. Search palette | M | Medium | 0, 2 |
| 6. Motion | S | Medium | 4, 5 |
| 7. Mobile | M | Medium | 3, 5 |
| 8. Tool pages | L | Medium | 2 |
| 9. Subdomain apps | L | High | 3, 8 |
| 10. Final quality pass | M | – | all |

Every phase must pass `npm test`, `npm run audit:i18n`, `npm run audit:khmer` and a production build, with screenshots at four sizes in both languages and themes. No phase needs a new runtime dependency.

## Phase 0 – Fix search and page weight

- **Objective:** make search correct and the first visit light, without changing the look.
- **Problems:** Khmer matching is broken, products are missing, the font is 2 MB.
- **Improvements:** new normalizer and ranking; products included; WOFF2 subsets; Khmer letter-spacing removed.
- **Files:** `app/lib/tool-search.ts`, `app/components/landing/HomeGlobalSearch.vue`, `app/layouts/default.vue`, `app/assets/css/main.css`, `app/assets/fonts/*`
- **Create:** `app/lib/app-catalog.ts`, `tests/tool-search.test.ts`
- **Reuse:** `PRODUCTS`, `useProductDomain`, `useFeatureAvailability`
- **Dependencies:** a one-off font subsetting tool on the developer's machine, not in the project.
- **Risks:** a subset missing a character. Keep the full font until Khmer samples have been compared.
- **Accept when:** the 28 prototype queries give the expected first result; fonts are 200 KB or less; Khmer samples look the same apart from spacing.
- **Test:** unit tests on queries, visual comparison, disabled tools stay hidden.

## Phase 1 – Foundation and tokens

- **Objective:** one source for color, type, space and motion.
- **Problems:** 431 hex colors, two neutral scales, flat dark mode.
- **Improvements:** `--cw-*` tokens, with old names as aliases.
- **Files:** `app/assets/css/main.css`, `tailwind.config.js`, `nuxt.config.ts` (theme color), `app/composables/useColorMode.ts`
- **Create:** `app/assets/css/tokens.css`
- **Reuse:** `--app-color-*` names, no-flash script
- **Dependencies:** none.
- **Risks:** aliases change pages not yet redesigned, especially dark mode.
- **Accept when:** both themes meet contrast targets; no unplanned change on 20 sampled routes.
- **Test:** contrast script, before/after screenshots, `color-mode` tests.

## Phase 2 – Shared components and icons

- **Objective:** build the parts once.
- **Problems:** six styles of main button; two tools share a wrench.
- **Improvements:** components from document 03; two-ink icons for all tools and apps.
- **Files:** `app/components/icons/ToolIcon.vue`, `app/lib/tool-icon-tones.ts`, `app/components/ui/ConfirmDialog.vue`, `app/components/tools/ToolFavoriteButton.vue`
- **Create:** `CwButton`, `CwIcon`, `CwSheet`, `CwTabs`, `CwToast` in `app/components/ui/`; `ToolRow` in `app/components/tools/`
- **Reuse:** `ModernSelect`, `ModernDateInput`, Lucide for generic interface icons
- **Dependencies:** none.
- **Risks:** icons that are clever but unclear.
- **Accept when:** every enabled key has an icon; targets are 44 px; five people can match most icons to names.
- **Test:** registry coverage, focus trap and return, keyboard tabs.

## Phase 3 – Navigation and app launcher

- **Objective:** one way to move around ChlatWork.
- **Problems:** seven crowded links, wrapping on tablet, preferences lost between subdomains.
- **Improvements:** compact header, launcher, shared language and theme cookies.
- **Files:** `app/layouts/default.vue`, `app/components/layout/ProductNavigation.vue`, `app/composables/useColorMode.ts`, `app/composables/useLanguage.ts`, `nuxt.config.ts`, both locale folders
- **Create:** `app/components/layout/SiteHeader.vue`, `AppLauncher.vue`, `SiteFooter.vue`
- **Reuse:** `FooterMenuGroup`, `useProductDomain`, `PRODUCTS`
- **Dependencies:** none.
- **Risks:** old and new cookies disagreeing; losing admin links or internal links.
- **Accept when:** no wrapping from 360 to 1920 px in Khmer; any app is two taps away; preferences follow to subdomains; admin access unchanged.
- **Test:** domain, auth and header tests; migration of old preferences; crawl comparing links before and after.

## Phase 4 – Homepage

- **Objective:** the right tool on the first screen.
- **Problems:** apps before search; a campaign before tools; guests start from zero.
- **Improvements:** question, search, dock, apps, all tools; guest recents and saves.
- **Files:** `app/pages/index.vue`, `app/components/landing/LandingPage.vue`, `MobileLandingPage.vue`, `ProductDirectory.vue`, `MobileHomeToolCard.vue`, `app/composables/useToolFavorites.ts`
- **Create:** `HomePage.vue`, `ToolDock.vue`, `ToolBrowser.vue`, `useGuestTools.ts`, `useToolDock.ts`
- **Reuse:** popular and summary endpoints, categories, SEO text
- **Dependencies:** none.
- **Risks:** hydration mismatch; SEO change; Moments traffic falling.
- **Accept when:** search is in the first 300 px; layout shift under 0.05; server HTML contains all tool links; guests can save without login.
- **Test:** server render for guest and member, storage blocked, disabled tools. Then remove unused landing components and their text-only tests.

## Phase 5 – Search palette

- **Objective:** one fast search everywhere.
- **Problems:** two searches with different answers; no keyboard support.
- **Improvements:** palette, shortcut, recents, useful empty state.
- **Files:** `app/layouts/default.vue` (search code moves out), `HomeGlobalSearch.vue`, `app/pages/tools/index.vue`, `MobileToolsDirectory.vue`
- **Create:** `app/components/search/CommandPalette.vue`, `useCommandPalette.ts`, `useCatalogSearch.ts`
- **Reuse:** phase 0 search, guide and post indexes, `CwSheet`
- **Dependencies:** none.
- **Risks:** Cmd/Ctrl + K clashing with tool shortcuts; iOS keyboard focus.
- **Accept when:** usable by keyboard only; results within 50 ms on a mid-range phone; the current page keeps unsaved input.
- **Test:** combobox behaviour, text composition, focus return, screen readers in both languages.

## Phase 6 – Motion

- **Objective:** apply document 05.
- **Problems:** more than 30 timings; motion mostly on mobile.
- **Improvements:** shared tokens, tool-opening and theme transitions.
- **Files:** `nuxt.config.ts`, `app/assets/css/main.css`, `useColorMode.ts`, `useLandingReveal.ts` (retire)
- **Create:** `app/assets/css/motion.css`, `useViewTransition.ts`
- **Reuse:** current reduced-motion rules
- **Dependencies:** none.
- **Risks:** double animation with `mobile-page`; slow phones; scroll position on Back.
- **Accept when:** nothing blocks input; reduced motion removes all movement; no long tasks in a low-end Android trace.
- **Test:** traces on real phones, rapid tapping, Back and Forward, unsupported browsers.

## Phase 7 – Mobile

- **Objective:** comfortable one-handed use.
- **Problems:** 10 px labels; cookie notice covers actions.
- **Improvements:** new bottom bar, sheets, in-page cookie notice.
- **Files:** `MobileBottomNav.vue`, `MobileAppHeader.vue`, `MobileRouteSkeleton.vue`, `CookieConsent.vue`, `QuickExpenseFab.vue`
- **Create:** no new components
- **Reuse:** keyboard detection, safe areas, consent logic
- **Dependencies:** none.
- **Risks:** consent rules; Quick Expense overlap.
- **Accept when:** nothing covers a main action at 360 px; consent events are identical; 200% text works.
- **Test:** device list in document 06, plus existing cookie and Quick Expense tests.

## Phase 8 – Tool pages

- **Objective:** one pattern: title, input, main action, result, next step.
- **Problems:** repeated titles, a separate Favorite row, different buttons.
- **Improvements:** shared header and actions. Calculations and file handling do not change.
- **Files:** `ToolContentLayout.vue`, `ToolPageDetails.vue`, `PdfToolPage.vue`, `ImageCompressor.vue`, `app/pages/tools/*.vue`
- **Create:** `ToolHeader.vue`, `ToolResultBar.vue`
- **Reuse:** all tool logic
- **Dependencies:** none.
- **Order:** image, QR and PDF first; then money and Khmer; then developer tools; then Lucky Draw and Kla Klok.
- **Risks:** style changes breaking a working tool.
- **Accept when:** each tool gives the same output as before for a fixed sample; the main action shows on the first phone screen where the form allows.
- **Test:** each tool's existing tests plus one real use per tool. Release in groups.

## Phase 9 – Subdomain apps

- **Objective:** a family, not copies.
- **Problems:** four header designs, unrelated accents.
- **Improvements:** shared header, tokens and controls. Food photos, the calendar's look and Moments' mood stay.
- **Files:** `app/layouts/{creator,food,jekluy,tasks,prep-public,account,moment-editor}.vue`, `ProductMobileNav.vue`, `prephub.css`, `work-tasks.css`, app pages
- **Create:** none expected
- **Reuse:** `ProductNavigation`, product domain policy
- **Dependencies:** none.
- **Risks:** login across domains, unsaved drafts, the encrypted vault, public pages people have already shared.
- **Accept when:** login, drafts and shared links behave as before on every host.
- **Test:** one app per release, with domain and auth suites and a signed-in check.

## Phase 10 – Final quality pass

- **Objective:** prove it.
- **Problems:** 540 KB main script; unmeasured speed on real phones.
- **Improvements:** load one language, split large catalogs, load Telegram's script only where needed, remove old overrides.
- **Files:** `app/lib/i18n.ts`, `app/locales/**`, `nuxt.config.ts`, `app/assets/css/main.css`
- **Create:** a page-weight check in `scripts/`
- **Reuse:** Speed Insights, i18n checks
- **Dependencies:** none.
- **Risks:** missing translations during server rendering; Telegram login.
- **Accept when:** targets in document 06 are met; WCAG 2.2 AA checks pass on main journeys; Khmer copy is approved.
- **Test:** full suite, real devices, screen readers, Mini App, 5–8 user sessions in Khmer.

## Success after release

Compare four weeks before and after, using existing analytics: searches that lead to a tool, searches with no result, share of visits that open a tool within two taps, return use by guests, and real-user LCP and INP. Do not log search text without a privacy review.

## Decisions needed from you

1. Approve the recommended direction, or choose A, B or C.
2. May the Moment banner leave the homepage?
3. May guests save tools on their device without logging in?
4. Who will approve the new Khmer wording?
