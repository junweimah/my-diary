// The numbers and words behind the mood line in Stats. No screen code in here.
import { format } from './dates.js';
import { groupsOf, MOOD_GROUPS } from './moods.js';
import { weekdayOf } from './stats.js';

// From the top of the chart to the bottom. The groups follow the same order as the calendar's key.
const ORDER = ['joyful', 'excited', 'loved', 'happy', 'grateful', 'proud', 'calm', 'neutral', 'tired', 'lonely', 'sad', 'tearful', 'crying', 'unwell', 'anxious', 'stressed', 'angry'];

export const isWeekend = (date) => weekdayOf(date) > 4;
export const listOf = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

// The moods that were used, best first. Moods with no place in the order go last.
export function moodRows(moodLists) {
  const place = (id) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
  return [...new Set(moodLists.flat())].sort((a, b) => place(a) - place(b) || (a < b ? -1 : 1));
}

// The highest count and who has it. Nothing if it is only one day or shared by too many.
export function leaders(ids, { atLeast = 2, atMost = 2 } = {}) {
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  const most = Math.max(0, ...counts.values());
  const top = [...counts].filter(([, count]) => count === most).map(([id]) => id);
  return most >= atLeast && top.length <= atMost ? { ids: top, count: most } : { ids: [], count: 0 };
}

const NAMED_DAYS = 3;
export function weekSentence(days) {
  const sentence = (groups, word) => {
    const own = days.filter((day) => groups.includes(groupsOf(day.moods.slice(0, 1))[0]));
    if (!own.length) return '';
    return `${word} on ${own.length > NAMED_DAYS ? `${own.length} days` : listOf(own.map((day) => format(day.date, { weekday: 'long' })))}.`;
  };
  return [sentence(['good'], 'Good'), sentence(['hard'], 'Hard')].filter(Boolean).join(' ');
}

export function monthSentence(days, nameOf) {
  const part = (name, own) => {
    const { ids } = leaders(own.flatMap((day) => day.moods));
    return ids.length ? `${name} were mostly ${listOf(ids.map(nameOf))}.` : '';
  };
  return [part('Weekends', days.filter((day) => isWeekend(day.date))), part('Weekdays', days.filter((day) => !isWeekend(day.date)))].filter(Boolean).join(' ');
}

// Days of each mood colour in each part (a month or a year). Parts still to come are left out,
// and so are the parts before the first mood.
export function groupLines(days, parts, today) {
  const counted = parts.filter((part) => part.from <= today).map((part) => {
    const own = days.filter((day) => day.date >= part.from && day.date <= part.to).map((day) => groupsOf(day.moods));
    return { ...part, counts: Object.fromEntries(MOOD_GROUPS.map(({ id }) => [id, own.filter((ids) => ids.includes(id)).length])) };
  });
  const first = counted.findIndex((part) => Object.values(part.counts).some(Boolean));
  return first < 0 ? [] : counted.slice(first);
}

export function peakSentence(lines) {
  if (lines.length < 2) return '';
  const part = (id, name) => {
    const most = Math.max(...lines.map((line) => line.counts[id]));
    const top = lines.filter((line) => line.counts[id] === most);
    return most > 1 && top.length < 3 ? `${name} days were most in ${listOf(top.map((line) => line.name.replace(/ \d{4}$/, '')))}.` : '';
  };
  return [part('good', 'Good'), part('hard', 'Hard')].filter(Boolean).join(' ');
}

// A round number for the top of the chart, and the lines below it.
export function ticksFor(most) {
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((value) => value * 4 >= most) ?? 100;
  const steps = Math.max(1, Math.ceil(most / step));
  return Array.from({ length: steps + 1 }, (_, i) => i * step);
}
