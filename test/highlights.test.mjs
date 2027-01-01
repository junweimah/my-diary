import test from 'node:test';
import assert from 'node:assert/strict';
import { FINDER_WORDS, findFirstTimes, highlightsOf, highlightYears } from '../docs/js/highlights.js';
import { createFakeGoogle } from './fake-google.mjs';
import { device, write } from './helpers.mjs';

const DAY = '2026-12-13';
const day = (date, more = {}) => ({ date, entryId: `e-${date}`, title: '', content: '', moods: [], photos: [], items: [], firsts: [], starred: false, ...more });
const dayOn = (journal, date) => journal.listDays().find((item) => item.date === date);

test('a star and first times reach other devices', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  await write(journal, DAY, { title: 'Market', starred: true, firsts: [' Sold a bowl ', '', '=1+1'] });
  assert.deepEqual([google.tab('Entries')[0].starred, google.tab('Entries')[0].first_times], ['yes', '["Sold a bowl","=1+1"]']);
  const other = dayOn((await device(google)).journal, DAY);
  assert.deepEqual([other.starred, other.firsts], [true, ['Sold a bowl', '=1+1']]);
});

test('an earlier Sheet gets the two columns once, and nothing in it changes', async () => {
  const google = createFakeGoogle();
  const first = await device(google);
  await write(first.journal, DAY, { title: 'Old entry', content: 'Words', moods: ['calm'] });
  const rows = () => Object.values(google.state.sheets)[0].find((tab) => tab.title === 'Entries').rows;
  // Back to how it was before, with a note of the user's own beside the entry and no heading above it.
  for (const row of rows()) row.length = 12;
  rows()[1].push('my note');
  const before = rows()[1].slice();

  // This device opened the diary before, so it starts from its saved copy.
  const again = await device(google, { db: first.db });
  assert.deepEqual(rows()[0].slice(12), ['', 'starred', 'first_times']);
  assert.deepEqual(rows()[1], before);
  await again.journal.mark(dayOn(again.journal, DAY), { starred: true });
  assert.deepEqual(rows()[1].slice(12), ['my note', 'yes', '[]']);
  assert.equal(rows()[1][3], 'Words');

  const header = JSON.stringify(rows()[0]);
  await device(google);
  assert.equal(JSON.stringify(rows()[0]), header);
});

test('a star waiting on a device reaches an earlier Sheet too', async () => {
  const google = createFakeGoogle();
  const phone = await device(google);
  await write(phone.journal, DAY, { title: 'Old entry' });
  phone.journal.close(phone.journal.open(DAY));
  for (const row of Object.values(google.state.sheets)[0].find((tab) => tab.title === 'Entries').rows) row.length = 12;
  phone.session.signedIn = false;
  await phone.journal.mark({ date: DAY }, { starred: true });
  await phone.journal.flush();
  await device(google, { db: phone.db });
  assert.equal(google.tab('Entries')[0].starred, 'yes');
});

test('starring while reading saves at once, and a second tap takes it back', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  journal.close(await write(journal, DAY, { title: 'Title', content: 'Words', items: ['tea'] }));
  const reading = dayOn(journal, DAY);
  await journal.mark(reading, { starred: true });
  assert.deepEqual([dayOn(journal, DAY).starred, dayOn(journal, DAY).status, google.tab('Entries')[0].starred], [true, 'saved', 'yes']);
  assert.equal(google.tab('Entries')[0].content, 'Words');
  await Promise.all([journal.mark(reading, { starred: false }), journal.mark(reading, { starred: true }), journal.mark(reading, { starred: false })]);
  assert.deepEqual([dayOn(journal, DAY).starred, dayOn(journal, DAY).status, google.tab('Entries')[0].starred], [false, 'saved', '']);
});

test('starring a day with unsaved writing does not send the writing', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  await write(journal, DAY, { title: 'Saved title' });
  const doc = journal.open(DAY);
  journal.edit(doc, { content: 'Half a sent' });
  journal.close(doc);
  await journal.mark(dayOn(journal, DAY), { starred: true });
  assert.deepEqual([google.tab('Entries')[0].content, google.tab('Entries')[0].starred], ['', '']);
  const draft = dayOn(journal, DAY);
  assert.deepEqual([draft.status, draft.starred, draft.content], ['draft', true, 'Half a sent']);
});

test('a day with only gratitudes can be starred and stays a day without a diary entry', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  journal.close(await write(journal, DAY, { items: ['tea'] }));
  await journal.mark({ date: DAY }, { starred: true });
  const { journal: other } = await device(google);
  assert.equal(other.listDays().length, 1);
  assert.deepEqual([dayOn(other, DAY).starred, dayOn(other, DAY).items, other.hasDiaryOn(DAY)], [true, ['tea'], false]);
});

test('a day with only a first time is kept', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  await write(journal, DAY, { firsts: ['Rode a horse'] });
  assert.deepEqual(dayOn((await device(google)).journal, DAY).firsts, ['Rode a horse']);
});

test('a star set on two devices is asked about like any other change', async () => {
  const google = createFakeGoogle();
  const one = await device(google);
  one.journal.close(await write(one.journal, DAY, { title: 'Title' }));
  const two = await device(google);
  await one.journal.mark({ date: DAY }, { firsts: ['Rode a horse'] });
  const doc = await write(two.journal, DAY, { content: 'Written elsewhere' });
  assert.equal(two.journal.statusOf(doc), 'conflict');
  await two.journal.resolve(doc, 'entry', 'theirs');
  assert.deepEqual(dayOn(two.journal, DAY).firsts, ['Rode a horse']);
});

test('highlights can be all, first times or favourites, by year', () => {
  const days = [day('2027-01-01', { firsts: ['a', 'b'] }), day('2026-05-05', { starred: true }), day('2026-04-04'), day('2026-03-03', { starred: true, firsts: ['c'] })];
  assert.deepEqual(['all', 'first', 'star'].map((kind) => highlightsOf(days, kind).length), [3, 2, 2]);
  assert.deepEqual(highlightYears(highlightsOf(days)).map(({ year, firsts, favourites }) => [year, firsts, favourites]), [['2027', 2, 0], ['2026', 1, 2]]);
});

test('first times are found in old entries, with a note to start from', () => {
  const find = (more, words = FINDER_WORDS, skipped = []) => findFirstTimes([day(DAY, more)], words, skipped)[0];
  assert.deepEqual([find({ title: 'Trip', content: 'Long day. Tried durian for the First  time! It was fine.' }).found, find({ content: 'Long day. Tried durian for the first time! It was fine.' }).note], ['First  time', 'Tried durian for the first time']);
  assert.equal(find({ title: 'My first bowl', content: 'x' }).note, 'My first bowl');
  assert.equal(find({ content: 'I have never been on a horse before.' }).note, 'I have never been on a horse before');
  assert.equal(find({ title: 'Horse', content: `${'very '.repeat(30)}first time` }).note, 'Horse');
  assert.equal(find({ content: '今天第一次骑马。很好' }, ['第一次']).note, '今天第一次骑马');
  for (const text of ['Tommy first said no', 'Never again. I left before noon', 'first thing in the morning', '']) assert.equal(find({ content: text }), undefined, text);
  assert.equal(find({ content: 'first time' }, ['(', ' ', '…']), undefined);
  assert.equal(find({ content: 'first time' }, FINDER_WORDS, [`e-${DAY}`]), undefined);
  assert.equal(find({ content: 'first time', firsts: ['x'] }), undefined);
});
