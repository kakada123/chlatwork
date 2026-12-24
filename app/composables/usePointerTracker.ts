/** Where the mouse is from the target's center, from -1 to 1 across the window, at most once per frame. */
export function usePointerTracker(target: Ref<Element | null>, move: (x: number, y: number) => void) {
  let frame = 0;
  let last: PointerEvent | null = null;
  const run = () => {
    frame = 0;
    const box = target.value?.getBoundingClientRect();
    if (!last || !box || box.bottom < 0 || box.top > window.innerHeight) return;
    const clamp = (value: number) => Math.min(1, Math.max(-1, value));
    move(clamp((last.clientX - box.left - box.width / 2) / (window.innerWidth / 2)), clamp((last.clientY - box.top - box.height / 2) / (window.innerHeight / 2)));
  };
  const track = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    last = event;
    if (!frame) frame = requestAnimationFrame(run);
  };
  onMounted(() => {
    if (window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) window.addEventListener("pointermove", track, { passive: true });
  });
  onBeforeUnmount(() => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", track); });
}
