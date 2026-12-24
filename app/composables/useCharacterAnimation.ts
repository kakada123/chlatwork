import { createCharacter, type Character } from "~/lib/chlat/character";
import { departFrom } from "~/lib/chlat/flight";
import { holdParade, joinParade, releaseParade, type Performer } from "~/lib/chlat/parade";
import { loadChlatScene } from "~/lib/chlat/registry";
import { HOVER_INTENT_MS, type ChlatState } from "~/lib/chlat/tokens";

type Options = { name: () => string; state: () => ChlatState; interactive: () => boolean; reveal: () => boolean; parade?: () => boolean };

/**
 * Brings one Chlat to life: loads it when seen, wakes it on hover and puts it to sleep off screen.
 * With `reveal` the ordinary icon stays until someone points at the card or, in a `parade`, until its turn comes;
 * the robot is not even downloaded before that.
 */
export function useCharacterAnimation(root: Ref<HTMLElement | null>, svg: Ref<SVGSVGElement | null>, options: Options) {
  const ready = ref(false);
  let character: Character | null = null;
  let loading: Promise<void> | null = null;
  let trigger: Element | null = null;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  let visible = false;
  let demonstrated = false;
  let gone = false;
  let pointed = false;
  let hovering = false;
  const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  async function load() {
    const scene = await loadChlatScene(options.name());
    if (!scene || gone || !svg.value) return;
    character?.destroy();
    character = createCharacter(svg.value, scene);
    ready.value = !options.reveal();
  }

  let endTurn: (() => void) | null = null;
  let leaveParade: (() => void) | null = null;
  async function show(done?: () => void) {
    pointed = true;
    try { await (loading ??= load()); } catch { loading = null; hide(); return; }
    if (!character || !pointed || gone) { hide(); return; }
    ready.value = true;
    await character.wake();
    if (pointed && !gone) void character.play("hover", { done });
  }
  function hide() {
    pointed = false;
    clearTimeout(hoverTimer);
    ready.value = false;
    character?.sleep();
    endTurn?.();
    endTurn = null;
  }
  const performer: Performer = {
    get element() { return root.value!; },
    perform: () => new Promise<void>((resolve) => { endTurn = resolve; void show(() => { if (hovering) { endTurn?.(); endTurn = null; } else hide(); }); }),
    stop: hide,
  };

  useAnimationVisibility(root, async (isVisible) => {
    visible = isVisible;
    if (options.reveal()) { if (!isVisible) hide(); return; }
    if (!isVisible) { character?.sleep(); return; }
    // A failed download leaves the ordinary icon in place.
    try { await (loading ??= load()); } catch { loading = null; return; }
    if (!character || !visible || gone || still()) return;
    await character.wake();
    if (gone || !visible) return;
    if (options.state() !== "idle") { void character.play(options.state()); return; }
    // Touch screens have no hover, so each character introduces itself once.
    if (!demonstrated && options.interactive() && window.matchMedia("(hover: none)").matches) {
      demonstrated = true;
      hoverTimer = setTimeout(() => { if (visible) void character?.play("hover", { polite: true }); }, 350 + Math.random() * 1600);
    }
  });

  const enter = (event: Event) => {
    if ((event as PointerEvent).pointerType === "touch" || still()) return;
    clearTimeout(hoverTimer);
    if (options.reveal()) {
      hovering = true;
      holdParade(performer);
      // Already on stage for its turn: let it finish the story instead of starting over.
      if (ready.value) return;
      hide();
      void show();
      return;
    }
    hoverTimer = setTimeout(() => void character?.play("hover"), HOVER_INTENT_MS);
  };
  const leave = () => {
    if (!options.reveal()) { clearTimeout(hoverTimer); return; }
    // A finger passing over a card never started anything here.
    if (!hovering) return;
    hovering = false;
    hide();
    releaseParade(performer);
  };
  const press = () => { if (!still()) void character?.play("click"); };
  const open = () => { if (root.value) departFrom(options.name(), root.value); };

  onMounted(() => {
    if (!options.interactive()) return;
    if (options.reveal() && options.parade?.() && root.value) leaveParade = joinParade(performer);
    // The whole card is the trigger, not just the drawing.
    trigger = root.value?.closest("a, button, [data-chlat-trigger]") ?? root.value;
    trigger?.addEventListener("pointerenter", enter);
    trigger?.addEventListener("focusin", enter);
    trigger?.addEventListener("pointerleave", leave);
    trigger?.addEventListener("focusout", leave);
    trigger?.addEventListener("pointerdown", press);
    trigger?.addEventListener("click", open);
  });
  watch(options.name, () => { loading = null; if (options.reveal()) hide(); else if (visible) loading = load().then(() => { if (!still()) void character?.wake(); }); });
  watch(options.state, (state) => { if (character && visible && !still()) void character.play(state); });
  onBeforeUnmount(() => {
    gone = true;
    leaveParade?.();
    clearTimeout(hoverTimer);
    trigger?.removeEventListener("pointerenter", enter);
    trigger?.removeEventListener("focusin", enter);
    trigger?.removeEventListener("pointerleave", leave);
    trigger?.removeEventListener("focusout", leave);
    trigger?.removeEventListener("pointerdown", press);
    trigger?.removeEventListener("click", open);
    character?.destroy();
  });

  return { ready, play: (state: ChlatState) => character?.play(state), character: () => character };
}
