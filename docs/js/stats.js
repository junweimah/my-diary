// Works out the numbers for the Stats screen, all on this device.
import { addDays, format, monthName, shortDate } from './dates.js';
import { hasDiary } from './journal.js';
import { groupsOf, MOOD_GROUPS } from './moods.js';
import { addMonths } from './search.js';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TOP_WORDS = 12;
const TOP_PAIRS = 5;

export const weekdayOf = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

// ---- words ----

const HAN = /\p{Script=Han}/gu;
const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu;
const counted = new Map(); // diary texts rarely change, so each is counted once

// Chinese has no spaces, so each character counts as one word, as in Microsoft Word.
export function wordCount(text) {
  if (!text) return 0;
  if (!counted.has(text)) counted.set(text, (text.match(HAN)?.length ?? 0) + (text.replace(HAN, ' ').match(WORD)?.length ?? 0));
  return counted.get(text);
}

const COMMON = new Set(`a about after again all also always am an and another any are around as at back be because been before being best better but by can could day days did do does doing done down
each enough even every everything few finally first for from get gets getting give given go going good got grateful gratitude great had happy has have having he her here him his how i i'm i've if im in into is it it's
its just keep kept last let life like little lot lots made make making many me more most much my myself new nice no not now of off on one only or other our out over own really s same see she so some someone
something still such t than thank thankful thanks that that's the their them then there these they thing things this those through time to today together tomorrow tonight too two up us very was way we well went
were what when where which while who will with without would year yesterday yet you your able`.split(/\s+/));

