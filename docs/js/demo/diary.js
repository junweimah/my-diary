// Turns the made-up story into two years of diary days that end yesterday.
// The same date always gives the same diary, so reloading brings back exactly what was there.
import { addDays } from '../dates.js';
import { daysBetween, weekdayOf } from '../stats.js';
import { DATES, EXTRAS, MARKS, ORDINARY, RARE, STORY, THANKS } from './story.js';

// Random numbers that come out the same every time.
export function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const TONES = ['good', 'calm', 'neutral', 'low', 'hard'];
const USUAL = [34, 26, 15, 14, 11];
// Stretches of life that felt different, in weeks ago: [from, to, how likely each tone is].
const STRETCHES = [
  [94, 87, [8, 10, 14, 26, 42]], [78, 74, [44, 20, 12, 12, 12]], [67, 63, [12, 22, 14, 34, 18]], [40, 33, [52, 24, 10, 8, 6]],
  [30, 30, [5, 12, 15, 34, 34]], [18, 17, [16, 14, 14, 18, 38]], [12, 9, [36, 16, 12, 16, 20]], [6, 0, [46, 28, 12, 9, 5]],
];
const SECOND = {
  good: ['grateful', 'calm', 'excited', 'loved', 'tired'], calm: ['happy', 'grateful', 'tired', 'neutral'], neutral: ['calm', 'tired'], low: ['calm', 'anxious', 'grateful', 'sad'], hard: ['tired', 'anxious', 'sad'],
};
const SIZES = [[1600, 1200], [1600, 1200], [1200, 1600], [1400, 1400]];

export function makeDiary(today) {
  const random = randomFrom(20_260);
  const chance = (part) => random() < part;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const monday = addDays(today, -weekdayOf(today));
  const weeksAgo = (date) => Math.round(daysBetween(addDays(date, -weekdayOf(date)), monday) / 7);

  const story = new Map(STORY.map(([weeks, weekday, ...rest]) => [addDays(monday, weekday - weeks * 7), rest]));
  const start = addDays(monday, -STORY[0][0] * 7);

  // Whatever was used longest ago comes up next, so nothing repeats before it has to.
  const used = new Map();
  const times = new Map();
  let turn = 0;
  function next(list) {
    const least = Math.min(...list.map((item) => used.get(item) ?? 0));
    const item = pick(list.filter((other) => (used.get(other) ?? 0) <= least));
    used.set(item, ++turn);
    times.set(item, (times.get(item) ?? 0) + 1);
    return item;
  }
  const isTimeFor = (weeks, since, until) => (since == null || weeks <= since) && (until == null || weeks >= until);

  let photoCount = 0;
  const photosOf = (scenes) => scenes.map((scene) => {
    const [w, h] = pick(SIZES);
    const id = `drawn-${scene}-${++photoCount}`;
    return { id, thumb: `${id}-small`, w, h };
  });

  // "On this day" is one of the first things to be seen, so those days are good ones with a photo.
  const isAnniversary = (date) => date.slice(5) === today.slice(5);

  function ordinary(date, weeks) {
    const isWeekend = weekdayOf(date) > 4;
    const weights = STRETCHES.find(([from, to]) => weeks <= from && weeks >= to)?.[2] ?? USUAL;
    let left = random() * 100;
    const isShown = isAnniversary(date);
    const tone = isShown ? 'good' : TONES[Math.max(0, weights.findIndex((weight) => (left -= weight) < 0))];
    const core = next(ORDINARY[tone].filter((item) => (!isShown || item.pictures.length) && (!item.on || (item.on === 'we') === isWeekend)
      && !(RARE.has(item.title) && times.get(item) >= 2) && isTimeFor(weeks, item.since, item.until)));
    const moods = [core.moods];
    if (chance(0.3)) moods.push(pick(SECOND[tone].filter((mood) => mood !== core.moods)));
    const extras = chance(0.65) ? [next(EXTRAS[tone])] : [];
    if (extras.length && chance(0.3)) extras.push(next(EXTRAS[tone].filter((text) => text !== extras[0])));
    const scenes = core.pictures.filter((_, i) => isShown || chance(i ? 0.35 : 0.5));
    return { moods: chance(0.05) ? [] : moods, title: core.title, content: core.text + (extras.length ? (chance(0.5) ? '\n\n' : ' ') : '') + extras.join(' '), photos: photosOf(scenes) };
  }
  function thanks(weeks) {
    const list = THANKS.filter(([, since, until]) => isTimeFor(weeks, since, until));
    return Array.from({ length: pick([1, 2, 2, 3, 3, 4]) }, () => next(list)[0]);
  }

  const days = [];
  for (let date = start; date < today; date = addDays(date, 1)) {
    const weeks = weeksAgo(date);
    const occasion = DATES[date.slice(5)]?.[daysBetween(date, today) > 366 ? 0 : 1];
    const special = story.get(date) ?? occasion;
    if (special) {
      const [moods, title, content, scenes, items] = special;
      days.push({ date, moods: moods.split(','), title, content, photos: photosOf(scenes), items, ...MARKS[title] });
      continue;
    }
    // Some days are missed, more of them in the hard weeks and none in a few good stretches.
    const isSteady = (weeks <= 60 && weeks >= 53) || weeks <= 2;
    const missed = isSteady || isAnniversary(date) ? 0 : weeks <= 94 && weeks >= 87 ? 0.35 : 0.1;
    if (chance(missed)) {
      if (chance(0.3)) days.push({ date, moods: [], title: '', content: '', photos: [], items: thanks(weeks) });
      continue;
    }
    days.push({ date, ...ordinary(date, weeks), items: chance(0.6) ? thanks(weeks) : [] });
  }
  return days;
}
