import test from 'node:test';
import assert from 'node:assert/strict';
import { createExporter, toCsv } from '../docs/js/export.js';
import { createFakeGoogle } from './fake-google.mjs';
import { device, photo } from './helpers.mjs';
import { readZip } from '../docs/js/import-zip.js';

const moodOf = (id) => ({ label: id === 'calm' ? 'Calm' : id });
async function setUp(count = 2) {
  const google = createFakeGoogle();
  const pc = await device(google);
  for (let i = 1; i <= count; i++) {
    const doc = pc.journal.open(`2026-03-0${i}`);
    await pc.journal.addPhoto(doc, photo(`picture ${i}`));
    pc.journal.edit(doc, { title: `Day ${i}`, content: 'Said "hi",\nthen left 🙂', moods: ['calm'], items: ['tea', 'rain'], starred: i === 1, firsts: i === 1 ? ['Rode a horse'] : [] });
    await pc.journal.save(doc);
    pc.journal.close(doc);
  }
  pc.vault.loadPhoto = async () => null; // as on a device that has not opened the photos yet
  return { google, pc, exporter: createExporter({ ...pc, moodOf, now: () => new Date(2026, 2, 5) }) };
}
const read = async (blob) => {
  const files = await readZip(blob);
  return new Map(await Promise.all(files.map(async (file) => [file.name, await (await file.blob()).text()])));
};

test('the export holds every entry, gratitude and photo', async () => {
  const { exporter } = await setUp();
  await exporter.start();
  assert.equal(exporter.state.status, 'done', exporter.state.message);
  const { blob, name, missing } = exporter.state.result;
  const files = await read(blob);
  assert.equal(name, 'my-diary-2026-03-05.zip');
  assert.deepEqual([...files.keys()].sort(), ['diary.csv', 'diary.json', 'gratitude.csv', 'photos/2026/2026-03-01 1.webp', 'photos/2026/2026-03-02 1.webp', 'read me.txt']);
  assert.equal(files.get('photos/2026/2026-03-02 1.webp'), 'picture 2');
  const data = JSON.parse(files.get('diary.json'));
  assert.deepEqual(data.entries.map((entry) => [entry.date, entry.title, entry.moods, entry.photos]), [['2026-03-01', 'Day 1', ['Calm'], ['photos/2026/2026-03-01 1.webp']], ['2026-03-02', 'Day 2', ['Calm'], ['photos/2026/2026-03-02 1.webp']]]);
  assert.deepEqual(data.entries.map((entry) => [entry.starred, entry.first_times]), [[true, ['Rode a horse']], [false, []]]);
  assert.match(files.get('diary.csv'), /,yes,Rode a horse,/);
  assert.deepEqual(data.gratitudes[0].items, ['tea', 'rain']);
  assert.match(files.get('diary.csv'), /"Said ""hi"",\nthen left 🙂"/);
  assert.deepEqual(missing, []);
});

test('without photos nothing is downloaded', async () => {
  const { exporter, pc } = await setUp();
  pc.cloud.downloadPhoto = async () => assert.fail('downloaded');
  await exporter.start({ withPhotos: false });
  assert.equal((await read(exporter.state.result.blob)).size, 4);
});

test('an expired sign-in pauses, and going on finishes without losing photos', async () => {
  const { exporter, pc } = await setUp(4);
  const { downloadPhoto } = pc.cloud;
  let calls = 0;
  pc.cloud.downloadPhoto = async (id) => { if (++calls === 2) pc.session.signedIn = false; return downloadPhoto(id); };
  const second = createExporter({ ...pc, moodOf });
  await second.start();
  assert.deepEqual([second.state.status, second.state.reason], ['paused', 'signed_out']);
  pc.session.signedIn = true;
  await second.resume();
  assert.equal([...(await read(second.state.result.blob)).keys()].filter((name) => name.startsWith('photos/')).length, 4);
  assert.equal(exporter.state.status, 'idle');
});

test('a photo deleted from Drive is reported and does not stop the export', async () => {
  const { google, exporter, pc } = await setUp();
  const [lost] = JSON.parse(pc.journal.rows.entries[0].photo_ids);
  delete google.state.files[lost.id];
  google.blobs.delete(lost.id);
  await exporter.start();
  assert.equal(exporter.state.status, 'done', exporter.state.message);
  assert.deepEqual(exporter.state.result.missing, [pc.journal.rows.entries[0].date]);
});

test('without a connection it says so instead of exporting old data', async () => {
  const { exporter, pc } = await setUp(1);
  pc.session.signedIn = false;
  await exporter.start();
  assert.deepEqual([exporter.state.status, exporter.state.message], ['idle', 'Connect to Google first, then try again.']);
});

test('stopping leaves nothing behind', async () => {
  const { exporter } = await setUp();
  const running = exporter.start();
  exporter.cancel();
  await running;
  assert.deepEqual([exporter.state.status, exporter.state.result], ['idle', null]);
});

test('CSV cells are quoted when needed', () => {
  assert.equal(toCsv([['a', 'b,c', 'd"e', null]]), '\ufeffa,"b,c","d""e",\r\n');
});
