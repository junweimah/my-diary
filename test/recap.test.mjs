import test from 'node:test';
import assert from 'node:assert/strict';
import { headline, monthToAnnounce, recapMonths, recapOf } from '../docs/js/recap.js';
import { groupLines, moodRows, monthSentence, peakSentence, ticksFor, weekSentence } from '../docs/js/mood-line.js';
import { pickRandomDay } from '../docs/js/random-day.js';
import { partsOf, rangeOf } from '../docs/js/stats.js';

const day = (date, more = {}) => ({ date, entryId: `e-${date}`, status: 'saved', title: `Title ${date}`, content: 'some words here', moods: [], photos: [], firsts: [], starred: false, items: [], ...more });
const nameOf = (id) => id[0].toUpperCase() + id.slice(1);
const newestFirst = (days) => days.toSorted((a, b) => (a.date < b.date ? 1 : -1));
const recap = (days, month = '2026-03', today = '2026-05-10') => recapOf(newestFirst(days), month, { today, nameOf });

test('a recap says how often you wrote, the top mood and the best and hardest stretch', () => {
  const moods = { 2: 'stressed', 3: 'tired', 4: 'anxious', 5: 'happy', 7: 'joyful', 8: 'joyful', 9: 'happy', 14: 'joyful' };
  const { lead } = recap(Object.entries(moods).map(([d, mood]) => day(`2026-03-${d.padStart(2, '0')}`, { moods: [mood] })));
  assert.equal(lead, 'You wrote on 8 of 30 days. Joyful came up most, on 3 days, all at weekends. The hardest stretch was 2 to 4 March. The best was 7 to 9 March.');
});

test('a recap leaves out what it can\'t say', () => {
  assert.equal(recap([day('2026-03-31')]).lead, 'You wrote every day, 1 day in all.');
  const gratitude = recap([day('2026-03-01', { title: '', content: '', items: ['tea'] }), day('2026-03-02', { title: '', content: '', items: ['sun'] })]);
  assert.equal(gratitude.lead, 'You wrote down what you were grateful for on 2 days.');
  assert.deepEqual([gratitude.hasEntries, gratitude.standOuts, gratitude.compared], [false, [], null]);
  assert.deepEqual(recap([], '2026-03').weeks, []);
});

test('days that stand out are different days', () => {
  const { standOuts } = recap([
    day('2026-03-01', { content: 'one '.repeat(90), photos: [{}, {}, {}] }), day('2026-03-02', { photos: [{}, {}] }),
    day('2026-03-03', { moods: ['sad'] }), day('2026-03-04', { moods: ['angry'] }), day('2026-03-05', { moods: ['tired'] }), day('2026-03-06', { moods: ['happy'] }), day('2026-03-07'),
  ]);
  assert.deepEqual(standOuts.map(({ why, day: { date } }) => [why, date]), [['Longest entry', '2026-03-01'], ['Most photos', '2026-03-02'], ['After 3 hard days', '2026-03-06']]);
});

test('a finished month is compared with the one before, an open one is not', () => {
  const days = [day('2026-02-10'), day('2026-02-11'), day('2026-03-01')];
  assert.deepEqual(recap(days).compared.rows[0], ['Days written', 1, 2]);
  assert.equal(recap(days, '2026-03', '2026-03-20').compared, null);
  assert.equal(recap(days, '2026-02').compared, null);
});

test('photos come from up to six different days across the month', () => {
  const days = Array.from({ length: 20 }, (_, i) => day(`2026-03-${String(i + 1).padStart(2, '0')}`, { photos: [{ id: i }] }));
  const dates = recap(days).photos.map((item) => item.day.date);
  assert.equal(new Set(dates).size, 6);
  assert.deepEqual([dates[0], dates.at(-1)], ['2026-03-01', '2026-03-20']);
});

test('days without a title use their first words', () => {
  assert.equal(headline(day('2026-03-01', { title: ' ', content: 'First line\nSecond' })), 'First line');
  assert.equal(headline(day('2026-03-01', { title: '', content: '', items: ['tea', 'sun'] })), 'tea · sun');
  assert.ok(headline(day('2026-03-01', { title: '', content: 'word '.repeat(60) })).length < 95);
});

test('every month with something in it is listed, newest first', () => {
  const months = recapMonths(newestFirst([day('2025-12-31', { moods: ['calm'] }), day('2026-02-01', { moods: ['happy'] }), day('2026-02-02', { moods: ['happy', 'stressed'] }), day('2020-07-06', { title: '', content: '', items: ['tea'] })]));
  assert.deepEqual(months.map((item) => item.month), ['2026-02', '2025-12', '2020-07']);
  assert.deepEqual([months[0].written, months[0].mood, months[0].groups.map((group) => group.count)], [2, 'happy', [2, 1]]);
  assert.deepEqual([months[2].written, months[2].gratitudes, months[2].mood], [0, 1, '']);
});

test('a new recap is announced for the first week of the next month', () => {
  assert.equal(monthToAnnounce('2027-01-01', null), '2026-12');
  assert.equal(monthToAnnounce('2027-01-07', '2026-11'), '2026-12');
  assert.equal(monthToAnnounce('2027-01-08', null), '');
  assert.equal(monthToAnnounce('2027-01-02', '2026-12'), '');
});

test('the mood line runs from the best mood to the hardest', () => {
  assert.deepEqual(moodRows([['stressed', 'calm'], ['joyful'], ['mood_cute_010'], ['calm']]), ['joyful', 'calm', 'stressed', 'mood_cute_010']);
  assert.equal(weekSentence([{ date: '2026-03-02', moods: ['stressed'] }, { date: '2026-03-07', moods: ['joyful'] }, { date: '2026-03-08', moods: ['happy', 'tired'] }]), 'Good on Saturday and Sunday. Hard on Monday.');
  assert.equal(monthSentence([{ date: '2026-03-07', moods: ['joyful'] }, { date: '2026-03-08', moods: ['joyful'] }, { date: '2026-03-09', moods: ['calm'] }], nameOf), 'Weekends were mostly Joyful.');
});

test('the lines of a year stop at the current month and start at the first mood', () => {
  const days = [{ date: '2026-02-01', moods: ['happy'] }, { date: '2026-02-02', moods: ['happy', 'sad'] }, { date: '2026-03-01', moods: ['angry'] }];
  const lines = groupLines(days, partsOf('year', rangeOf('year', '2026-03-10')), '2026-03-10');
  assert.deepEqual(lines.map((line) => [line.label, line.counts.good, line.counts.low, line.counts.hard]), [['Feb', 2, 1, 0], ['Mar', 0, 0, 1]]);
  assert.equal(peakSentence(lines), 'Good days were most in February.');
  assert.deepEqual([ticksFor(17), ticksFor(3), ticksFor(365)], [[0, 5, 10, 15, 20], [0, 1, 2, 3], [0, 100, 200, 300, 400]]);
});

test('random days all come up once before any repeats', () => {
  const days = [day('2026-03-01'), day('2026-03-02'), day('2026-03-03'), day('2026-03-04', { status: 'draft' })];
  const shown = new Set();
  let current = null;
  const picks = Array.from({ length: 6 }, () => { current = pickRandomDay(days, { current, shown }); return current.date; });
  assert.equal(new Set(picks.slice(0, 3)).size, 3);
  assert.ok(picks.every((date, i) => date !== picks[i - 1] && date !== '2026-03-04'));
  assert.equal(pickRandomDay([days[0]], { current: days[0], shown }), null);
  assert.equal(pickRandomDay([], { shown }), null);
});
