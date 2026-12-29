import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGoogle } from './fake-google.mjs';
import { device, write } from './helpers.mjs';
import { asFile, diaryJson, diaryTxt, diaryZip, gratitudeCsv, makeZip, malaysia } from './made-up-backup.mjs';
import { compareBackup, readBackup } from '../docs/js/import-check.js';
import { createImporter, pickTrial } from '../docs/js/import-run.js';
import { createReview } from '../docs/js/import-review.js';
import { verifyBackup } from '../docs/js/import-verify.js';
import { parseNote } from '../docs/js/import-rows.js';

const TODAY = '2026-12-28';
const photoTools = { measure: async () => ({ w: 40, h: 30 }), shrink: async () => ({ size: 10, thumbSize: 1 }) };
const preparePhoto = async (blob) => {
  const text = await blob.text();
  if (text === 'broken') throw new Error('broken');
  return { blob: new Blob([`small ${text}`], { type: 'image/webp' }), thumb: new Blob([`thumb ${text}`], { type: 'image/webp' }), w: 40, h: 30 };
};
const file = (name, content) => asFile({ name, blob: new Blob([content]) });
const readFiles = async (entries, extra = []) => readBackup({
  files: [...await Promise.all(entries.map(async ([entry, pictures]) => asFile(await diaryZip({ folder: `f-${entry.date}-${entry.time ?? ''}`, ...entry }, pictures)))), ...extra], photoTools,
});

async function pc(google, options) {
  const base = await device(google, options);
  const waits = [];
  const importer = createImporter({ ...base, preparePhoto, sleep: async (ms) => { waits.push(ms); } });
  const compare = (found) => compareBackup(found, { today: TODAY, rows: base.journal.rows });
  const importAll = async (found, step = 'full') => {
    const report = compare(found);
    await importer.start(step, report);
    return report;
  };
  const verify = async (found) => {
    await base.journal.sync();
    return verifyBackup(compare(found), base.journal.rows, await base.cloud.listPhotoIds());
  };
  return { ...base, importer, waits, compare, importAll, verify, review: createReview(base) };
}
const rows = (google) => google.tab('Entries').sort((a, b) => (a.date + a.title < b.date + b.title ? -1 : 1));
const photoFiles = (google) => Object.values(google.state.files).filter((item) => ['photo', 'thumb'].includes(item.appProperties.mydiary) && !item.trashed);

const SMALL = [
  [{ date: '2026-12-01', title: '=1+1', content: '谢谢 🙏\n\nsecond', created: malaysia('2026-12-02') }, { 'same.webp': 'one', 'b.webp': 'two' }],
  [{ date: '2026-12-02', title: 'plain' }, { 'same.webp': 'three' }],
  [{ date: '2026-12-03', title: 'none', mood: '' }],
];
const CSV = file('g.csv', gratitudeCsv([['2026-12-01', 'sun\n\nsoup'], ['2026-12-05', '1. rain']]));

test('a full import saves every entry, photo and gratitude, and the final check agrees', async () => {
  const google = createFakeGoogle();
  const { importer, importAll, verify, journal, compare } = await pc(google);
  const found = await readFiles(SMALL, [CSV]);
  await importAll(found);
  assert.deepEqual([importer.state.status, importer.state.done, importer.state.total, importer.state.photos], ['done', 5, 5, 3]);
  const [first, second] = rows(google);
  assert.deepEqual([first.date, first.title, first.content, first.mood_id, first.source], ['2026-12-01', '=1+1', '谢谢 🙏\n\nsecond', 'happy', 'import']);
  assert.equal(first.created_at, new Date(malaysia('2026-12-02')).toISOString());
  assert.equal(parseNote(first).written, '2026-12-01 12:00');
  const stored = await Promise.all([first, second].flatMap((row) => JSON.parse(row.photo_ids)).map(({ id, thumb }) => Promise.all([id, thumb].map((key) => google.blobs.get(key).text()))));
  assert.deepEqual(stored, [['small one', 'thumb one'], ['small two', 'thumb two'], ['small three', 'thumb three']]);
  assert.deepEqual(google.tab('Gratitude').map((row) => [row.date, row.items, row.original_text]), [['2026-12-01', '["sun","soup"]', 'sun\n\nsoup'], ['2026-12-05', '["rain"]', '1. rain']]);
  assert.equal(journal.listDays().find((day) => day.date === '2026-12-01').items.length, 2);
  // Photos uploading together must not each make their own month folder.
  assert.equal(Object.values(google.state.files).filter((item) => item.appProperties.mydiary === 'photos-2026-12').length, 1);
  const result = await verify(found);
  assert.ok(result.isGood);
  assert.deepEqual(result.years, [{ year: '2026', entries: [3, 3], photos: [3, 3], gratitudes: [2, 2] }]);
  assert.deepEqual([result.changed, result.removed, result.unusedFiles], [0, 0, 0]);
  assert.equal(compare(found).counts.imported, 3);
});

