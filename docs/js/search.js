// Finding days: search words, filters, "On this day" and the calendar grid.
import { addDays } from './dates.js';

const EXCERPT = 320;

export const wordsIn = (text) => text.toLocaleLowerCase().split(/\s+/).filter(Boolean);

export const isFiltering = ({ text, mood, year, photos }) => Boolean(wordsIn(text).length || mood || year || photos);

export function matches(day, { text, mood, year, photos }) {
  if (mood && !day.moods.includes(mood)) return false;
  if (year && !day.date.startsWith(year)) return false;
  if (photos && !day.photos.length) return false;
  const words = wordsIn(text);
  if (!words.length) return true;
  const all = [day.title, day.content, ...day.firsts, ...day.items].join('\n').toLocaleLowerCase();
  return words.every((word) => all.includes(word));
}

// Splits text into [{ text, found }] so matches can be marked without using HTML.
export function markWords(text, words) {
  const lower = text.toLocaleLowerCase();
  // A few letters change length in lower case, which would shift the marks.
  if (!words.length || lower.length !== text.length) return [{ text, found: false }];
  const parts = [];
  let at = 0;
  while (at < text.length) {
    const [next] = words.map((word) => ({ start: lower.indexOf(word, at), length: word.length }))
      .filter(({ start }) => start >= 0).sort((a, b) => a.start - b.start || b.length - a.length);
    if (!next) break;
    if (next.start > at) parts.push({ text: text.slice(at, next.start), found: false });
    at = next.start + next.length;
    parts.push({ text: text.slice(next.start, at), found: true });
  }
  if (at < text.length) parts.push({ text: text.slice(at), found: false });
  return parts;
}

// The part of a long text around the first match, with about `lead` characters before it.
export function excerpt(text, words, lead = 20) {
  const lower = text.toLocaleLowerCase();
  const found = words.map((word) => lower.indexOf(word)).filter((index) => index >= 0);
  const first = found.length ? Math.min(...found) : 0;
  if (first < lead * 2) return text.slice(0, EXCERPT);
  const start = text.indexOf(' ', first - lead);
  const from = start >= 0 && start < first ? start + 1 : first;
  return `…${text.slice(from, from + EXCERPT)}`;
}

export function onThisDay(days, today) {
  return days.filter((day) => day.date < today && day.date.slice(5) === today.slice(5))
    .map((day) => ({ day, years: Number(today.slice(0, 4)) - Number(day.date.slice(0, 4)) }));
}

// Every photo with its day, by month, starting at `month` and going back in time.
export function photosByMonth(days, month) {
  const photos = days.filter((day) => day.date.slice(0, 7) <= month).flatMap((day) => day.photos.map((photo) => ({ photo, day })));
  return [...Map.groupBy(photos, ({ day }) => day.date.slice(0, 7))].map(([name, list]) => ({ month: name, photos: list }));
}

export function addMonths(month, count) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 7);
}

// The dates of a month, with nulls so the 1st falls under its weekday (Monday first).
export function monthGrid(month) {
  const first = `${month}-01`;
  const blanks = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const grid = Array(blanks).fill(null);
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) grid.push(date);
  return grid;
}
