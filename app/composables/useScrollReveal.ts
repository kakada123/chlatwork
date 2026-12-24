/** Raises [data-rise] items below the fold as they arrive, once. Without JavaScript they are simply there. */
export function useScrollReveal(root: Ref<HTMLElement | null>, enabled: () => boolean) {
  let observer: IntersectionObserver | undefined;
  onMounted(() => {
    if (!root.value || !enabled() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    observer = new IntersectionObserver((entries) => {
      let order = 0;
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        const item = target as HTMLElement;
        observer?.unobserve(item);
        item.style.setProperty("--rise-delay", `${Math.min(order++, 8) * 50}ms`);
        item.dataset.rise = "in";
      }
    }, { rootMargin: "0px 0px -6% 0px" });
    for (const item of root.value.querySelectorAll<HTMLElement>("[data-rise]")) {
      // Anything already on screen stays put; hiding it now would only flicker.
      if (item.getBoundingClientRect().top < window.innerHeight && item.offsetParent) continue;
      item.dataset.rise = "wait";
      observer.observe(item);
    }
  });
  onBeforeUnmount(() => observer?.disconnect());
}