test('importing again adds nothing, keeps edits, and leaves deleted entries out', async () => {
  const google = createFakeGoogle();
  const { importAll, importer, journal, verify, compare } = await pc(google);
  const found = await readFiles(SMALL, [CSV]);
  await importAll(found);
  await write(journal, '2026-12-02', { content: 'my own words' });
  await journal.remove(journal.open('2026-12-03'));
  const before = JSON.stringify([google.tab('Entries'), google.tab('Gratitude'), google.tab('ImportLog')]);
  const newer = await readFiles([...SMALL, [{ date: '2026-12-04', title: 'new' }]], [CSV]);
  newer.entries.find((entry) => entry.date === '2026-12-02').updated += 1000;
  const report = compare(newer);
  assert.deepEqual(report.flags.map(({ kind, date }) => [kind, date]), [['changed', '2026-12-02']]);
  await importer.start('full', report);
  assert.equal(importer.state.total, 1);
  assert.deepEqual(rows(google).map((row) => [row.title, row.content]), [['=1+1', '谢谢 🙏\n\nsecond'], ['plain', 'my own words'], ['new', '']]);
  await importAll(found);
  assert.equal(importer.state.total, 0);
  assert.equal(JSON.stringify([google.tab('Entries').slice(0, 2), google.tab('Gratitude'), google.tab('ImportLog').slice(0, 5)]), before);
  const result = await verify(found);
  assert.deepEqual([result.isGood, result.changed, result.removed], [true, 1, 1]);
});

test('lost replies, slow-downs and dropped connections never make duplicates', async () => {
  const google = createFakeGoogle();
  const { importAll, importer, waits, verify } = await pc(google);
  const found = await readFiles(SMALL, [CSV]);
  const failed = new Set();
  // Every kind of request is carried out once with its reply lost.
  google.hooks.after = async (call, response) => {
    const kind = call.replace(/fake-\d+/g, '*');
    if (failed.has(kind) || !call.startsWith('POST')) return response;
    failed.add(kind);
    if (call.includes('upload')) return google.failure(429, 'rateLimitExceeded');
    throw new TypeError('offline');
  };
  await importAll(found);
  assert.equal(importer.state.status, 'done');
  assert.ok(waits.length >= 1);
  assert.equal(google.tab('Entries').length, 3);
  assert.equal(google.tab('ImportLog').length, 5);
  assert.equal(photoFiles(google).length, 6);
  assert.ok((await verify(found)).isGood);
});

