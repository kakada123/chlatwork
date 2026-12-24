/**
 * The one place that decides how colorful Chlat's world is. Scenes name plain colors; here props keep their
 * natural hue at a softer strength, and clothes take the tool's own accent, so no character becomes a rainbow.
 */
const STRENGTH = 0.86;
const COLORFUL = 0.1;

type Lch = { l: number; c: number; h: number };

function toLch(hex: string): Lch {
  const full = hex.length === 4 ? [...hex.slice(1)].map((d) => d + d).join("") : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  const a = 1.978 * l - 2.4286 * m + 0.4506 * s;
  const bb = 0.0259 * l + 0.7828 * m - 0.8087 * s;
  return { l: 0.2105 * l + 0.7936 * m - 0.0041 * s, c: Math.hypot(a, bb), h: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360 };
}

function toHex({ l, c, h }: Lch) {
  const a = c * Math.cos(h * Math.PI / 180);
  const b = c * Math.sin(h * Math.PI / 180);
  const x = (l + 0.3963 * a + 0.2158 * b) ** 3;
  const y = (l - 0.1056 * a - 0.0639 * b) ** 3;
  const z = (l - 0.0895 * a - 1.2915 * b) ** 3;
  return `#${[4.0767 * x - 3.3077 * y + 0.231 * z, -1.2684 * x + 2.6098 * y - 0.3413 * z, -0.0042 * x - 0.7034 * y + 1.7076 * z].map((v) => {
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, s)) * 255).toString(16).padStart(2, "0");
  }).join("")}`;
}

const done = new Map<string, string>();

/** Pass an accent to dye strong colors with it; whites, greys, straw and leather stay what they are. */
export function finishColor(hex: string, accent?: string) {
  const key = hex + (accent ?? "");
  const known = done.get(key);
  if (known) return known;
  const color = toLch(hex);
  let result = color;
  if (accent && color.c > COLORFUL) {
    const main = toLch(accent);
    // Part of the original lightness survives, so bands and seams still stand out.
    result = { l: main.l * 0.7 + color.l * 0.3, c: main.c * 0.94, h: main.h };
  } else if (color.c > 0.035) result = { ...color, c: color.c * STRENGTH };
  const value = toHex(result);
  done.set(key, value);
  return value;
}

export const finish = (art: string, accent?: string) => art.replace(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi, (hex) => finishColor(hex, accent));
