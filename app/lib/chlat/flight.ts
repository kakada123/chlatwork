import { chlatKey } from "./registry";

const FLIGHT_MS = 520;
/** A slow page must not send the character flying long after the click. */
const MAX_WAIT_MS = 2500;
let departure: { key: string; box: DOMRect; at: number } | null = null;

/** Remembers where a card's character stood when its link was opened. */
export function departFrom(name: string, element: Element) {
  departure = { key: chlatKey(name), box: element.getBoundingClientRect(), at: performance.now() };
}

/** Flies the character from the opened card to its place on the tool page. The page is usable throughout. */
export function arriveAt(name: string, element: HTMLElement) {
  const from = departure;
  departure = null;
  if (!from || from.key !== chlatKey(name) || performance.now() - from.at > MAX_WAIT_MS) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !element.animate) return;
  const to = element.getBoundingClientRect();
  if (!to.width) return;
  const x = from.box.left + from.box.width / 2 - to.left - to.width / 2;
  const y = from.box.top + from.box.height / 2 - to.top - to.height / 2;
  const scale = from.box.width / to.width;
  element.animate(
    [
      { transform: `translate(${x}px, ${y}px) scale(${scale})` },
      // A shallow arc reads as a jump rather than a slide.
      { transform: `translate(${x * 0.4}px, ${y * 0.4 - 28}px) scale(${(scale + 1) / 2})`, offset: 0.5 },
      { transform: "none" },
    ],
    { duration: FLIGHT_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}
