# Motion system

## Chlat (ឆ្លាត)

One robot, 62 tool stories and 6 homepage chapters. Each tool has its own clothes, props and action.

| Part | File |
|---|---|
| Drawing and joints | `app/lib/chlat/rig.ts`, `art.ts`, `outfits.ts` |
| Story vocabulary | `app/lib/chlat/act.ts` |
| Stories | `app/lib/chlat/scenes/*.ts` |
| Which tool uses which story | `app/lib/chlat/registry.ts` |
| Component | `app/components/animated-icons/AnimatedToolIcon.vue` |
| Gallery, development only | `/dev/chlat` |

**Add a tool:** write a scene in the right pack, add its key to `registry.ts`, look at it in `/dev/chlat`. `tests/chlat-mascot.test.ts` fails if an open tool has no character.

**States:** idle, hover, click, loading, success, error. A tool reports its real state with `useReportToolActivity`; the character never shows work that is not happening. Connected: PDF tools, image to PDF, image compress, QR and barcode scan, QR and barcode generate, hash, text to voice, YouTube, Creator, and errors in Base64, URL, cron and password. Other tools finish instantly and only use hover and click.

**Limits:** GSAP and scenes load when a character is first seen. At most 3 characters idle at once, and automatic demonstrations stop at 2. All stop off screen and in a hidden tab.

## Color

Pearl white body, royal blue limbs, navy glass face, cyan eyes: the same on every robot. `app/lib/chlat/finish.ts` softens prop colors to 86% strength and dyes clothes with the tool's accent, so set only `accent` in a scene.

| Tool | Accent |
|---|---|
| Expense Tracker | Emerald |
| Split bill | Golden orange |
| QR | Electric blue |
| Image compress | Purple |
| PDF tools | Coral red |
| Text to speech | Cyan |
| Random picker | Violet |
| Calendar | Red |

## Homepage

| Scroll | Chapter |
|---|---|
| 0% | Runs in and waves; the eyes follow the mouse |
| ~10–15% | Opens the box and tools jump out |
| ~35–90% | Expense, Jek Luy, image, QR, AI: the story follows the scroll |
| 100% | Sits, drinks coffee and waves goodbye |

Scrolling up plays each story backwards. The browser keeps control of scrolling: nothing snaps or blocks. The opening plays once per visit.

## Rules

- `prefers-reduced-motion` gives one still, finished picture.
- Without JavaScript all words, links and ordinary icons are visible.
- Boxes keep their size from the first paint.

## Where the robot appears

- **Always:** the homepage opening, the feature chapters while scrolling, and the bar of each tool page.
- **Lists show the tool's own icon.** Pointing at a card brings its robot out at once (`RevealToolIcon`).
- **By turns:** only the homepage's Popular tools and ChlatWork apps take turns by themselves, left to right, one at a time
  on the whole page (`app/lib/chlat/parade.ts`). Pointing at any card in them pauses this; leaving continues it.
- Nothing moves by itself when the visitor asks for reduced motion, and robots are downloaded only when first needed.

## Snow

Light snow falls in December and January only, and not for visitors who ask for reduced motion.
