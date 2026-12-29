import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGoogle } from './fake-google.mjs';
import { device, photo, write } from './helpers.mjs';

const DAY = '2026-12-13';

test('first run creates one folder and Sheet, and a second device reuses them', async () => {
  const google = createFakeGoogle();
  await device(google);
  await device(google);
  const tags = Object.values(google.state.files).map((file) => file.appProperties.mydiary).sort();
  assert.deepEqual(tags, ['photos', 'root', 'sheet']);
  const [sheet] = Object.values(google.state.sheets);
  assert.deepEqual(sheet.map((tab) => tab.title), ['Entries', 'Gratitude', 'Moods', 'Settings', 'ImportLog']);
  assert.equal(google.tab('Moods').length, 16);
});

test('an earlier diary gets the new moods once, and later changes by hand stay', async () => {
  const google = createFakeGoogle();
  await device(google);
  // Put the Sheet back to how earlier versions made it, with one mood renamed by hand.
  // Looked up each time, because the pretend Google replaces the Sheet when it changes.
  const rows = (title) => Object.values(google.state.sheets)[0].find((tab) => tab.title === title).rows;
  const [header] = rows('Moods');
  rows('Moods').splice(0, Infinity, header, ['calm', '😌', 'Peaceful', '', '2', 'yes'], ['proud', '😎', 'Proud', '', '4', 'yes']);
  rows('Settings').splice(2, 1);

  const phone = await device(google);
  assert.deepEqual(google.tab('Moods').map((row) => [row.mood_id, row.label, row.active]), [
    ['calm', 'Peaceful', 'yes'], ['proud', 'Proud', 'no'], ['happy', 'Happy', 'yes'], ['joyful', 'Joyful', 'yes'], ['neutral', 'Neutral', 'yes'],
    ['angry', 'Angry', 'yes'], ['sad', 'Sad', 'yes'], ['tearful', 'Tearful', 'yes'], ['crying', 'Crying', 'yes'],
  ]);
  assert.equal(phone.journal.moods.length, 9);

  // Proud back on, only Joyful left of the new ones.
  rows('Moods').splice(2, 8, ['proud', '😎', 'Proud', '', '4', 'yes'], ['joyful', '😄', 'Joyful', '', '0.6', 'yes']);
  const before = JSON.stringify(rows('Moods'));
  await device(google);
  assert.equal(JSON.stringify(rows('Moods')), before);

  rows('Settings').splice(2, 1, ['moods_version', '3']); // only the newest change is missing
  await device(google);
  assert.deepEqual(google.tab('Moods').map((row) => [row.mood_id, row.active]), [['calm', 'yes'], ['proud', 'yes'], ['joyful', 'yes'], ['angry', 'yes'], ['sad', 'yes'], ['tearful', 'yes'], ['crying', 'yes']]);
  assert.deepEqual(google.tab('Settings').map((row) => row.value), ['1', '4']);

  const latest = JSON.stringify(rows('Moods'));
  rows('Settings').splice(0, Infinity, ['my notes']); // rearranged by hand: skipped, and the diary still works
  const other = await device(google);
  assert.equal(JSON.stringify(rows('Moods')), latest);
  assert.equal(other.journal.connection.state, 'ok');
});

test('formulas, emoji, Chinese text, line breaks and long text survive', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  const content = `=SUM(A1:A9)\n\n今天很好 🙂👨‍👩‍👧\n${'long text '.repeat(4900)}`;
  await write(journal, DAY, { title: '=1+1', content, items: ['  +good food ', '', '谢谢'], moods: ['tired', 'calm'] });
  const other = (await device(google)).journal.open(DAY);
  assert.equal(other.title, '=1+1');
  assert.equal(other.content, content);
  assert.deepEqual(other.items, ['+good food', '谢谢']);
  assert.deepEqual(other.moods, ['tired', 'calm']);
  assert.equal(google.tab('Entries')[0].mood_id, 'tired,calm');
});

