import { Act, type Scene } from "./act";
import { DEFS, characterSvg, createPainter, restPose, type Pose } from "./rig";
import { IDLE_PAUSE, MAX_ACTING, MAX_IDLING, type ChlatState } from "./tokens";

type Gsap = typeof import("gsap").gsap;
type Timeline = gsap.core.Timeline;

let gsapLoad: Promise<Gsap> | null = null;
export const loadGsap = () => (gsapLoad ??= import("gsap").then((module) => module.gsap));

const acting = new Set<object>();
const idling = new Set<object>();

function ensureDefs() {
  if (document.getElementById("chlat-defs")) return;
  const holder = document.createElement("div");
  holder.innerHTML = `<svg id="chlat-defs" width="0" height="0" aria-hidden="true" style="position:absolute">${DEFS}</svg>`;
  document.body.append(holder.firstElementChild!);
}

const clone = (pose: Pose) => JSON.parse(JSON.stringify(pose)) as Pose;

/** One living character inside an <svg>. Without GSAP it is a finished still drawing. */
export function createCharacter(svg: SVGSVGElement, scene: Scene) {
  ensureDefs();
  svg.innerHTML = characterSvg(scene.props, scene.wear, scene.accent);
  const pose = restPose(scene.props, scene.rest);
  const rest = clone(pose);
  const paint = createPainter(svg, pose, scene.props);
  const id = {};
  let gsap: Gsap | null = null;
  let main: Timeline | null = null;
  let reaction: Timeline | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let state: ChlatState = "idle";
  let awake = false;
  paint();

  const timeline = (vars: gsap.TimelineVars = {}) => gsap!.timeline({ onUpdate: paint, ...vars });
  const storyOn = (tl: Timeline) => { scene.act(new Act(tl, pose, rest)); return tl; };

  function stopMain() {
    main?.kill();
    main = null;
    acting.delete(id);
    idling.delete(id);
    clearTimeout(idleTimer);
  }

  /** Leaves whatever was happening by easing back to rest instead of cutting. */
  function settle(d = 0.25) {
    const tl = timeline();
    new Act(tl, pose, rest).home(0, d);
    return tl;
  }

  function scheduleIdle(first = false) {
    clearTimeout(idleTimer);
    if (!awake || !gsap || state !== "idle") return;
    // Random gaps keep neighbours from ever breathing in step.
    const wait = (first ? Math.random() : 1) * (IDLE_PAUSE.min + Math.random() * (IDLE_PAUSE.max - IDLE_PAUSE.min));
    idleTimer = setTimeout(() => {
      if (idling.size >= MAX_IDLING || document.hidden) return scheduleIdle();
      idling.add(id);
      const a = new Act(main = timeline({ onComplete: () => { idling.delete(id); main = null; scheduleIdle(); } }), pose, rest);
      const { x, y } = rest.eye;
      const glance = Math.random() < 0.6;
      a.body(0, { sy: 1.022, sx: 0.992 }, 1.1, "sine.inOut").body(1.1, { sy: 1, sx: 1 }, 1.2, "sine.inOut").head(0.1, { y: -1.6, r: rest.head.r + (Math.random() - 0.5) * 5 }, 1.1, "sine.inOut").head(1.2, { y: 0, r: rest.head.r }, 1.1, "sine.inOut");
      a.carry(0, "lr", [], [0, -1], 1.1, "sine.inOut").carry(1.1, "lr", [], [0, 1], 1.2, "sine.inOut");
      const blink = 0.4 + Math.random() * 1.2;
      a.tl.to(pose.eye, { open: 0.08, duration: 0.07, yoyo: true, repeat: Math.random() < 0.25 ? 3 : 1 }, blink);
      if (glance) a.look(0.3, x + (Math.random() - 0.5) * 6, y - Math.random() * 3).look(1.7, x, y);
    }, wait * 1000);
  }

  function build(next: ChlatState): Timeline {
    const tl = timeline({ paused: true });
    const a = new Act(tl, pose, rest);
    if (next === "hover") return storyOn(tl);
    if (next === "loading") {
      // The tool's own work, on repeat. It shows that something is happening, never how much is left.
      storyOn(tl);
      return tl.repeat(-1).repeatDelay(0.15);
    }
    if (next === "success") {
      a.mood(0, "happy").look(0, 0, 0).hop(0, 12).sparks(0.12, 80, 60, 1.35).hop(0.95, 6).sparks(1, 80, 70, 1.1).home(2);
    } else if (next === "error") {
      a.mood(0, "worry").look(0, 3, 3).head(0, { r: 11 }, 0.35, "back.out(1.6)").body(0, { sy: 0.965 }, 0.35).pop(0.2, "_q", 1).look(0.7, -4, 3).look(1.2, 0, -1)
        .prop(1.9, "_q", { sx: 0, sy: 0, o: 0 }, 0.2).mood(1.95, "calm").home(2.1);
    }
    return tl;
  }

  return {
    pose,
    paint,
    get state() { return state; },
    get acting() { return acting.has(id); },
    async wake() {
      if (awake) return;
      awake = true;
      gsap ??= await loadGsap();
      if (main) main.resume(); else scheduleIdle(true);
    },
    sleep() {
      awake = false;
      main?.pause();
      acting.delete(id);
      idling.delete(id);
      clearTimeout(idleTimer);
    },
    /** `polite` stories give up their turn when enough characters are already moving; `done` runs when the story has been told. */
    async play(next: ChlatState, { polite = false, done }: { polite?: boolean; done?: () => void } = {}) {
      gsap ??= await loadGsap();
      if (next === "click") {
        reaction?.kill();
        reaction = timeline();
        new Act(reaction, pose, rest).mood(0, "happy", 0.06);
        reaction.to(pose.all, { sx: 1.03, sy: 0.955, duration: 0.09, ease: "power2.out" }, 0).to(pose.all, { sx: 1, sy: 1, duration: 0.4, ease: "power3.out" }, 0.09);
        if (!acting.has(id)) new Act(reaction, pose, rest).mood(0.7, "calm");
        return;
      }
      if (next === "hover" && (acting.has(id) || state !== "idle")) return;
      if (polite && acting.size >= MAX_ACTING) return;
      stopMain();
      state = next === "hover" ? "idle" : next;
      if (next === "idle") { main = settle(); main.eventCallback("onComplete", () => { main = null; scheduleIdle(); }); return; }
      const tl = main = settle(0.18);
      acting.add(id);
      tl.eventCallback("onComplete", () => {
        if (main !== tl) return;
        const story = main = build(next);
        story.eventCallback("onComplete", () => { acting.delete(id); main = null; if (state !== "loading") state = "idle"; scheduleIdle(); done?.(); });
        story.play();
      });
    },
    /** Shows one exact moment of a state: scroll stories and visual checks both use it. */
    async scrubber(which: ChlatState = "hover") {
      gsap ??= await loadGsap();
      stopMain();
      const tl = build(which === "click" || which === "idle" ? "hover" : which).pause();
      return {
        duration: tl.duration(),
        /** When the story is told and the character starts going back to rest. */
        told: tl.labels.home ?? tl.duration(),
        at(seconds: number) { tl.totalTime(seconds); paint(); },
        run: () => new Promise<void>((done) => { tl.eventCallback("onComplete", () => done()).play(); }),
      };
    },
    gaze(x: number, y: number) {
      if (!gsap) return;
      gsap.to(pose.gaze, { x, y, duration: 0.45, ease: "power3.out", overwrite: true, onUpdate: main ? undefined : paint });
    },
    destroy() {
      stopMain();
      reaction?.kill();
      gsap?.killTweensOf(pose.gaze);
      svg.replaceChildren();
    },
  };
}
export type Character = ReturnType<typeof createCharacter>;