test('an expired sign-in pauses, and continuing or starting afresh finishes without copies', async () => {
  const google = createFakeGoogle();
  const { importAll, importer, session, vault } = await pc(google);
  const found = await readFiles(SMALL, [CSV]);
  let uploads = 0;
  google.hooks.before = (call) => { if (call.includes('/upload/') && ++uploads === 4) return google.failure(401, 'UNAUTHENTICATED'); };
  await importAll(found);
  assert.deepEqual([importer.state.status, importer.state.reason], ['paused', 'signed_out']);
  await importer.resume();
  assert.equal(importer.state.reason, 'signed_out');
  session.signedIn = true;
  await importer.resume();
  assert.equal(importer.state.status, 'done');
  assert.equal(photoFiles(google).length, 6);
  assert.deepEqual(await vault.loadImport(), {});

  // The page is closed half way: a new session on the same PC picks up where it stopped.
  const other = createFakeGoogle();
  const one = await pc(other);
  uploads = 0;
  other.hooks.before = (call) => { if (call.includes('/upload/') && ++uploads === 4) return other.failure(401, 'UNAUTHENTICATED'); };
  await one.importAll(await readFiles(SMALL, [CSV]));
  const two = await pc(other, { db: one.db });
  const again = await readFiles(SMALL, [CSV]);
  await two.importAll(again);
  assert.equal(two.importer.state.status, 'done');
  assert.equal(photoFiles(other).length, 6);
  const result = await two.verify(again);
  assert.deepEqual([result.isGood, result.unusedFiles], [true, 0]);
});

test('pausing saves what is finished, and continuing does the rest', async () => {
  const google = createFakeGoogle();
  const { importer, compare, verify } = await pc(google);
  const found = await readFiles(Array.from({ length: 20 }, (_, i) => [{ date: `2026-11-${String(i + 1).padStart(2, '0')}` }, { 'p.webp': `photo ${i}` }]));
  let uploads = 0;
  google.hooks.before = (call) => { if (call.includes('/upload/') && ++uploads === 9) importer.pause(); };
  await importer.start('full', compare(found));
  assert.deepEqual([importer.state.status, importer.state.reason], ['paused', 'asked']);
  assert.equal(google.tab('Entries').length, importer.state.done);
  assert.ok(importer.state.done > 0 && importer.state.done < 20);
  await importer.resume();
  assert.deepEqual([importer.state.status, google.tab('Entries').length], ['done', 20]);
  google.hooks.pageSize = 7; // a long list of files comes in several parts
  assert.ok((await verify(found)).isGood);
});

test('damaged photos and missing backup files are never passed over silently', async () => {
  const google = createFakeGoogle();
  const { importAll, importer, verify } = await pc(google);
  const found = await readFiles([[{ date: '2026-12-01' }, { 'a.webp': 'fine', 'b.webp': 'broken' }], [{ date: '2026-12-02', content: 'x'.repeat(50_001) }]]);
  await importAll(found);
  const [row] = google.tab('Entries');
  assert.equal(google.tab('Entries').length, 1);
  assert.equal(JSON.parse(row.photo_ids).length, 1);
  assert.deepEqual([row.review_status, parseNote(row).flags.map((flag) => flag.kind)], ['review', ['photos']]);
  const result = await verify(found);
  assert.deepEqual([result.missing.map((item) => item.date), result.years[0].photos, result.badPhotos], [['2026-12-02'], [2, 1], 1]);

  const gone = await readFiles([[{ date: '2026-12-09' }, { 'a.webp': 'fine' }]]);
  gone.entries[0].openFiles = async () => { throw new Error('NotReadable'); };
  await importAll(gone);
  assert.deepEqual([importer.state.status, importer.state.reason], ['paused', 'files']);
});

test('the final check notices missing entries, changed text and lost photos', async () => {
  const google = createFakeGoogle();
  const { importAll, verify } = await pc(google);
  const found = await readFiles(SMALL, [CSV]);
  await importAll(found);
  const [sheet] = Object.values(google.state.sheets);
  const { rows: cells } = sheet.find((tab) => tab.title === 'Entries');
  cells.find((row) => row[2] === 'plain')[3] = 'damaged';
  google.state.files[JSON.parse(cells.find((row) => row[2] === '=1+1')[5])[0].id].trashed = true;
  cells.splice(cells.findIndex((row) => row[2] === 'none'), 1);
  const log = sheet.find((tab) => tab.title === 'ImportLog').rows;
  log.splice(log.findIndex((row) => row[3].includes('2026-12-03')), 1);
  const result = await verify(found);
  assert.equal(result.isGood, false);
  assert.deepEqual([result.missing, result.different, result.lostPhotos].map((list) => list.map((item) => item.title)), [['none'], ['plain'], ['=1+1']]);
});