test('text over the cell limit is refused with a warning and never cut', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  const doc = await write(journal, DAY, { content: 'x'.repeat(50_001) });
  assert.equal(journal.statusOf(doc), 'problem');
  assert.match(doc.problem, /50,001/);
  assert.equal(doc.content.length, 50_001);
  assert.equal(google.tab('Entries').length, 0);
});

test('a sign-in that expires while writing loses nothing', async () => {
  const google = createFakeGoogle();
  const phone = await device(google);
  google.hooks.before = (call) => (call.includes('Entries') ? google.failure(401, 'UNAUTHENTICATED') : null);
  await write(phone.journal, DAY, { content: 'typed before expiry' });
  assert.equal(phone.journal.connection.state, 'signed_out');
  google.hooks.before = null;

  // Even after the app is closed and opened again while still signed out.
  const reopened = await device(google, { db: phone.db, signedIn: false });
  const doc = reopened.journal.open(DAY);
  assert.equal(doc.content, 'typed before expiry');
  assert.equal(reopened.journal.statusOf(doc), 'not_synced');
  reopened.session.signedIn = true;
  await reopened.journal.sync();
  assert.equal(reopened.journal.statusOf(doc), 'saved');
  assert.equal(google.tab('Entries')[0].content, 'typed before expiry');
});

test('writing offline with a photo syncs later', async () => {
  const google = createFakeGoogle();
  const { journal, vault } = await device(google);
  google.hooks.before = () => { throw new TypeError('no network'); };
  const doc = journal.open(DAY);
  await journal.addPhoto(doc, photo());
  await journal.save(doc);
  assert.equal(journal.connection.state, 'offline');
  assert.equal(journal.statusOf(doc), 'not_synced');
  google.hooks.before = null;
  await journal.sync();
  const [saved] = JSON.parse(google.tab('Entries')[0].photo_ids);
  assert.equal(await google.blobs.get(saved.id).text(), 'photo');
  assert.equal(await google.blobs.get(saved.thumb).text(), 'small photo');
  assert.deepEqual([saved.w, saved.h], [4, 3]);
  assert.equal(await (await vault.loadPhoto(saved.id)).text(), 'photo');
  assert.equal(await (await journal.photoBlob(saved, 'thumb')).text(), 'small photo');
});

test('a lost reply from Google does not create a duplicate row or photo', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  let lost = 0;
  google.hooks.after = (call) => {
    if (lost < 3 && (call.includes(':append') || call.startsWith('POST /upload'))) {
      lost++;
      throw new TypeError('connection dropped after saving');
    }
  };
  const doc = journal.open(DAY);
  await journal.addPhoto(doc, photo());
  journal.edit(doc, { content: 'first' });
  await journal.save(doc);
  for (let i = 0; i < 4; i++) await journal.sync();
  assert.equal(lost, 3);
  assert.equal(google.tab('Entries').length, 1);
  assert.equal([...google.blobs].length, 2);
  assert.equal(journal.statusOf(doc), 'saved');
});

test('a lost reply followed by more writing is not mistaken for another device', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  google.hooks.after = (call) => { if (call.includes(':append')) throw new TypeError('dropped'); };
  const doc = await write(journal, DAY, { content: 'first' });
  google.hooks.after = null;
  await new Promise((resolve) => setTimeout(resolve, 5));
  journal.edit(doc, { content: 'first and second' });
  await journal.save(doc);
  assert.equal(journal.statusOf(doc), 'saved');
  assert.deepEqual(google.tab('Entries').map((row) => row.content), ['first and second']);
});

