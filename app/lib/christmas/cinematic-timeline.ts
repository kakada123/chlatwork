/**
 * The whole film is a function of one clock, in seconds. Pictures, words and fireworks all read it,
 * so they cannot drift apart, and stopping the clock pauses everything at once.
 */
export type Track = readonly (readonly [number, number])[];

/** Reads a track with one smooth curve through its keys, never overshooting a value. */
export function sample(track: Track, time: number) {
  const last = track.length - 1;
  if (time <= track[0]![0]) return track[0]![1];
  if (time >= track[last]![0]) return track[last]![1];
  let index = 0;
  while (time >= track[index + 1]![0]) index += 1;
  const slope = (at: number) => (track[at + 1]![1] - track[at]![1]) / (track[at + 1]![0] - track[at]![0]);
  const tangent = (at: number) => {
    if (at === 0 || at === last) return 0;
    const before = slope(at - 1);
    const after = slope(at);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  const [from, start] = track[index]!;
  const [to, end] = track[index + 1]!;
  const span = to - from;
  const p = (time - from) / span;
  const p2 = p * p;
  const p3 = p2 * p;
  return (2 * p3 - 3 * p2 + 1) * start + (p3 - 2 * p2 + p) * span * tangent(index) + (3 * p2 - 2 * p3) * end + (p3 - p2) * span * tangent(index + 1);
}

export interface Shot {
  x: Track;
  y: Track;
  zoom: Track;
}

/** Everything that moves between a tall phone and a wide screen. World units: the screen is 1000 tall. */
export interface Composition {
  tall: boolean;
  couple: number;
  tree: { x: number; base: number; height: number };
  lamp: number;
  moon: { x: number; y: number; size: number };
  heart: { x: number; y: number; size: number };
  shot: Shot;
}

export function compose(width: number, height: number): Composition {
  const tall = width / height < 0.9;
  if (tall) {
    const couple = -72;
    return {
      tall,
      couple,
      tree: { x: 106, base: 262, height: 400 },
      lamp: -196,
      moon: { x: -146, y: -180, size: 84 },
      heart: { x: 26, y: -285, size: 142 },
      shot: {
        x: [[0, 0], [5, 0], [9, -38], [13, couple], [17, 26], [21, 24], [25.5, couple + 6], [38.5, couple + 3], [45, 0]],
        y: [[0, -560], [5.2, -46], [9, 34], [13, 74], [17, 24], [21, 32], [25.5, 96], [38.5, 100], [45, 4]],
        zoom: [[0, 1], [5, 1.02], [9, 1.2], [13, 1.42], [17, 1.1], [21, 1.2], [25.5, 1.5], [38.5, 1.62], [45, 1]],
      },
    };
  }
  const couple = 6;
  return {
    tall,
    couple,
    tree: { x: 335, base: 272, height: 560 },
    lamp: -300,
    moon: { x: -Math.min(640, (500 * width) / height * 0.8), y: -395, size: 118 },
    heart: { x: 0, y: -285, size: 175 },
    shot: {
      x: [[0, -40], [5, 0], [13, couple], [17, 150], [21, 168], [25.5, couple + 22], [38.5, couple + 12], [45, 20]],
      y: [[0, -560], [5.2, -46], [9, 34], [13, 74], [17, 0], [21, 8], [25.5, 96], [38.5, 102], [45, 4]],
      zoom: [[0, 1], [5, 1.02], [9, 1.2], [13, 1.44], [17, 1.14], [21, 1.22], [25.5, 1.5], [38.5, 1.64], [45, 1]],
    },
  };
}

export const LIGHTS = {
  village: [[1.4, 0], [6.5, 1]] as Track,
  tree: [[13.6, 0], [18.4, 1]] as Track,
  star: [[17.9, 0], [19.4, 1]] as Track,
  dim: [[20.8, 0], [24, 1], [38, 1], [40.5, 0]] as Track,
  wonder: [[13, 0.15], [19, 0.6], [24, 0.45], [39, 0.45], [42, 1]] as Track,
  textSparkle: [[5.8, 0], [7.4, 1], [11.5, 1], [13, 0]] as Track,
};

export type Firework = { at: number; x: number; y: number; size: number; kind: "gold" | "rose" | "heart" };

/** Places are shares of the visible half-width, so nothing bursts off-screen. The heart opens before the last words arrive. */
export const FIREWORKS: readonly Firework[] = [
  { at: 39.4, x: -0.55, y: -190, size: 0.8, kind: "gold" },
  { at: 40.1, x: 0.5, y: -300, size: 0.9, kind: "gold" },
  { at: 41.1, x: 0, y: 0, size: 1, kind: "heart" },
  { at: 44.4, x: -0.66, y: -250, size: 0.85, kind: "rose" },
  { at: 45.6, x: 0.62, y: -330, size: 0.9, kind: "gold" },
  { at: 47.4, x: -0.4, y: -370, size: 0.75, kind: "gold" },
  { at: 49, x: 0.7, y: -230, size: 0.8, kind: "rose" },
];

export const STORY_END = 50;

/** When each line of words arrives (`lines`) and when its message leaves (`out`). The last one stays. */
export const MESSAGES = [
  { id: "opening", lines: [1.3], out: 4.7 },
  { id: "began", lines: [6, 7.4], out: 12.7 },
  { id: "christmas", lines: [13.9, 15.4], out: 20.7 },
  { id: "always", lines: [22.2, 26.3, 29.2, 33.8], out: 39 },
  { id: "greeting", lines: [43.4, 44.5, 46, 47.4], out: Number.POSITIVE_INFINITY },
] as const;

/** How many lines of each message are showing, or -1 once it has left. */
export const messageProgress = (time: number) =>
  MESSAGES.map((message) => (time >= message.out ? -1 : message.lines.filter((line) => time >= line).length));

/** A clock that only counts frames that were really shown, so a hidden tab never skips the story. */
export function createClock() {
  let time = 0;
  let previous: number | undefined;
  return {
    get time() { return time; },
    tick(now: number) {
      const step = previous === undefined ? 0 : Math.min(0.1, (now - previous) / 1000);
      previous = now;
      time += step;
      return step;
    },
    /** Keeps the story at its first moment while the frames go on. */
    hold() { time = 0; },
    pause() { previous = undefined; },
    seek(to: number) { time = to; previous = undefined; },
  };
}
