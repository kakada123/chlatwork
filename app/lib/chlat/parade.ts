/**
 * The icons of a few chosen lists take turns becoming Chlat: left to right, then the next row, one at a time.
 * There is one parade for the whole page, so two robots never compete for attention.
 */
export type Performer = { element: Element; /** Acts once and settles when the icon is back. */ perform: () => Promise<void>; stop: () => void };

const GAP_MS = 220;
const LOOK_AGAIN_MS = 600;
const performers = new Set<Performer>();
/** Cards being pointed at. The parade waits until the last one is left. */
const held = new Set<Performer>();
let current: Performer | null = null;
let last: Element | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function onStage(element: Element) {
  const box = element.getBoundingClientRect();
  if (!box.width || box.top < 56 || box.bottom > window.innerHeight || box.left < 0 || box.right > window.innerWidth) return false;
  // Something open on top, such as search or a menu, has the visitor's attention.
  return !document.querySelector("dialog[open]");
}

function next(): Performer | undefined {
  const waiting = [...performers].filter((performer) => onStage(performer.element))
    .sort((a, b) => (a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  return waiting.find(({ element }) => last && last.isConnected && last.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) ?? waiting[0];
}

function schedule(wait = GAP_MS) {
  clearTimeout(timer);
  if (current || held.size || !performers.size) return;
  timer = setTimeout(async () => {
    if (current || held.size) return;
    const performer = document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? undefined : next();
    if (!performer) return schedule(LOOK_AGAIN_MS);
    current = performer;
    last = performer.element;
    await performer.perform();
    if (current === performer) current = null;
    schedule();
  }, wait);
}

export function joinParade(performer: Performer) {
  performers.add(performer);
  if (performers.size === 1) schedule(LOOK_AGAIN_MS);
  return () => { performers.delete(performer); held.delete(performer); performer.stop(); schedule(); };
}

export function holdParade(performer: Performer) {
  held.add(performer);
  clearTimeout(timer);
  if (current && current !== performer) current.stop();
}

export function releaseParade(performer: Performer) {
  if (held.delete(performer)) schedule();
}
