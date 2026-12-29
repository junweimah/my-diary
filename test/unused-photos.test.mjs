import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGoogle } from './fake-google.mjs';
import { device, photo, write } from './helpers.mjs';
import { createUnusedPhotos } from '../docs/js/unused-photos.js';

const file = (text) => new Blob([text], { type: 'image/webp' });
const put = (base, name, date = '2026-11-01', text = name) => base.cloud.savePhoto({ id: name, thumbId: `${name}-t`, date, blob: file(text), thumb: file(`small ${text}`) });
const trashed = (google) => Object.values(google.state.files).filter((item) => item.trashed).map((item) => item.id).sort();

async function pc(google, options) {
  const base = await device(google, options);
  return { ...base, unused: createUnusedPhotos(base) };
}
async function writeWithPhoto(journal, date, text) {
  const doc = journal.open(date);
  await journal.addPhoto(doc, photo(text));
  await journal.save(doc);
  journal.close(doc);
  return doc.photos[0];
}

test('unused photos are listed once each, and copies of a photo in the diary are recognised', async () => {
  const google = createFakeGoogle();
  const base = await pc(google);
  await writeWithPhoto(base.journal, '2026-11-01', 'sea');
  assert.deepEqual(await base.unused.find(), { photos: [], waiting: 0 });

  await put(base, 'left-1111aa', '2026-11-03', 'sea');
  await put(base, 'left-2222bb', '2026-11-05', 'hill');
  google.hooks.pageSize = 2; // a long list of files comes in several parts
  const { photos, waiting } = await base.unused.find();
  assert.equal(waiting, 0);
  assert.deepEqual(photos.map(({ date, id, thumb, files, copyOn }) => [date, id, thumb, files.length, copyOn]), [
    ['2026-11-05', 'left-2222bb', 'left-2222bb-t', 2, ''],
    ['2026-11-03', 'left-1111aa', 'left-1111aa-t', 2, '2026-11-01'],
  ]);
});

test('only the chosen photos go to the trash, and the diary keeps its own', async () => {
  const google = createFakeGoogle();
  const base = await pc(google);
  await writeWithPhoto(base.journal, '2026-11-01', 'sea');
  await put(base, 'left-1111aa');
  await put(base, 'left-2222bb');
  const { photos } = await base.unused.find();
  assert.equal(await base.unused.trash(photos.filter((item) => item.id === 'left-1111aa')), 1);
  assert.deepEqual(trashed(google), ['left-1111aa', 'left-1111aa-t']);
  assert.deepEqual((await base.unused.find()).photos.map((item) => item.id), ['left-2222bb']);
});

test('a photo that another device starts using after the list was made is kept', async () => {
  const google = createFakeGoogle();
  const base = await pc(google);
  const phone = await device(google);
  await put(base, 'left-1111aa');
  const { photos } = await base.unused.find();
  assert.equal(photos.length, 1);
  const doc = await write(phone.journal, '2026-11-01', { content: 'made up' });
  const [sheet] = Object.values(google.state.sheets);
  const { rows } = sheet.find((tab) => tab.title === 'Entries');
  rows.find((row) => row[0] === doc.entryId)[rows[0].indexOf('photo_ids')] = JSON.stringify([{ id: 'left-1111aa', thumb: 'left-1111aa-t', w: 4, h: 3 }]);
  assert.equal(await base.unused.trash(photos), 0);
  assert.deepEqual(trashed(google), []);
});

test('fresh uploads, drafts and unfinished imports are left alone', async () => {
  const google = createFakeGoogle();
  const base = await pc(google);
  await put(base, 'fresh-1111aa');
  google.state.files['fresh-1111aa'].createdTime = new Date().toISOString();
  await put(base, 'import-2222bb');
  await base.vault.saveImport({ 'some-entry': ['import-2222bb', 'import-2222bb-t'] });
  assert.deepEqual(await base.unused.find(), { photos: [], waiting: 2 });

  // The photo went up, but saving the entry failed, so only this device knows it is needed.
  google.hooks.before = (call) => { if (call.includes('/values/Entries')) return google.failure(400, 'INVALID_ARGUMENT'); };
  const doc = base.journal.open('2026-11-09');
  await base.journal.addPhoto(doc, photo('draft'));
  await base.journal.save(doc);
  assert.equal(base.journal.statusOf(doc), 'problem');
  assert.ok(google.state.files[doc.photos[0].id]);
  assert.deepEqual(await base.unused.find(), { photos: [], waiting: 3 });
});

test('nothing is listed when the diary can\'t be read in full', async () => {
  const google = createFakeGoogle();
  const base = await pc(google);
  await writeWithPhoto(base.journal, '2026-11-01', 'sea');
  const [sheet] = Object.values(google.state.sheets);
  sheet.find((tab) => tab.title === 'Entries').rows[1][1] = 'not a date';
  await assert.rejects(base.unused.find(), /can't be read/);
  base.session.signedIn = false;
  await assert.rejects(base.unused.find());
});