test('typing during a save is kept as a draft', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  const doc = journal.open(DAY);
  google.hooks.before = (call) => {
    if (call.includes(':append')) {
      google.hooks.before = null;
      journal.edit(doc, { content: 'one two' });
    }
  };
  journal.edit(doc, { content: 'one' });
  await journal.save(doc);
  assert.equal(google.tab('Entries')[0].content, 'one');
  assert.equal(doc.content, 'one two');
  assert.equal(journal.statusOf(doc), 'draft');
  await journal.save(doc);
  assert.deepEqual(google.tab('Entries').map((row) => row.content), ['one two']);
});

for (const [keep, expected] of [['mine', 'from phone'], ['theirs', 'from PC']]) {
  test(`changes on two devices ask first, then keep ${keep}`, async () => {
    const google = createFakeGoogle();
    const first = await device(google);
    await write(first.journal, DAY, { content: 'original' });
    const phone = await device(google);
    const pc = await device(google);
    const doc = phone.journal.open(DAY);
    phone.journal.edit(doc, { content: 'from phone' });
    await write(pc.journal, DAY, { content: 'from PC' });
    await phone.journal.save(doc);
    assert.equal(phone.journal.statusOf(doc), 'conflict');
    assert.equal(doc.conflict.entry.remote.content, 'from PC');
    assert.equal(google.tab('Entries')[0].content, 'from PC', 'nothing overwritten before the choice');
    await phone.journal.resolve(doc, 'entry', keep);
    assert.equal(phone.journal.statusOf(doc), 'saved');
    assert.deepEqual(google.tab('Entries').map((row) => row.content), [expected]);
  });
}

test('the same new day written on two devices becomes a choice, not two rows', async () => {
  const google = createFakeGoogle();
  const phone = await device(google);
  const pc = await device(google);
  await write(pc.journal, DAY, { items: ['from PC'] });
  const doc = await write(phone.journal, DAY, { items: ['from phone'] });
  assert.equal(phone.journal.statusOf(doc), 'conflict');
  await phone.journal.resolve(doc, 'gratitude', 'mine');
  assert.deepEqual(google.tab('Gratitude').map((row) => row.items), ['["from phone"]']);
});

test('editing a day deleted elsewhere asks before bringing it back', async () => {
  const google = createFakeGoogle();
  const phone = await device(google);
  await write(phone.journal, DAY, { content: 'original' });
  const pc = await device(google);
  await pc.journal.remove(pc.journal.open(DAY));
  assert.equal(google.tab('Entries').length, 0);
  const doc = await write(phone.journal, DAY, { content: 'edited' });
  assert.equal(phone.journal.statusOf(doc), 'conflict');
  assert.equal(doc.conflict.entry.remote, null);
  await phone.journal.resolve(doc, 'entry', 'mine');
  assert.deepEqual(google.tab('Entries').map((row) => row.content), ['edited']);
});

test('deleting removes the right rows and puts photos in the trash', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  await write(journal, '2026-12-12', { content: 'before', items: ['a'] });
  const doc = journal.open(DAY);
  await journal.addPhoto(doc, photo());
  journal.edit(doc, { items: ['b'] });
  await journal.save(doc);
  await write(journal, '2026-12-14', { content: 'after' });
  await journal.remove(journal.open(DAY));
  assert.deepEqual(google.tab('Entries').map((row) => row.content), ['before', 'after']);
  assert.deepEqual(google.tab('Gratitude').map((row) => row.items), ['["a"]']);
  for (const id of google.blobs.keys()) assert.equal(google.state.files[id].trashed, true);
  assert.deepEqual(journal.listDays().map((day) => day.date), ['2026-12-14', '2026-12-12']);
});

test('a removed photo is trashed only after the entry is saved', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  const doc = journal.open(DAY);
  await journal.addPhoto(doc, photo('one'));
  await journal.addPhoto(doc, photo('two'));
  await journal.save(doc);
  const [first, second] = doc.photos;
  journal.removePhoto(doc, first);
  assert.equal(google.state.files[first.id].trashed, false);
  await journal.save(doc);
  assert.equal(google.state.files[first.id].trashed, true);
  assert.equal(google.state.files[second.id].trashed, false);
});