test('a trial can be removed completely, then everything can be imported', async () => {
  const google = createFakeGoogle();
  const { importer, importAll, compare, journal, verify } = await pc(google);
  await write(journal, '2026-10-01', { content: 'mine' });
  const found = await readFiles(SMALL, [CSV]);
  const report = compare(found);
  await importer.start('trial', { entries: report.entries.slice(0, 2), gratitudes: report.gratitudes.slice(0, 1) });
  assert.deepEqual([google.tab('Entries').length, google.tab('Gratitude').length, importer.trialRows().entries.length], [3, 1, 2]);
  await importer.removeTrial();
  assert.deepEqual(google.tab('Entries').map((row) => row.content), ['mine']);
  assert.deepEqual([google.tab('Gratitude'), google.tab('ImportLog'), photoFiles(google)], [[], [], []]);
  await importAll(found);
  assert.ok((await verify(found)).isGood);
});

test('the suggested trial covers photos, flags and whole days', async () => {
  const google = createFakeGoogle();
  const { compare } = await pc(google);
  const days = Array.from({ length: 20 }, (_, i) => [{ date: `2026-11-${String(i + 1).padStart(2, '0')}` }, i === 3 ? { a: '1', b: '2', c: '3' } : {}]);
  const report = compare(await readFiles([...days, [{ date: '2026-11-08', time: '20:00' }], [{ date: '2026-11-12', title: 'two\nlines', time: '13:00', folder: 'x' }]]));
  const trial = pickTrial(report.entries);
  assert.ok(trial.length >= 10 && trial.length <= 12);
  assert.ok(trial.some((entry) => entry.photos.length === 3));
  assert.equal(trial.filter((entry) => entry.date === '2026-11-08').length % 2, 0);
  assert.ok(trial.some((entry) => entry.flags.some((flag) => flag.kind === 'doubled')));
});

const DOUBLED = [
  [{ date: '2026-12-01', title: 'first' }],
  [{ date: '2026-12-03', time: '09:00', title: 'late', content: 'morning', mood: 'mood_a' }, { 'a.webp': 'one' }],
  [{ date: '2026-12-03', time: '20:00', title: 'evening', content: 'night', mood: 'mood_b' }, { 'a.webp': 'two' }],
  [{ date: '2026-12-04', title: 'after' }],
];

test('moving to the suggested date settles both entries, and undo brings everything back', async () => {
  const google = createFakeGoogle();
  const { importAll, review, compare, verify } = await pc(google);
  const found = await readFiles(DOUBLED);
  await importAll(found);
  const before = rows(google).map(({ updated_at, ...row }) => row);
  const [item] = review.items();
  assert.deepEqual([review.items().length, item.row.title, item.flags[0].suggest], [2, 'late', '2026-12-02']);
  assert.deepEqual(review.around(item.row.date).map((day) => day.entries.length), [1, 0, 2, 1, 0]);
  await review.move(item, '2026-12-02');
  assert.deepEqual(rows(google).map((row) => [row.date, row.title, row.review_status]), [['2026-12-01', 'first', ''], ['2026-12-02', 'late', 'done'], ['2026-12-03', 'evening', 'done'], ['2026-12-04', 'after', '']]);
  assert.equal(parseNote(rows(google)[1]).written, '2026-12-03 09:00');
  assert.deepEqual(review.items(), []);
  // The check now sees where the entry is, not where it was.
  assert.deepEqual([compare(found).flags, compare(found).gaps], [[], []]);
  assert.deepEqual([(await verify(found)).isGood, (await verify(found)).changed], [true, 1]);
  assert.equal(review.lastDecision, 'Moved');
  await review.undo();
  assert.deepEqual(rows(google).map(({ updated_at, ...row }) => row), before);
  assert.equal(review.items().length, 2);
  assert.equal(review.lastDecision, '');
});

