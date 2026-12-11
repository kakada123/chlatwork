import type { Directive, InjectionKey, Ref } from "vue";

export type StoryParticleKind = "hearts" | "sparkles" | "petals" | "confetti";
export type StoryBurstOptions = {
  /** Direction in degrees, 0 pointing right and -90 straight up. Omit for a radial burst. */
  angle?: number;
  spread?: number;
  speed?: number;
};
export type StoryMood =
  | "idle"
  | "curious"
  | "happy"
  | "shy"
  | "excited"
  | "celebrating"
  | "sleepy";

export type StoryMotion = {
  reduced: Readonly<Ref<boolean>>;
  /** A precise hovering pointer: magnetic buttons, trails and eye tracking only make sense here. */
  fine: Readonly<Ref<boolean>>;
  /** True after the visitor has paused for a while, so hints can invite the next interaction. */
  idle: Readonly<Ref<boolean>>;
  burst: (
    x: number,
    y: number,
    kind?: StoryParticleKind,
    count?: number,
    options?: StoryBurstOptions,
  ) => void;
};

const key: InjectionKey<StoryMotion> = Symbol("story-motion");
const fallback: StoryMotion = {
  reduced: ref(true),
  fine: ref(false),
  idle: ref(false),
  burst: () => undefined,
};

export function provideStoryMotion(motion: StoryMotion) {
  provide(key, motion);
}

export function useStoryMotion() {
  const motion = inject(key, fallback);
  function burstAt(
    target: EventTarget | Element | null | undefined,
    kind?: StoryParticleKind,
    count?: number,
    options?: StoryBurstOptions,
  ) {
    if (!(target instanceof Element)) return;
    const { left, top, width, height } = target.getBoundingClientRect();
    motion.burst(left + width / 2, top + height / 2, kind, count, options);
  }
  return { ...motion, burstAt };
}

type Magnet = { move: (event: PointerEvent) => void; leave: () => void };
const magnets = new WeakMap<HTMLElement, Magnet>();

/**
 * Pulls a control a few pixels toward a hovering mouse. It writes the `translate`
 * property through CSS variables so it composes with any transform the element has.
 */
export const vStoryMagnetic: Directive<HTMLElement, number | undefined> = {
  mounted(element, { value }) {
    const strength = value ?? 0.3;
    let frame = 0;
    const move = (event: PointerEvent) => {
      if (
        event.pointerType !== "mouse" ||
        element.closest("[data-motion='reduced']")
      )
        return;
      const { left, top, width, height } = element.getBoundingClientRect();
      const x = (event.clientX - left - width / 2) * strength;
      const y = (event.clientY - top - height / 2) * strength;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        element.style.setProperty("--mag-x", `${x.toFixed(1)}px`);
        element.style.setProperty("--mag-y", `${y.toFixed(1)}px`);
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      element.style.removeProperty("--mag-x");
      element.style.removeProperty("--mag-y");
    };
    element.dataset.magnetic = "";
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerleave", leave);
    magnets.set(element, { move, leave });
  },
  beforeUnmount(element) {
    const magnet = magnets.get(element);
    if (!magnet) return;
    magnet.leave();
    element.removeEventListener("pointermove", magnet.move);
    element.removeEventListener("pointerleave", magnet.leave);
    magnets.delete(element);
  },
};