test('dates: moving keeps one row, and an occupied date is refused', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  await write(journal, '2026-12-12', { content: 'taken' });
  const doc = await write(journal, DAY, { content: 'mover', items: ['x'] });
  assert.equal(journal.moveTo(doc, '2026-12-12'), false);
  assert.equal(journal.moveTo(doc, '2026-12-11'), true);
  await journal.save(doc);
  assert.deepEqual(google.tab('Entries').map((row) => [row.date, row.content]), [['2026-12-12', 'taken'], ['2026-12-11', 'mover']]);
  assert.equal(google.tab('Gratitude')[0].date, '2026-12-11');
});

test('columns and rows added by hand in the Sheet are left alone', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  const doc = await write(journal, DAY, { content: 'one' });
  const [sheet] = Object.values(google.state.sheets);
  const entries = sheet.find((tab) => tab.title === 'Entries');
  entries.rows[0].push('my_note');
  entries.rows[1].push('keep me');
  entries.rows.splice(1, 0, ['someone-elses-row', '2020-01-01', 'old']);
  await journal.sync();
  journal.edit(doc, { content: 'two' });
  await journal.save(doc);
  const rows = google.tab('Entries');
  assert.deepEqual(rows.map((row) => row.title), ['old', '']);
  assert.equal(rows[1].content, 'two');
  assert.equal(rows[1].my_note, 'keep me');
});

test('a Sheet in the trash stops syncing instead of starting an empty diary', async () => {
  const google = createFakeGoogle();
  const phone = await device(google);
  await write(phone.journal, DAY, { content: 'one' });
  Object.values(google.state.files).find((file) => file.appProperties.mydiary === 'sheet').trashed = true;
  const reopened = await device(google, { db: phone.db });
  assert.equal(reopened.journal.connection.state, 'error');
  assert.match(reopened.journal.connection.message, /trash/);
  assert.equal(Object.keys(google.state.sheets).length, 1);
});

test('Google rate limits are retried', async () => {
  const google = createFakeGoogle();
  const { journal } = await device(google);
  let refusals = 2;
  google.hooks.before = (call) => (call.includes(':append') && refusals-- > 0 ? google.failure(429, 'RATE_LIMIT_EXCEEDED') : null);
  const doc = await write(journal, DAY, { content: 'one' });
  assert.equal(journal.statusOf(doc), 'saved');
  assert.equal(google.tab('Entries').length, 1);
});

test('saving leaves the open page alone, but another device\'s change updates it', async () => {
  const google = createFakeGoogle();
  const phone = await device(google);
  const pc = await device(google);
  const doc = await write(phone.journal, DAY, { content: 'one', items: ['a'] });
  await phone.journal.sync();
  assert.equal(doc.refreshed, undefined);
  await pc.journal.sync();
  await write(pc.journal, DAY, { content: 'two' });
  await phone.journal.sync();
  assert.equal(doc.refreshed, 1);
  assert.equal(doc.content, 'two');
});

test('entries and drafts made when a day had one mood still work', async () => {
  const google = createFakeGoogle();
  const phone = await device(google);
  await write(phone.journal, DAY, { moods: ['calm'] });
  assert.equal(google.tab('Entries')[0].mood_id, 'calm');
  const { moods, ...old } = phone.journal.open('2026-12-14');
  await phone.vault.saveDoc({ ...old, status: 'draft', content: 'older draft', mood_id: 'proud' });
  const reopened = await device(google, { db: phone.db });
  const doc = reopened.journal.open('2026-12-14');
  assert.deepEqual([doc.content, doc.moods], ['older draft', ['proud']]);
  const saved = reopened.journal.open(DAY);
  reopened.journal.edit(saved, { moods: [...saved.moods, 'loved'] });
  await reopened.journal.save(saved);
  assert.equal(google.tab('Entries')[0].mood_id, 'calm,loved');
});