test('a run of entries one day late moves back together, and undo brings it back', async () => {
  const google = createFakeGoogle();
  const { importAll, review, compare, verify } = await pc(google);
  const found = await readFiles([
    [{ date: '2026-12-01', title: 'before' }], [{ date: '2026-12-03', time: '04:00', title: 'one' }], [{ date: '2026-12-04', time: '05:00', title: 'two' }],
    [{ date: '2026-12-05', time: '03:00', title: 'three' }], [{ date: '2026-12-05', time: '15:00', title: 'home' }], [{ date: '2026-12-06', title: 'after' }],
  ]);
  await importAll(found);
  const before = rows(google).map(({ updated_at, ...row }) => row);
  assert.deepEqual(review.items().map(({ row }) => row.title), ['one', 'two', 'three']);
  await review.moveAll(review.items());
  assert.deepEqual(rows(google).map((row) => [row.date.slice(-2), row.title]).sort(), [['01', 'before'], ['02', 'one'], ['03', 'two'], ['04', 'three'], ['05', 'home'], ['06', 'after']]);
  assert.deepEqual([review.items(), compare(found).flags, compare(found).gaps, (await verify(found)).isGood], [[], [], [], true]);
  await review.undo();
  assert.deepEqual(rows(google).map(({ updated_at, ...row }) => row), before);
});

test('merging joins text, moods and photos in order, and undo splits them again', async () => {
  const google = createFakeGoogle();
  const { importAll, importer, review, journal, compare } = await pc(google);
  const found = await readFiles(DOUBLED);
  await importAll(found);
  const [first, second] = review.items();
  await review.merge(second, first.row);
  const merged = rows(google).find((row) => row.date === '2026-12-03');
  assert.deepEqual([merged.title, merged.content, merged.mood_id, JSON.parse(merged.photo_ids).length], ['late', 'morning\n\nevening\n\nnight', 'mood_a,mood_b', 2]);
  assert.equal(google.tab('Entries').length, 3);
  assert.equal(photoFiles(google).length, 4);
  // The entry that was merged away does not come back with the next import.
  await importer.start('full', compare(found));
  assert.equal(google.tab('Entries').length, 3);
  await review.undo();
  assert.deepEqual(rows(google).map((row) => row.title), ['first', 'evening', 'late', 'after']);
  assert.equal(journal.listDays().length, 4);
});

test('decisions stop when another device changed the entry', async () => {
  const google = createFakeGoogle();
  const { importAll, review } = await pc(google);
  await importAll(await readFiles(DOUBLED));
  const [item] = review.items();
  const phone = await device(google);
  const doc = phone.journal.open(item.row.date, item.id);
  phone.journal.edit(doc, { content: 'changed on the phone' });
  await phone.journal.save(doc);
  await assert.rejects(review.move(item, '2026-12-02'), /another device/);
  assert.equal(rows(google).filter((row) => row.date === '2026-12-02').length, 0);
  await review.move(review.items().find(({ id }) => id === item.id), '2026-12-02');
  assert.equal(rows(google).find((row) => row.date === '2026-12-02').content, 'changed on the phone');
});

test('old gratitudes wait beside your own until you choose', async () => {
  const google = createFakeGoogle();
  const { importAll, review, journal } = await pc(google);
  journal.close(await write(journal, '2026-12-01', { items: ['mine'] }));
  const itemsOn = (date) => journal.listDays().find((day) => day.date === date)?.items;
  await importAll(await readFiles([], [file('g.csv', gratitudeCsv([['2026-12-01', 'old'], ['2026-12-02', 'a'], ['2026-12-02', 'b']]))]));
  assert.deepEqual([itemsOn('2026-12-01'), itemsOn('2026-12-02')], [['mine'], ['a', 'b']]);
  const [held] = review.items();
  assert.equal(held.row.review_status, 'held');
  await review.joinLists(held);
  assert.deepEqual(itemsOn('2026-12-01'), ['mine', 'old']);
  await review.undo();
  await review.useOld(review.items()[0]);
  assert.deepEqual(itemsOn('2026-12-01'), ['old']);
  await review.undo();
  await review.keepMine(review.items()[0]);
  assert.deepEqual(itemsOn('2026-12-01'), ['mine']);
  assert.equal(google.tab('Gratitude').length, 3);
  // A hidden list must not get in the way of writing on that date later.
  await journal.remove(journal.open('2026-12-01'));
  const doc = await write(journal, '2026-12-01', { items: ['fresh'] });
  assert.equal(doc.status, 'clean');
});

