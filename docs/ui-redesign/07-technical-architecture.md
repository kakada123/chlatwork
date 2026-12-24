# 07 – Technical architecture

Principle: add a thin design layer over what exists. No framework change, no new dependency, no route change.

## Tokens

- New `app/assets/css/tokens.css` with `--cw-*` variables for light and `html.dark`.
- `tailwind.config.js` maps them, for example `bg-cw-raised` and `text-cw-muted`, so new code needs no `dark:` pairs.
- Existing `--app-color-*` names become aliases, so current components keep working.
- The `html.dark .bg-white { #000 }` style overrides stay until each area has migrated, then go. Removing them all at once would break pages.
- The `@tailwindcss/line-clamp` plugin and most of the safelist are probably removable. Confirm by comparing builds.

## Catalog

Tools and products live in separate lists today, which is why search misses products.

```ts
// app/lib/app-catalog.ts – derived, not a new source of truth
type CatalogEntry = {
  key: string;
  kind: "tool" | "app";
  nameKey: string;          // locale key; both languages are indexed
  aliasKey?: string;
  to: string;               // resolved through useProductDomain()
  featureKey?: string;      // checked through useFeatureAvailability()
  ink: "doc" | "media" | "code" | "money" | "khmer" | "dev";
};
```

It is built from `TOOLS` and `PRODUCTS`. Where both describe one thing (expense, draw, calendar, link, Kla Klok), it is listed once.

## Composables

| Name | Job |
|---|---|
| `useCommandPalette` | Open state, shortcut, focus return |
| `useCatalogSearch` | Wraps the pure `lib/tool-search.ts` |
| `useGuestTools` | Guest recents and saves, versioned storage key |
| `useToolDock` | Combines account, guest and popular tools |
| `useViewTransition` | Feature check, reduced motion, fallback |

`useToolFavorites`, `useToolUsage`, `useColorMode`, `useLanguage` and `useProductDomain` keep their public shape.

## Server rendering

- Server and first client render show the popular dock. Personal tools replace it after mount, in the same eight slots, so nothing shifts and hydration matches.
- The search field is a link to `/tools` until JavaScript is ready.
- App and tool links are real anchors in the HTML.
- The no-flash theme script stays, with a cookie fallback for subdomains.

## Performance work

1. **Fonts.** Subset to WOFF2. The OFL permits this; confirm its reserved-name clause for modified fonts.
2. **Language catalogs.** `lib/i18n.ts` imports both languages in full. First load only the active language; then split large groups (developer commands, guides) by route. This is the riskiest item: `translateMessage()` is synchronous, server rendering needs the right language per request, and the language switch must wait for its catalog.
3. **Telegram script.** Load only inside Telegram or on pages that need it. Test Mini App login and account linking first.
4. **Palette.** Load on idle or first intent.

## Preserved

API routes, authentication, URLs, redirects, sitemap, metadata, subdomain policy, feature flags, ads rules, analytics consent, the encrypted expense vault's script-free page and all stored data.

- **Vault:** guest tools store keys only, and the palette adds no third-party code.
- **Shared cookies:** language and theme only. Never session data.
- **SEO:** the homepage gains visible links to tools; no public link may be lost.

## Tests

96 of 154 test files read source files as text, and `homepage-ux.test.ts` asserts exact class names such as `rounded-[2rem]`. A redesign will fail these even when nothing is broken. For each area, replace class-name assertions with checks of behaviour: rendered links, roles, keyboard use, order. Never just delete a failing test; state what replaced it.
