# 03 – Design system

Values match the prototype. Contrast ratios were computed, shown as *on page / on surface*.

## Color

| Token | Light | Contrast | Dark | Contrast | Use |
|---|---|---|---|---|---|
| `--cw-page` | `#FFFFFF` | | `#07111F` | | Page |
| `--cw-sunken` | `#F3F6FA` | | `#0C1A2D` | | Panels, icon tiles |
| `--cw-raised` | `#FFFFFF` | | `#12243B` | | Menus, dialogs |
| `--cw-hover` | `#EAF0F7` | | `#1A3150` | | Hover on a panel |
| `--cw-ink` | `#082552` | 15.0 / 13.9 | `#F2F6FC` | 17.5 / 14.4 | Headings, names, icons |
| `--cw-text` | `#1C3352` | 12.8 / 11.8 | `#D9E3F0` | 14.6 / 12.1 | Body |
| `--cw-muted` | `#52667F` | 5.9 / 5.4 | `#9DB0C8` | 8.5 / 7.1 | Descriptions |
| `--cw-control` | `#7B8DA4` | 3.4 / 3.1 | `#6883A3` | 4.8 / 4.0 | Field borders, never text |
| `--cw-line` | `#DBE3EC` | | `#203650` | | Dividers |
| `--cw-link` | `#1257C4` | 6.6 / 6.1 | `#92BDFF` | 9.9 / 8.2 | Links, focus |
| `--cw-action` | `#082552` on white text | | `#FFC83D` on navy text (9.7) | | One main action per screen |
| `--cw-sun` | `#FFC83D` | | `#FFC83D` | | Current and saved states |

Yellow is 1.5:1 on white. It must never carry meaning alone in light mode: pair it with an ink outline or text weight.

Second inks, for icons only. All are at least 4:1 on their tile.

| Family | Light | Dark |
|---|---|---|
| Documents | `#D92D4A` | `#FF8093` |
| Media | `#0B8573` | `#4FD3BD` |
| Codes and links | `#1660D6` | `#86B4FF` |
| Money | `#17803D` | `#6BD68E` |
| Khmer and play | `#B45F06` | `#FFB45C` |
| Developer | `#0E7490` | `#5FD0E6` |

These replace the seven pastel tones in `tool-icon-tones.ts`. Success, warning and danger keep the existing `--app-color-*` values.

## Typography

```css
--cw-font: "Google Sans", "Noto Sans Khmer", Roboto, Arial, sans-serif;
```

- Ship Google Sans as two WOFF2 subsets, Latin and Khmer, with `unicode-range`. Drop the unused grade and optical-size axes. Target: 200 KB or less together, from 2.08 MB today. Subset size is not yet measured.
- Resolve Noto Sans Khmer with `local()`. No download.
- Keep the admin's Hanuman choice working.
- Load italic only where it is used.

| Role | Size | Weight | Line height km / en |
|---|---|---|---|
| Question | 28–42 px fluid (26 on phones) | 600 | 1.5 / 1.2 |
| Page title | 24–32 px fluid | 600 | 1.5 / 1.2 |
| Section | 19 px | 600 | 1.5 / 1.2 |
| Name, body | 16 px | 500 / 400 | 1.75 / 1.6 |
| Description | 14 px | 400 | 1.55 |
| Smallest | 12 px, bottom bar only | 500 | 1.5 |

Khmer rules:
- Letter-spacing is always 0. English headings may use −0.025em.
- Never clip a Khmer line with a fixed height. Truncate one line with room for subscripts; otherwise wrap.
- No `uppercase` styling on translated text.
- Test with `ខ្ញុំ`, `ស្ត្រី`, `ប្រតិទិនចន្ទគតិខ្មែរ` and `ឧបករណ៍`.

## Space, shape and depth

| Set | Values |
|---|---|
| Space | 4, 8, 12, 16, 24, 32, 48, 72 px |
| Radius | 8 small, 14 control and tile, 22 panel and dialog, full for pills only |
| Shadow | `e1` resting field, `e2` hovered tile, `e3` menu and dialog |
| Width | 1160 px content |
| Touch | 44×44 px minimum; 48 px for main actions |

Panels use a surface color, not a border. Do not put a card inside a card.

## Icons

24 px grid, 1.8 stroke, round ends. One navy shape, one accent shape marked `.a`. Every tool and app has its own icon; a missing one must fail a test rather than fall back to a wrench. The prototype has first drafts for 41 tools and apps, which need a designer's pass.

## Components

| Component | Status | States |
|---|---|---|
| `CwIcon` | New; replaces `ToolIcon` internals | default, hover, dark |
| `CwButton` | New | main, quiet, danger; busy, disabled |
| `CwSheet` | New: dialog on desktop, bottom sheet on phones | open, closing |
| `CwTabs` | New | selected, focus, overflow |
| `ToolRow`, `ToolDock` | New | guest, personal, loading, saved |
| `CwToast` | New | success, error, undo |
| `ModernSelect`, `ModernDateInput`, `ConfirmDialog` | Keep, restyle with tokens | unchanged |

Naming: `Cw` for generic parts, a domain word (`Tool`, `App`) for product parts.