test('an imported entry beside one written in the app keeps both', async () => {
  const google = createFakeGoogle();
  const { importAll, review, journal } = await pc(google);
  await write(journal, '2026-12-02', { title: 'mine', content: 'from the app' });
  await importAll(await readFiles(SMALL));
  const [item] = review.items();
  assert.deepEqual([item.row.title, item.flags[0].kind, google.tab('Entries').length], ['plain', 'in_app', 4]);
  const mine = review.entriesOn('2026-12-02').find((row) => row.source === 'app');
  await review.merge(item, mine);
  const left = rows(google).filter((row) => row.date === '2026-12-02');
  assert.deepEqual([left.length, left[0].id, left[0].source], [1, mine.id, 'app']);
});

test('several entries in one zip and loose files import with their own photos', async () => {
  const google = createFakeGoogle();
  const { importAll, verify } = await pc(google);
  const day = (date, folder) => JSON.stringify(diaryJson({ date, folder, photos: ['p.webp'] }));
  const zip = await makeZip({ 'x/diary.json': day('2026-12-01', 'x'), 'x/pics/p.webp': 'x', 'y/diary.json': day('2026-12-02', 'y'), 'y/pics/p.webp': 'y' });
  const outer = await makeZip({ 'in/many.zip': await zip.arrayBuffer() });
  const found = await readBackup({ files: [asFile({ name: 'big.zip', blob: outer }), file('z/day.json', day('2026-12-03', 'z')), file('z/pics/p.webp', 'z'), file('all.txt', diaryTxt([{ date: '2026-12-01' }]))], photoTools });
  await importAll(found);
  const saved = await Promise.all(rows(google).map((row) => google.blobs.get(JSON.parse(row.photo_ids)[0].id).text()));
  assert.deepEqual(saved, ['small x', 'small y', 'small z']);
  assert.ok((await verify(found)).isGood);
});

test('keeping all for one reason leaves the other reasons waiting', async () => {
  const google = createFakeGoogle();
  const { importAll, review } = await pc(google);
  await importAll(await readFiles([...DOUBLED.slice(0, 2), [{ date: '2026-12-03', time: '20:00', title: 'two\nlines', content: 'night' }, { 'a.webp': 'broken' }]]));
  const doubled = review.items();
  await review.keepAll(doubled, 'doubled');
  assert.deepEqual(review.items().map((item) => [item.row.title, item.row.review_status, item.flags.map((flag) => flag.kind)]), [['two\nlines', 'review', ['title_break', 'photos']]]);
  await review.keepAll(review.items(), 'photos');
  assert.deepEqual(review.items().map((item) => item.row.review_status), ['look']);
  await review.undo();
  await review.undo();
  assert.equal(review.items().length, 2);
  assert.equal(review.lastDecision, '');
});

test('undoing twice never throws away an edit made in between', async () => {
  const google = createFakeGoogle();
  const { importAll, review, journal } = await pc(google);
  await importAll(await readFiles(DOUBLED));
  const [item] = review.items();
  await review.move(item, '2026-11-20');
  const moved = journal.rows.entries.find((row) => row.id === item.id);
  await journal.change([{ tab: 'Entries', before: moved, after: { ...moved, content: 'edited by hand', updated_at: '2027-01-01T00:00:00.000001Z' } }]);
  await review.move({ row: journal.rows.entries.find((row) => row.id === item.id) }, '2026-11-21');
  await review.undo();
  await assert.rejects(review.undo(), /changed again/);
  const row = rows(google).find(({ id }) => id === item.id);
  assert.deepEqual([row.date, row.content], ['2026-11-20', 'edited by hand']);
});
