# Design system, as built

The proposal is in [03-design-system.md](03-design-system.md). This page describes what is in the code.

- **Tokens** live in `app/assets/css/main.css`: `--layout-*`, `--text-*`, `--z-*`, `--motion-*`, `--app-color-*`. Pages use these, not their own values.
- **Light mode** is white with soft charcoal words (`--text-heading` #202124 down to `--text-placeholder` #686b73). No pure black.
- **Dark mode** is soft charcoal: page #151618, card #1e1f22, control #292a2e, with near-white words. No pure black.
- **Brand blue** (`--accent`) marks what can be used: links, the current page, focus, the search icon and progress. Main buttons stay ink in light and near-white in dark.
- Tailwind's grays read `--neutral-*` from `main.css`, so both themes change in one place.
- **Layout:** one frame for header, page and footer (`--layout-max` 1600px, `--layout-gutter`), with `--section-gap` and `--heading-gap` between parts.
- **English type** is Plus Jakarta Sans (`--size-*`, `--weight-*`); Khmer keeps Google Sans and its taller lines.
- **One frame:** `.site-container` sets the width and gutter for header, content and footer, so their edges line up.
- **One header and footer** on every page. Phones get a back arrow with the title beside it.
- **Icons:** `IconTile` for small places (menus, search, filters). `AnimatedToolIcon` for cards and tool pages.
- **Khmer text** is only ever animated as whole lines or blocks.
