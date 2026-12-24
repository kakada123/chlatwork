type Listener = (visible: boolean) => void;

const listeners = new Map<Element, Listener>();
const onScreen = new Set<Element>();
let observer: IntersectionObserver | null = null;

function onTabChange() {
  for (const element of onScreen) listeners.get(element)?.(!document.hidden);
}

function watchElement(element: Element, listener: Listener) {
  if (!observer) {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) onScreen.add(entry.target); else onScreen.delete(entry.target);
        listeners.get(entry.target)?.(entry.isIntersecting && !document.hidden);
      }
    }, { rootMargin: "80px 0px" });
    document.addEventListener("visibilitychange", onTabChange);
  }
  listeners.set(element, listener);
  observer.observe(element);
  return () => {
    observer?.unobserve(element);
    listeners.delete(element);
    onScreen.delete(element);
  };
}

/** Tells an animated element when it can be seen. One observer serves every character on the page. */
export function useAnimationVisibility(target: Ref<Element | null>, listener: Listener) {
  let stop: (() => void) | undefined;
  onMounted(() => { if (target.value) stop = watchElement(target.value, listener); });
  onBeforeUnmount(() => stop?.());
}