const splitWords = new Intl.Segmenter('zh', { granularity: 'word' });
function topicsIn(text) {
  const plain = text.toLocaleLowerCase().replaceAll('’', '\'');
  const words = (plain.replace(HAN, ' ').match(WORD) ?? []).map((word) => word.replace(/'s$|^'+|['-]+$/g, ''))
    .filter((word) => word.length > 2 && !COMMON.has(word) && !/^\d+$/.test(word));
  const chinese = plain.search(HAN) < 0 ? [] : [...splitWords.segment(plain)].map(({ segment }) => segment).filter((word) => word.length > 1 && /^\p{Script=Han}+$/u.test(word));
  return [...words, ...chinese];
}

// ---- periods ----

export function rangeOf(period, date, first) {
  if (period === 'week') {
    const from = addDays(date, -weekdayOf(date));
    return { from, to: addDays(from, 6) };
  }
  if (period === 'month') {
    const month = date.slice(0, 7);
    return { from: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) };
  }
  if (period === 'year') return { from: `${date.slice(0, 4)}-01-01`, to: `${date.slice(0, 4)}-12-31` };
  return { from: first ?? date, to: date };
}

export function stepDate(period, date, count) {
  if (period === 'week') return addDays(date, 7 * count);
  if (period === 'month') return `${addMonths(date.slice(0, 7), count)}-01`;
  return `${Number(date.slice(0, 4)) + count}-01-01`;
}

export function rangeName(period, { from, to }) {
  if (period === 'week') return `${format(from, { day: 'numeric', month: 'short' })} to ${format(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  if (period === 'month') return monthName(from);
  return period === 'year' ? from.slice(0, 4) : 'All time';
}

const everyDay = (from, to) => Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i));
const dayPart = (date) => ({ label: format(date, { day: 'numeric' }), name: shortDate(date), from: date, to: date });

// The columns of a chart: short label, full name and the dates each one covers.
export function partsOf(period, { from, to }, { isFine = false } = {}) {
  if (period === 'week') return everyDay(from, to).map((date, i) => ({ ...dayPart(date), label: WEEKDAYS[i] }));
  if (period === 'month' && isFine) return everyDay(from, to).map(dayPart);
  if (period === 'month') {
    const parts = [];
    for (let start = from; start <= to; start = addDays(start, 7 - weekdayOf(start))) {
      const end = [addDays(start, 6 - weekdayOf(start)), to].sort()[0];
      const label = start === end ? format(start, { day: 'numeric' }) : `${Number(start.slice(8))}–${Number(end.slice(8))}`;
      parts.push({ label, name: `${label} ${format(start, { month: 'short' })}`, from: start, to: end });
    }
    return parts;
  }
  if (period === 'year') {
    return Array.from({ length: 12 }, (_, i) => {
      const month = addMonths(from.slice(0, 7), i);
      const label = format(`${month}-01`, { month: 'short' }).slice(0, 3);
      return { label, short: label[0], name: monthName(`${month}-01`), ...rangeOf('month', `${month}-01`) };
    });
  }
  const years = [];
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) years.push({ label: String(year), name: String(year), from: `${year}-01-01`, to: `${year}-12-31` });
  return years;
}

// ---- counting ----

// One item for each date, even when a date has two entries.
export function groupDays(days) {
  const dates = new Map();
  for (const day of days) {
    const sum = dates.get(day.date) ?? { date: day.date, moods: [], words: 0, photos: 0, items: [], isWritten: false };
    sum.moods = [...new Set([...sum.moods, ...day.moods])];
    sum.words += wordCount(day.title) + wordCount(day.content);
    sum.photos += day.photos.length;
    sum.items = [...sum.items, ...day.items];
    sum.isWritten ||= hasDiary(day);
    dates.set(day.date, sum);
  }
  return dates;
}

export function streaks(dates, today) {
  const written = [...dates.values()].filter((day) => day.isWritten).map((day) => day.date).sort();
  let longest = { length: 0, from: '', to: '' };
  let from = '';
  written.forEach((date, i) => {
    if (!i || addDays(written[i - 1], 1) !== date) from = date;
    const length = daysBetween(from, date) + 1;
    if (length > longest.length) longest = { length, from, to: date };
  });
  // Today still counts as open until midnight.
  const last = written.at(-1);
  const current = last >= addDays(today, -1) && last <= today ? daysBetween(from, last) + 1 : 0;
  return { current, longest };
}

function tally(list) {
  const counts = new Map();
  for (const item of list) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts;
}
const ranked = (counts) => [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));

export function statsFor(dates, { period, date, today }) {
  const all = [...dates.values()].filter((day) => day.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = all.find((day) => day.isWritten)?.date ?? all[0]?.date ?? today;
  const range = rangeOf(period, period === 'all' ? today : date, all[0]?.date);
  const inRange = ({ from, to }) => all.filter((day) => day.date >= from && day.date <= to);
  const days = inRange(range);
  const written = days.filter((day) => day.isWritten);
  const sum = (list, value) => list.reduce((total, day) => total + value(day), 0);

  // Days before the diary began, and days still to come, don't count as missed.
  const from = range.from > first ? range.from : first;
  const to = range.to < today ? range.to : today;
  const possible = to < from ? 0 : daysBetween(from, to) + 1;

  // A period that is still going is compared with the same number of days of the one before.
  const isOpen = range.to > today && range.from <= today;
  let before = null;
  if (period !== 'all') {
    before = rangeOf(period, stepDate(period, range.from, -1));
    if (isOpen) before.to = [before.to, addDays(before.from, daysBetween(range.from, today))].sort()[0];
    if (before.to < (all[0]?.date ?? today)) before = null;
  }
  const moodsBefore = tally(before ? inRange(before).flatMap((day) => day.moods) : []);
  const moods = ranked(tally(days.flatMap((day) => day.moods))).map((mood) => ({ ...mood, before: before ? moodsBefore.get(mood.id) ?? 0 : null }));

  // Days in each calendar colour. A day with moods from two groups counts in both.
  const dayGroups = days.map((day) => groupsOf(day.moods));

  const split = (parts) => parts.map((part) => {
    const own = inRange(part);
    return { ...part, isFuture: part.from > today, written: own.filter((day) => day.isWritten).length, words: sum(own, (day) => day.words), moods: tally(own.flatMap((day) => day.moods)) };
  });
  const pairs = tally(days.flatMap(({ moods: list }) => {
    const sorted = list.toSorted();
    return sorted.flatMap((a, i) => sorted.slice(i + 1).map((b) => JSON.stringify([a, b])));
  }));

  return {
    range, isOpen, hasBefore: Boolean(before), first, possible,
    written: written.length, words: sum(days, (day) => day.words), photos: sum(days, (day) => day.photos), gratitudes: sum(days, (day) => day.items.length),
    moodDays: days.filter((day) => day.moods.length).length, moods,
    groups: MOOD_GROUPS.map(({ id, label }) => ({ id, label, count: dayGroups.filter((ids) => ids.includes(id)).length })),
    hasMixedDays: dayGroups.some((ids) => ids.length > 1),
    overTime: split(partsOf(period, range)),
    writing: split(partsOf(period, range, { isFine: true })),
    byWeekday: WEEKDAYS.map((label, i) => ({ label, name: format(addDays('2024-01-01', i), { weekday: 'long' }), moods: tally(days.filter((day) => weekdayOf(day.date) === i).flatMap((day) => day.moods)) })),
    pairs: ranked(pairs).filter(({ count }) => count > 1).slice(0, TOP_PAIRS).map(({ id, count }) => ({ ids: JSON.parse(id), count })),
    topics: ranked(tally(days.flatMap((day) => [...new Set(topicsIn(day.items.join('\n')))]))).filter(({ count }) => count > 1).slice(0, TOP_WORDS),
  };
}
