/**
 * Slides one highlight between the links of a navigation bar. The bar only receives CSS variables, so moving
 * the pointer never re-renders it, and the links keep their own active style until the bar has been measured.
 */
export function useNavIndicator(nav: Ref<HTMLElement | null>, active: () => unknown) {
  let resizeObserver: ResizeObserver | undefined;

  function moveTo(target: HTMLElement | null) {
    const element = nav.value;
    if (!element) return;
    if (!target || !target.offsetWidth) {
      delete element.dataset.indicator;
      return;
    }
    element.style.setProperty("--indicator-x", `${target.offsetLeft}px`);
    element.style.setProperty("--indicator-width", `${target.offsetWidth}px`);
    element.dataset.indicator = "";
  }

  const reset = () => moveTo(nav.value?.querySelector<HTMLElement>("[aria-current='page']") ?? null);

  function follow(event: PointerEvent) {
    if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLElement>("a, button");
    if (link) moveTo(link);
  }

  onMounted(() => {
    const element = nav.value;
    if (!element) return;
    reset();
    element.addEventListener("pointerover", follow);
    element.addEventListener("pointerleave", reset);
    // Fonts and the language switch change link widths after the first measurement.
    resizeObserver = new ResizeObserver(reset);
    resizeObserver.observe(element);
  });
  watch(active, () => nextTick(reset));
  onBeforeUnmount(() => {
    nav.value?.removeEventListener("pointerover", follow);
    nav.value?.removeEventListener("pointerleave", reset);
    resizeObserver?.disconnect();
  });
}
