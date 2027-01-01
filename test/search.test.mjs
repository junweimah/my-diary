import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, excerpt, isFiltering, markWords, matches, monthGrid, onThisDay, photosByMonth } from '../docs/js/search.js';

const NONE = { text: '', mood: '', year: '', photos: false };
const day = (changes) => ({ date: '2026-12-13', title: '', content: '', moods: [], photos: [], firsts: [], starred: false, items: [], ...changes });

test('search looks in title, text and gratitudes, ignoring capitals', () => {
  const entry = day({ title: 'Beach Day', content: '今天很好', items: ['good noodles'] });
  for (const text of ['beach', 'BEACH noodles', '很好', ' ']) assert.ok(matches(entry, { ...NONE, text }), text);
  assert.ok(!matches(entry, { ...NONE, text: 'beach mountain' }));
});

test('filters combine', () => {
  const entry = day({ moods: ['tired', 'calm'], photos: [{}] });
  assert.ok(matches(entry, { text: '', mood: 'calm', year: '2026', photos: true }));
  assert.ok(!matches(entry, { ...NONE, year: '2025' }));
  assert.ok(!matches(entry, { ...NONE, mood: 'proud' }));
  assert.ok(!matches(day({}), { ...NONE, photos: true }));
  assert.equal(isFiltering(NONE), false);
  assert.equal(isFiltering({ ...NONE, text: '  ' }), false);
});

test('marking matches never changes the text', () => {
  const text = 'Tea <b>and</b> tea leaves, İstanbul';
  for (const words of [['tea'], ['te', 'tea'], ['zzz'], [], ['<b>']]) {
    assert.equal(markWords(text, words).map((part) => part.text).join(''), text);
  }
  assert.deepEqual(markWords('Tea and tea', ['tea']).filter((part) => part.found).map((part) => part.text), ['Tea', 'tea']);
});

test('a match deep inside a long text is shown', () => {
  const text = `${'filler words '.repeat(100)}the lighthouse ${'more words '.repeat(100)}`;
  assert.ok(excerpt(text, ['lighthouse']).includes('lighthouse'));
  assert.ok(excerpt('字'.repeat(300) + '灯塔', ['灯塔']).includes('灯塔'));
  assert.equal(excerpt('short text', ['text']), 'short text');
});

test('"On this day" finds the same date in earlier years only', () => {
  const days = ['2026-12-13', '2025-12-13', '2025-12-12', '2021-12-13', '2027-12-13'].map((date) => day({ date }));
  assert.deepEqual(onThisDay(days, '2026-12-13').map(({ day: d, years }) => [d.date, years]), [['2025-12-13', 1], ['2021-12-13', 5]]);
});

test('calendar months line up under Monday to Sunday', () => {
  const december = monthGrid('2026-12'); // 1 December 2026 is a Tuesday
  assert.deepEqual(december.slice(0, 3), [null, '2026-12-01', '2026-12-02']);
  assert.equal(december.at(-1), '2026-12-31');
  assert.equal(monthGrid('2028-02').filter(Boolean).length, 29);
  assert.deepEqual([addMonths('2026-01', -1), addMonths('2026-12', 1)], ['2025-12', '2027-01']);
});

test('photos are grouped by month, from the chosen month back in time', () => {
  const day = (date, ...photos) => ({ date, photos });
  const days = [day('2026-03-09', 'e'), day('2026-02-20', 'c', 'd'), day('2026-02-01', 'b'), day('2026-01-15'), day('2025-12-31', 'a')];
  const names = (month) => photosByMonth(days, month).map((group) => [group.month, group.photos.map(({ photo }) => photo).join('')]);
  assert.deepEqual(names('2026-02'), [['2026-02', 'cdb'], ['2025-12', 'a']]);
  assert.deepEqual(names('2026-04')[0], ['2026-03', 'e']);
  assert.equal(photosByMonth(days, '2026-02')[0].photos[2].day.date, '2026-02-01');
  assert.deepEqual(names('2025-11'), []);
});
