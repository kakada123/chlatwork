# ChlatWork 2030 – redesign plan

**Status: implemented, not committed.** What was built: [final report](07-final-report.md) · [design system](02-design-system.md) · [page inventory](03-page-inventory.md) · [motion](04-motion-system.md) · [progress](05-implementation-progress.md) · [visual QA](06-visual-qa.md)

The rest of this page is the original proposal. The build differs from it: colors became neutral with one brand blue, and GSAP was added for the robot. Share previews are described in `../social-previews/`.

ChlatWork scores **5.5 / 10** today. The tools are good; finding them is not. Khmer search returns wrong tools, homepage search cannot find ChlatWork's own products, and a first visit downloads about 3.2 MB.

**Recommendation:** a calm, search-first homepage that remembers your tools without login, with navy, romduol yellow and two-ink icons. Use CSS, Vue transitions and the View Transitions API, with no new dependency. Start with Phase 0, which fixes search and the font before any redesign.

| Before | Proposed |
|---|---|
| ![](screenshots/before-desktop.jpg) | ![](screenshots/after-desktop.jpg) |

1. [Current UI audit](01-current-ui-audit.md)
2. [Design direction and three concepts](02-design-direction.md)
3. [Design system](03-design-system.md)
4. [Homepage and search](04-homepage-redesign.md)
5. [Motion](05-motion-design.md)
6. [Mobile](06-mobile-experience.md)
7. [Technical architecture](07-technical-architecture.md)
8. [Roadmap and decisions needed](08-implementation-roadmap.md)

[Interactive prototype](prototype/index.html): open it from inside the repository. Try Khmer search, Cmd/Ctrl + K, saving a tool, dark mode and Slow motion. App and tool links open a placeholder.
