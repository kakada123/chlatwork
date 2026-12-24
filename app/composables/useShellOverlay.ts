export type ShellOverlay = "search" | "apps";

/** Search and the app launcher are shared by every page and product site; only one is open at a time. */
export function useShellOverlay() {
  const active = useState<ShellOverlay | null>("shell:overlay", () => null);
  /** Where the launcher should appear on large screens: just below the button that opened it. */
  const anchor = useState<{ left: number; top: number }>("shell:overlay-anchor", () => ({ left: 16, top: 64 }));

  function open(overlay: ShellOverlay, event?: Event) {
    const trigger = event?.currentTarget;
    if (trigger instanceof HTMLElement) {
      const { left, bottom } = trigger.getBoundingClientRect();
      anchor.value = { left, top: bottom + 8 };
    }
    active.value = overlay;
  }

  function close() {
    active.value = null;
  }

  return { active, anchor, open, close };
}
