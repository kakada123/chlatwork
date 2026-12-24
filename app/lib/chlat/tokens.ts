/** Timing, limits and palette shared by every Chlat animation. */
export const CHLAT_STATES = ["idle", "hover", "click", "loading", "success", "error"] as const;
export type ChlatState = (typeof CHLAT_STATES)[number];

/** Few characters move at once, so a full page of cards stays calm and cheap on phones. */
export const MAX_ACTING = 2;
export const MAX_IDLING = 3;
export const IDLE_PAUSE = { min: 1.4, max: 6 };
/** Time for a glance across the cards to pass without waking every character. */
export const HOVER_INTENT_MS = 70;

export const INK = {
  navy: "#1d3a9e",
  navyDark: "#10215f",
  sky: "#38bdf8",
  blue: "#2f7bff",
  red: "#ef4452",
  orange: "#fb8b24",
  yellow: "#ffc93c",
  green: "#21b573",
  teal: "#14b8a6",
  violet: "#8b5cf6",
  pink: "#f472b6",
  // Tool families people should recognise at a glance.
  emerald: "#0fa968",
  gold: "#f59e1b",
  electric: "#2478ff",
  purple: "#8b5cf6",
  coral: "#f4574e",
  cyan: "#10b3d6",
  paper: "#ffffff",
  line: "#b9c6e2",
  dark: "#172554",
  wood: "#c98b4e",
  grey: "#8794b4",
} as const;
