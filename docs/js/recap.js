// Works out the recap of a month from the diary itself, on this device. Nothing is stored,
// so a recap always matches the entries as they are now.
import { addDays, format } from './dates.js';
import { hasDiary } from './journal.js';
import { groupsOf, MOOD_GROUPS } from './moods.js';
import { isWeekend, leaders, listOf } from './mood-line.js';
import { addMonths } from './search.js';
import { groupDays, partsOf, rangeOf, statsFor, wordCount } from './stats.js';

const CARD_DAYS = 7; // how long the card stays at the top of Entries
const MIN_STRETCH = 3;
const PHOTOS = 6;
const TOPICS = 5;
const LINE = 90;

const first = (month) => `${month}-01`;
export const longMonth = (month) => format(first(month), { month: 'long' });
const wordsOf = (day) => wordCount(day.title) + wordCount(day.content);

// One short summary for each month that has anything in it, newest first.
export function recapMonths(days) {
  return [...Map.groupBy(days, (day) => day.date.slice(0, 7))].map(([month, own]) => {
    const dates = [...Map.groupBy(own, (day) => day.date).values()].map((list) => list.flatMap((day) => day.moods));
    const counts = MOOD_GROUPS.map(({ id, label }) => ({ id, label, count: dates.filter((moods) => groupsOf(moods).includes(id)).length }));
    const written = new Set(own.filter(hasDiary).map((day) => day.date)).size;
    return {
      month, written, groups: counts.filter((group) => group.count), mood: leaders(dates.flatMap((moods) => [...new Set(moods)]), { atLeast: 1, atMost: Infinity }).ids[0] ?? '',
      words: own.reduce((sum, day) => sum + wordsOf(day), 0), gratitudes: own.reduce((sum, day) => sum + day.items.length, 0),
      withMood: dates.filter((moods) => groupsOf(moods).length).length,
    };
  }).sort((a, b) => (a.month < b.month ? 1 : -1));
}

// The month whose recap is announced at the top of Entries, during the first week of the next one.
export function monthToAnnounce(today, hidden) {
  const month = addMonths(today.slice(0, 7), -1);
  return Number(today.slice(8)) <= CARD_DAYS && hidden !== month ? month : '';
}

// Days in a row whose first mood is in one of the groups. A day without one ends the run.
function stretches(dates, groups) {
  const runs = [];
  for (const { date, moods } of dates) {
    if (!groups.includes(groupsOf(moods.slice(0, 1))[0])) continue;
    const last = runs.at(-1);
    if (last && addDays(last.to, 1) === date) Object.assign(last, { to: date, length: last.length + 1 });
    else runs.push({ from: date, to: date, length: 1 });
  }
  return runs.filter((run) => run.length >= MIN_STRETCH);
}
const longest = (runs) => runs.reduce((best, run) => (run.length > (best?.length ?? 0) ? run : best), null);
const spanText = ({ from, to }) => `${Number(from.slice(8))} to ${format(to, { day: 'numeric', month: 'long' })}`;

function sentences(stats, dates, nameOf, best, hardest) {
  const lines = [];
  const dayWord = (n) => (n === 1 ? 'day' : 'days');
  if (stats.written) lines.push(stats.written === stats.possible ? `You wrote every day, ${stats.written} ${dayWord(stats.written)} in all.` : `You wrote on ${stats.written} of ${stats.possible} ${dayWord(stats.possible)}.`);
  else if (dates.length) lines.push(`You wrote down what you were grateful for on ${dates.length} ${dayWord(dates.length)}.`);
  const top = leaders(dates.flatMap((day) => day.moods));
  if (top.ids.length) {
    const weekends = top.ids.length === 1 ? dates.filter((day) => day.moods.includes(top.ids[0]) && isWeekend(day.date)).length : 0;
    const where = weekends === top.count ? ', all at weekends' : weekends > 1 && weekends * 2 >= top.count ? `, ${weekends} of them at weekends` : '';
    lines.push(`${listOf(top.ids.map(nameOf))} came up most, on ${top.count} days${top.ids.length > 1 ? ' each' : where}.`);
  }
  if (hardest) lines.push(`The hardest stretch was ${spanText(hardest)}.`);
  if (best) lines.push(`The best ${hardest ? 'was' : 'stretch was'} ${spanText(best)}.`);
  return lines.join(' ');
}

// Up to three days worth opening again, each with the reason it was picked.
function standOuts(entries, hardRuns) {
  const cards = [];
  const add = (why, day) => { if (day && !cards.some((card) => card.day === day)) cards.push({ why, day }); };
  const isFree = (day) => !cards.some((card) => card.day === day);
  const most = (value, least) => entries.filter((day) => isFree(day) && value(day) >= least).reduce((best, day) => (!best || value(day) > value(best) ? day : best), null);
  add('Longest entry', most(wordsOf, 1));
  add('Most photos', most((day) => day.photos.length, 2));
  for (const run of hardRuns) {
    const day = entries.find((entry) => entry.date === addDays(run.to, 1) && groupsOf(entry.moods.slice(0, 1))[0] === 'good');
    if (day && isFree(day)) { add(`After ${run.length} hard days`, day); break; }
  }
  return entries.length > cards.length ? cards : [];
}

const firstLine = (text) => {
  const line = text.trim().split('\n')[0];
  return line.length > LINE ? `${line.slice(0, LINE).replace(/\s+\S*$/, '')}…` : line;
};
export const headline = (day) => day.title.trim() || firstLine(day.content) || (day.photos.length ? 'Photos' : firstLine(day.items.join(' · '))) || day.firsts[0] || 'No text';

export function recapOf(days, month, { today, nameOf }) {
  const own = days.filter((day) => day.date.startsWith(month)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const all = groupDays(days);
  const stats = statsFor(all, { period: 'month', date: first(month), today });
  const dates = [...groupDays(own).values()];
  const hardRuns = stretches(dates, ['low', 'hard']);
  const entries = own.filter(hasDiary);
  const isOpen = today.startsWith(month);
  const before = addMonths(month, -1);
  const earlier = days.some((day) => day.date.startsWith(before) && hasDiary(day)) ? statsFor(all, { period: 'month', date: first(before), today }) : null;

  // A photo from each of several days, spread over the month.
  const withPhotos = own.filter((day) => day.photos.length);
  const picked = withPhotos.length > PHOTOS ? Array.from({ length: PHOTOS }, (_, i) => withPhotos[Math.round((i * (withPhotos.length - 1)) / (PHOTOS - 1))]) : withPhotos;

  return {
    month, isOpen, stats, hasEntries: entries.length > 0,
    lead: sentences(stats, dates, nameOf, longest(stretches(dates, ['good'])), longest(hardRuns)),
    groups: stats.groups.filter((group) => group.count),
    firsts: own.flatMap((day) => day.firsts.map((text) => ({ day, text }))),
    favourites: own.filter((day) => day.starred),
    standOuts: standOuts(entries, hardRuns),
    weeks: partsOf('month', rangeOf('month', first(month))).map((part) => ({ ...part, days: own.filter((day) => day.date >= part.from && day.date <= part.to) })).filter((week) => week.days.length),
    photos: picked.map((day) => ({ day, photo: day.photos[0] })),
    topics: stats.topics.slice(0, TOPICS),
    // A month that is still going can't be compared with a whole one.
    compared: !isOpen && earlier && entries.length ? { month: before, rows: [['Days written', stats.written, earlier.written], ['Words', stats.words, earlier.words], ['Photos', stats.photos, earlier.photos]] } : null,
  };
}
