// The values live in main.css, so light and dark each keep their own scale.
const shade = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const NEUTRAL = Object.fromEntries(
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((step) => [step, shade(`neutral-${step}`)]),
);
const ACCENT = shade("accent");

export default {
  darkMode: "class",
  theme: {
    extend: {
      // Sky was the old link and focus color, so those three uses now carry the brand accent. Fills stay ink.
      textColor: { sky: { 300: ACCENT, 400: ACCENT, 500: ACCENT, 600: ACCENT, 700: ACCENT, 800: ACCENT } },
      borderColor: { sky: { 400: ACCENT, 500: ACCENT, 600: ACCENT } },
      ringColor: { sky: { 300: ACCENT, 400: ACCENT, 500: ACCENT, 600: ACCENT } },
      outlineColor: { sky: { 400: ACCENT, 500: ACCENT, 600: ACCENT } },
      // One neutral scale. Pages were written with slate, gray, zinc, stone and, for actions, sky and cyan; all of
      // them resolve to it here, so color is left to the mascots, the tool icons and real status messages.
      colors: {
        slate: NEUTRAL, gray: NEUTRAL, zinc: NEUTRAL, stone: NEUTRAL, neutral: NEUTRAL,
        sky: { ...NEUTRAL, 500: shade("action"), 600: shade("action"), 700: shade("action"), 800: shade("action"), 900: shade("neutral-950"), 950: shade("neutral-950") },
        cyan: { 100: "#ffffff", 200: "#ececec", 300: "#d9d9d9", 400: "#b4b4b4" },
      },
    },
  },
  safelist: [
    "bg-blue-50",
    "text-blue-700",
    "group-hover:bg-blue-600",
    "bg-emerald-50",
    "text-emerald-700",
    "group-hover:bg-emerald-600",
    "bg-cyan-50",
    "text-cyan-700",
    "group-hover:bg-cyan-600",
    "bg-amber-50",
    "text-amber-700",
    "group-hover:bg-amber-500",
    "bg-rose-50",
    "text-rose-700",
    "group-hover:bg-rose-600",
    "bg-slate-100",
    "text-slate-700",
    "group-hover:bg-slate-800",
    "bg-violet-50",
    "text-violet-700",
    "group-hover:bg-violet-600",
    "bg-fuchsia-50",
    "text-fuchsia-700",
    "group-hover:bg-fuchsia-600",
    "bg-teal-50",
    "text-teal-700",
    "group-hover:bg-teal-600",
    "bg-indigo-50",
    "text-indigo-700",
    "group-hover:bg-indigo-600",
    "bg-sky-50",
    "text-sky-700",
    "group-hover:bg-sky-600",
    "bg-red-50",
    "text-red-700",
    "group-hover:bg-red-600",
    "bg-lime-50",
    "text-lime-700",
    "group-hover:bg-lime-600",
    "bg-orange-50",
    "text-orange-700",
    "group-hover:bg-orange-500",
    "bg-purple-50",
    "text-purple-700",
    "group-hover:bg-purple-600",
    "bg-zinc-100",
    "text-zinc-700",
    "group-hover:bg-zinc-800",
    "group-hover:text-white",
  ],
  plugins: [require("@tailwindcss/line-clamp")],
};
