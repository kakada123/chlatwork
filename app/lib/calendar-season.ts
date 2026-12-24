/** Which costume the calendar's robot wears. The first match wins, so mourning is never covered by a party. */
const SEASONS: readonly (readonly [scene: string, events: readonly string[]])[] = [
  ["season-remembrance", ["victory-day", "king-fathers-memorial", "holocaust-remembrance", "remembrance-day"]],
  ["season-khmer-new-year", ["khmer-new-year", "national-culture"]],
  ["season-water-festival", ["water-festival"]],
  ["season-pchum-ben", ["pchum-ben", "kan-ben"]],
  ["season-christmas", ["christmas-eve", "christmas", "boxing-day"]],
  ["season-new-year", ["new-year", "new-years-eve"]],
  ["season-national", ["independence-day", "constitution-day", "coronation-day", "kings-birthday", "queen-mothers-birthday", "peace-day"]],
  ["season-lantern", ["chinese-new-year", "chinese-new-years-eve", "mid-autumn", "lantern-festival"]],
  ["season-holy", ["visak-bochea", "meak-bochea", "asalha-bochea", "buddhist-lent-start", "buddhist-lent-end", "kathin-start", "kathin-end"]],
  ["season-love", ["valentines-day", "mothers-day", "fathers-day", "white-day", "womens-day", "families-day"]],
];

export function calendarSeason(day: { holyDay: boolean; events: readonly { id: string }[] }) {
  const found = SEASONS.find(([, ids]) => day.events.some((event) => ids.includes(event.id)));
  return found?.[0] ?? (day.holyDay ? "season-holy" : "season-day");
}
