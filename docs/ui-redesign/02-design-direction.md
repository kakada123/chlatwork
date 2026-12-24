# 02 – Design direction

Open [`prototype/index.html`](prototype/index.html) and switch concepts in the top bar. It is one standalone file and is not part of the app. It needs the repository's font, so open it from inside the repo.

## Idea: *Chlat* means clever

ChlatWork should feel like a clever friend: ask in your own words, get the right tool, get on with your day. The design therefore gives its boldness to one place, **finding the tool**, and stays quiet elsewhere.

What makes it ChlatWork:

1. **One question.** "ថ្ងៃនេះអ្នកចង់ធ្វើអ្វី?" opens the page. It is already in the Khmer catalog.
2. **Two-ink icons.** The navy line is the object; the second ink is what the tool does to it. Split PDF is a navy page with a red cut line. The second ink moves on hover.
3. **Navy and romduol yellow.** `#082552` is already the brand navy. `#FFC83D` comes from Cambodia's national flower. Yellow marks only "you are here" and "you saved this".
4. **Krama weave.** The checked scarf pattern, used in Concept C and reserved for brand moments.

## Concept A – Pure

![](screenshots/concept-a-pure.jpg)

| | |
|---|---|
| Philosophy | Remove everything except the question and eight answers. |
| Colors | `#FFFFFF` page, `#082552` ink, `#52667F` muted, `#1257C4` link, `#FFC83D` accent |
| Typography | Google Sans 600 at 28–42 px; body 16 px |
| Homepage | Question, search, tool dock |
| Desktop | One centered column; everything else is behind Apps or search |
| Mobile | Fits one screen; bottom bar |
| Navigation | Logo, Apps, language, theme, account |
| Animation | Search expands into the palette; icon carries into the tool |
| Advantages | Calmest, fastest, easiest to maintain |
| Disadvantages | Hides breadth from new visitors; little visible internal linking for SEO |
| Complexity | Low |

## Concept B – Flow

![](screenshots/concept-b-flow.jpg)

| | |
|---|---|
| Philosophy | A workspace that remembers. |
| Colors | A, plus `#F3F6FA` surfaces |
| Typography | Smaller title (26 px), denser 15 px lists |
| Homepage | Search, your tools, all tools, apps |
| Desktop | Category rail, wide tools panel, narrow apps list |
| Mobile | Rail becomes scrolling tabs |
| Navigation | Persistent rail |
| Animation | Lists filter in place; tab indicator slides |
| Advantages | Best for daily users; shows breadth |
| Disadvantages | Reads as a dashboard; empty for a first visit; rail repeats the tabs |
| Complexity | Medium to high |

## Concept C – Neo

![](screenshots/concept-c-neo.jpg)

| | |
|---|---|
| Philosophy | Unmistakably ChlatWork, unmistakably Cambodian. |
| Colors | `#082552` weave, `#FFC83D` search field, white type, `#F3F6FA` tiles |
| Typography | Display 32–60 px |
| Homepage | Woven banner, large icon mosaic |
| Desktop | Mosaic with one dominant tool |
| Mobile | Compact banner, two-column tiles ([screenshot](screenshots/concept-c-neo-mobile.jpg)) |
| Navigation | Same as A |
| Animation | Larger icon movement; tile expands into tool |
| Advantages | Most memorable; strong for launch and social |
| Disadvantages | Tires quickly in daily use; pushes tools down; one tool gets undeserved weight |
| Complexity | High |

## Recommendation: Flow's memory, Pure's surface, Neo's icons

![](screenshots/after-desktop.jpg)

- From **B**: your tools, guest recents, apps and all tools on the homepage.
- From **A**: open white space, no rail, no card borders, one focal point.
- From **C**: two-ink icons and yellow accent. The weave stays out of daily screens.

Most people arrive with a task, so search leads. Returning people repeat the same few tools, so the dock comes second. New visitors need to see the range, so apps and tools follow, with descriptions.

## Where I departed from the brief

| Brief | Decision | Reason |
|---|---|---|
| Magnetic hover | Left out | Does nothing on touch, where most of this audience is. |
| Scroll reveals | Left out | Delays content people are looking for. |
| Number counters | Only for a user's own money totals | Elsewhere they become fake-statistics decoration. |
| Glass effects | Header and bottom bar only | Blur is costly on low-end Android. |
| Google Sans, then Noto Sans Khmer | Yes, but use the installed copy | Google Sans already contains Khmer, and many Android phones ship Noto. No second download. |
| Featured Moment banner | Removed from the homepage | It outranked every tool for every visitor. Moments keeps its app entry; seasonal promotion can return as one line. **This is a business decision for you.** |
