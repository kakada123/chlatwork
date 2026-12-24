/** Runs once per drawn frame while the page scrolls and the target is on screen. The browser keeps full control of scrolling. */
export function useScrollFrame(target: Ref<Element | null>, read: (viewportHeight: number) => void) {
  let frame = 0;
  let visible = false;
  const run = () => { frame = 0; read(window.innerHeight); };
  const request = () => { if (visible && !frame) frame = requestAnimationFrame(run); };
  useAnimationVisibility(target, (now) => {
    visible = now;
    // The last read also settles a fast scroll that jumped past the end.
    if (!frame) frame = requestAnimationFrame(run);
  });
  onMounted(() => {
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request, { passive: true });
    run();
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", request);
    window.removeEventListener("resize", request);
  });
}

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
