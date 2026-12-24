# 05 – Motion design

Turn on **Slow motion** in the prototype to inspect each transition at one quarter speed.

## Rule

Motion answers one of three questions: *Did it hear me? Where did this come from? What changed?* If it answers none, remove it.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--cw-t-tap` | 100 ms | Press |
| `--cw-t-micro` | 180 ms | Hover, color, fade, closing |
| `--cw-t-comp` | 280 ms | Palette, launcher, tabs, toast |
| `--cw-t-page` | 360 ms | Tool opening, theme change |
| `--cw-ease-out` | `cubic-bezier(.2,.8,.2,1)` | Anything arriving |
| `--cw-ease-in` | `cubic-bezier(.4,0,1,1)` | Anything leaving |
| `--cw-spring` | CSS `linear()` curve, about 16% overshoot | Save icon and icon accent only |

Exits are faster than entrances. Springs are only for small, playful things; panels never bounce. Browsers without `linear()` get `--cw-ease-out`.

## Catalog

| Interaction | Motion | Purpose |
|---|---|---|
| Press | Scale to 0.96 | Heard you |
| Dock, first load | Rise 10 px, 24 ms apart, 168 ms spread | Shows it is one group. Once only |
| Search opens | Desktop: drops 10 px. Phone: sheet rises 48 px | Shows where it came from |
| Open a tool | Icon travels into the page title | You are in the thing you tapped |
| Category tab | Yellow line slides; list fades 6 px | Shows what changed |
| Save | Icon springs, fills, toast confirms | Confirms the save |
| Theme | Circle grows from the button | Links cause and effect |
| Header search | Fades in when the main field leaves | Search is still here |
| Loading | Existing skeletons, only after 200 ms | Avoids flicker |
| Error | Message fades in beside the field. No shaking | Calm recovery |

## Behaviour

- **Hover** only under `@media (hover: hover)`.
- **Gestures:** sheets may close by dragging the handle down past 25% or with a quick flick. Close and Esc always work too. No sideways page swipes; they fight iOS back navigation. The prototype does not include dragging.
- **Interruptible:** a second tap reverses a transition. Input is never blocked.
- **Reduced motion:** no movement, springs or stagger. State changes are immediate.

## Technology

| Option | Verdict |
|---|---|
| CSS transitions and `@starting-style` | **Use.** Covers most of the catalog at no cost |
| Vue `Transition` / `TransitionGroup` | **Use** for mounted and unmounted parts; already in the project |
| View Transitions API | **Use** as an enhancement for tool opening and theme. Unsupported browsers simply switch |
| Motion for Vue | **Not now.** Reconsider only if draggable sheets prove hard by hand |
| GSAP | **No.** Built for timelines this product does not have |

**No new dependency.**

`nuxt.config.ts` already sets an `out-in` page transition called `mobile-page`. Running it together with Nuxt's View Transitions would animate twice, so the work must replace it, not add to it. Moment, Our Story and other custom pages opt out.

## Performance limits

- Animate `transform`, `opacity` and, for the theme circle only, `clip-path`.
- Never animate blur, shadow size, width, height or `top`.
- Blur is limited to the header and bottom bar. Remove it on low-end phones if traces show dropped frames.
- Theme change animates one snapshot. Today's version transitions colors on every element.
- Target: no main-thread task over 50 ms caused by an interaction, tested on a real low-end Android phone. **60 fps has not been measured yet.**
