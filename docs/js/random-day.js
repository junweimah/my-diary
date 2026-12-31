// Picks a day to look back on. Every day comes up once before any comes up again.
const seen = new Set(); // forgotten when the app closes
const keyOf = (day) => day.entryId ?? day.date;

// `current` is the day on screen, which is never picked again straight away.
export function pickRandomDay(days, { current = null, random = Math.random, shown = seen } = {}) {
  const all = days.filter((day) => day.status === 'saved');
  const isCurrent = (day) => current && (current.entryId ? day.entryId === current.entryId : day.date === current.date);
  let left = all.filter((day) => !shown.has(keyOf(day)) && !isCurrent(day));
  if (!left.length) {
    shown.clear();
    left = all.filter((day) => !isCurrent(day));
  }
  const day = left[Math.floor(random() * left.length)] ?? null;
  if (day) shown.add(keyOf(day));
  return day;
}
