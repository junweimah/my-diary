import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addDays } from '../docs/js/dates.js';
import { makeDiary } from '../docs/js/demo/diary.js';
import { picture, readName, SCENE_NAMES } from '../docs/js/demo/pictures.js';
import { DATES, EXTRAS, MARKS, ORDINARY, RARE, STORY } from '../docs/js/demo/story.js';
import { STARTER_MOODS } from '../docs/js/moods.js';
import { daysBetween } from '../docs/js/stats.js';
import { buildServiceWorker } from '../scripts/build-sw.mjs';

const TODAYS = ['2026-12-31', '2027-01-04', '2027-06-13', '2028-02-29', '2029-10-07'];

test('the demo diary covers two years and ends yesterday, whenever it is opened', () => {
  for (const today of TODAYS) {
    const days = makeDiary(today);
    assert.equal(days.at(-1).date, addDays(today, -1));
    assert.ok(daysBetween(days[0].date, today) >= 731);
    assert.ok(days.length > 600);
    assert.equal(new Set(days.map((day) => day.date)).size, days.length);
    assert.deepEqual(makeDiary(today), days);
  }
});

test('"On this day" has something with a photo for the last two years', () => {
  for (const today of TODAYS.filter((date) => !date.endsWith('02-29'))) {
    const own = makeDiary(today).filter((day) => day.date.slice(5) === today.slice(5));
    assert.equal(own.length, 2);
    assert.ok(own.every((day) => day.content), today);
  }
});

test('the demo diary only uses moods and pictures that exist', () => {
  const moods = new Set(STARTER_MOODS.map(([id]) => id));
  for (const today of TODAYS) {
    for (const day of makeDiary(today)) {
      assert.ok(day.moods.every((id) => moods.has(id)), day.date);
      assert.ok(day.photos.every(({ id, thumb }) => readName(id) && readName(thumb).isSmall), day.date);
    }
  }
  for (const scene of SCENE_NAMES) assert.doesNotMatch(picture(scene, 5, 400, 300), /NaN|undefined/);
  assert.equal(readName('fake-12'), null);
});

test('nobody turns up in the demo diary before the story brings them in', () => {
  const days = makeDiary(TODAYS[0]);
  const first = (title) => days.find((day) => day.title === title).date;
  const textOf = (day) => [day.title, day.content, ...day.items].join(' ');
  for (const [name, title] of [['Biscuit', 'Biscuit'], ['Sam', 'The new person at pottery'], ['museum', 'The museum is hiring']]) {
    const early = days.filter((day) => day.date < first(title) && new RegExp(`\\b${name}\\b`).test(textOf(day)));
    assert.deepEqual(early.map((day) => day.date), [], name);
  }
});

test('the list of rare days matches the ordinary days, and they stay rare', () => {
  const titles = Object.values(ORDINARY).flat().map((day) => day.title);
  for (const title of RARE) {
    assert.ok(titles.includes(title), title);
    assert.ok(makeDiary(TODAYS[0]).filter((day) => day.title === title).length <= 2, title);
  }
  assert.ok(STORY.length && Object.keys(DATES).length && EXTRAS.good.length);
});

test('every star and first time in the demo belongs to a day of the story', () => {
  const days = makeDiary(TODAYS[0]);
  for (const title of Object.keys(MARKS)) assert.equal(days.filter((day) => day.title === title && (day.starred || day.firsts)).length, 1, title);
});

test('the demo page cannot reach the internet and is not copied to people\'s devices', () => {
  const page = readFileSync(new URL('../docs/demo.html', import.meta.url), 'utf8');
  assert.match(page, /connect-src 'none'/);
  assert.doesNotMatch(page, /https:|manifest" href/);
  assert.ok(page.indexOf('js/demo/start.js') < page.indexOf('js/theme.js') && page.indexOf('js/theme.js') < page.indexOf('js/main.js'));
  assert.doesNotMatch(buildServiceWorker(), /"(demo\.html|css\/demo|js\/demo)/);
  assert.doesNotMatch(readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8'), /demo/);
});
