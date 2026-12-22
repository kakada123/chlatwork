export const DEFAULT_ZONE = "Asia/Phnom_Penh";
const cache = new Map<string, Intl.DateTimeFormat>();
const pad = (n: number) => String(n).padStart(2, "0");

/** Wall-clock fields of an instant in a named timezone. */
export function zoned(at: number, zone: string) {
  let format = cache.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
    cache.set(zone, format);
  }
  const part = Object.fromEntries(
    format.formatToParts(at).map((p) => [p.type, Number(p.value)]),
  );
  const date = `${part.year}-${pad(part.month)}-${pad(part.day)}`;
  const time = `${pad(part.hour)}:${pad(part.minute)}`;
  return { date, time, weekday: new Date(date + "T00:00Z").getUTCDay() };
}
/** Convert a datetime-local value entered for a timezone into an instant. */
export function instant(local: string, zone: string) {
  const wall = Date.parse(local + "Z");
  let at = wall;
  // The second pass corrects dates next to a daylight-saving transition.
  for (let i = 0; i < 2; i++) {
    const seen = zoned(at, zone);
    at = wall - (Date.parse(`${seen.date}T${seen.time}Z`) - at);
  }
  return at;
}
export function addDays(date: string, days: number) {
  return new Date(Date.parse(date + "T00:00Z") + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
export type Window = {
  hours: { start: string; end: string };
  days: number[];
};
export function isOpen(at: number, { hours, days }: Window, zone: string) {
  const { time, weekday } = zoned(at, zone);
  const { start, end } = hours;
  if (start === end) return days.includes(weekday);
  if (start < end) return days.includes(weekday) && time >= start && time < end;
  // The early hours of an overnight window belong to the day it opened.
  return (
    (time >= start && days.includes(weekday)) ||
    (time < end && days.includes((weekday + 6) % 7))
  );
}
export function nextOpen(at: number, window: Window, zone: string) {
  if (isOpen(at, window, zone)) return at;
  const { date } = zoned(at, zone);
  const opens =
    window.hours.start === window.hours.end ? "00:00" : window.hours.start;
  for (let i = 0; i <= 7; i++) {
    const candidate = instant(`${addDays(date, i)}T${opens}`, zone);
    if (candidate > at && isOpen(candidate, window, zone)) return candidate;
  }
  return 0;
}
