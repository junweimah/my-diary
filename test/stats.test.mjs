import test from 'node:test';
import assert from 'node:assert/strict';
import { groupDays, partsOf, rangeOf, statsFor, stepDate, streaks, wordCount } from '../docs/js/stats.js';
import { addDays } from '../docs/js/dates.js';

const day = (date, more = {}) => ({ date, title: '', content: 'some words here', moods: [], photos: [], firsts: [], starred: false, items: [], ...more });
const run = (days, options) => statsFor(groupDays(days), { today: '2026-03-18', date: '2026-03-18', period: 'month', ...options });

test('words are counted with and without spaces', () => {
  assert.equal(wordCount('It\'s a well-known café, 3 times!'), 6);
  assert.equal(wordCount('今天很好 and calm'), 6);
  assert.equal(wordCount(''), 0);
});

test('weeks start on Monday and months split into weeks', () => {
  assert.deepEqual(rangeOf('week', '2026-03-01'), { from: '2026-02-23', to: '2026-03-01' });
  assert.deepEqual(rangeOf('month', '2028-02-10'), { from: '2028-02-01', to: '2028-02-29' });
  assert.deepEqual(partsOf('month', rangeOf('month', '2026-03-10')).map((part) => part.label), ['1', '2–8', '9–15', '16–22', '23–29', '30–31']);
  assert.equal(partsOf('month', rangeOf('month', '2026-03-10'), { isFine: true }).length, 31);
  assert.equal(stepDate('month', '2026-03-31', -1), '2026-02-01');
  assert.deepEqual(partsOf('all', { from: '2024-05-01', to: '2026-03-18' }).map((part) => part.label), ['2024', '2025', '2026']);
});

test('two entries on one date count as one day', () => {
  const stats = run([day('2026-03-02', { moods: ['calm'] }), day('2026-03-02', { moods: ['calm', 'tired'], photos: [{}, {}] })]);
  assert.deepEqual([stats.written, stats.words, stats.photos], [1, 6, 2]);
  assert.deepEqual(stats.moods.map(({ id, count }) => [id, count]), [['calm', 1], ['tired', 1]]);
});

test('days before the diary began and days to come are not missed days', () => {
  assert.equal(run([day('2026-03-10')]).possible, 9);
  assert.equal(run([day('2026-01-10')]).possible, 18);
  assert.equal(run([day('2026-01-10')], { date: '2026-02-01' }).possible, 28);
  // Gratitudes from before the diary do not make the diary look unwritten.
  assert.equal(run([day('2026-03-01', { content: '', items: ['tea'] }), day('2026-03-17')]).possible, 2);
});

test('a month still going is compared with the same days of the month before', () => {
  const days = [day('2026-03-05', { moods: ['calm'] }), day('2026-02-18', { moods: ['calm'] }), day('2026-02-19', { moods: ['calm'] })];
  assert.deepEqual(run(days).moods, [{ id: 'calm', count: 1, before: 1 }]);
  assert.deepEqual(run(days, { date: '2026-02-01' }).moods, [{ id: 'calm', count: 2, before: null }]);
});

test('streaks run up to today or yesterday', () => {
  const run3 = (last) => groupDays([0, 1, 2].map((back) => day(addDays(last, -back))));
  assert.equal(streaks(run3('2026-03-18'), '2026-03-18').current, 3);
  assert.equal(streaks(run3('2026-03-17'), '2026-03-18').current, 3);
  assert.equal(streaks(run3('2026-03-16'), '2026-03-18').current, 0);
  assert.deepEqual(streaks(run3('2026-03-01'), '2026-03-18').longest, { length: 3, from: '2026-02-27', to: '2026-03-01' });
  assert.equal(streaks(new Map(), '2026-03-18').current, 0);
});

test('moods are split over time and by weekday, and pairs are counted', () => {
  const stats = run([day('2026-03-02', { moods: ['b', 'a'] }), day('2026-03-09', { moods: ['a', 'b'] }), day('2026-03-10', { moods: ['a'] })]);
  assert.deepEqual(stats.overTime.map((part) => part.moods.get('a') ?? 0), [0, 1, 2, 0, 0, 0]);
  assert.deepEqual(stats.byWeekday.map((part) => part.moods.get('a') ?? 0), [2, 1, 0, 0, 0, 0, 0]);
  assert.deepEqual(stats.pairs, [{ ids: ['a', 'b'], count: 2 }]);
});

test('gratitude words skip common ones and count each day once', () => {
  const stats = run([day('2026-03-02', { items: ['Good coffee', 'more coffee', '朋友聊天'] }), day('2026-03-03', { items: ['The coffee’s warm', '朋友'] }), day('2026-03-04', { items: ['warm bed'] })]);
  assert.deepEqual(stats.topics, [{ id: 'coffee', count: 2 }, { id: 'warm', count: 2 }, { id: '朋友', count: 2 }]);
});

test('an empty diary gives zeros, not errors', () => {
  for (const period of ['week', 'month', 'year', 'all']) assert.equal(run([], { period }).written, 0);
});

test('days are counted in each mood colour, and a mixed day counts in both', () => {
  const day = (date, moods) => ({ date, title: 'x', content: 'words', moods, photos: [], firsts: [], starred: false, items: [] });
  const stats = run([day('2026-03-01', ['happy', 'joyful']), day('2026-03-02', ['happy', 'sad']), day('2026-03-03', ['mood_basic_099']), day('2026-02-01', ['angry'])]);
  assert.deepEqual(stats.groups.filter((group) => group.count).map((group) => [group.id, group.count]), [['good', 2], ['low', 1]]);
  assert.equal(stats.hasMixedDays, true);
  assert.equal(run([day('2026-03-01', ['happy', 'joyful'])]).hasMixedDays, false);
});
