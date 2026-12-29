import test from 'node:test';
import assert from 'node:assert/strict';
import { readZip } from '../docs/js/import-zip.js';
import { malaysiaTime, readDiaryJson, readDiaryTxt, readGratitudeCsv, splitItems } from '../docs/js/import-read.js';
import { compareBackup, readBackup } from '../docs/js/import-check.js';
import { asFile, diaryJson, diaryTxt, diaryZip, gratitudeCsv, makeZip, malaysia } from './made-up-backup.mjs';

const TODAY = '2026-12-28';
// Pretend photos start with "photo"; anything else counts as damaged.
const photoTools = {
  async measure(blob) {
    if (!(await blob.text()).startsWith('photo')) throw new Error('not a photo');
    return { w: 4000, h: 3000 };
  },
  shrink: async () => ({ size: 200_000, thumbSize: 10_000 }),
};
const text = (name, content) => ({ name, blob: new Blob([content]) });
const read = (files, more) => readBackup({ files: files.map(asFile), photoTools, ...more });
const check = async (files, more) => compareBackup(await read(files), { today: TODAY, ...more });
const zips = (entries) => Promise.all(entries.map((entry) => diaryZip(entry)));
const flagsOf = (report, kind) => report.flags.filter((flag) => flag.kind === kind);

test('dates are read in Malaysia time whatever the computer\'s time zone', () => {
  const before = process.env.TZ;
  for (const zone of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
    process.env.TZ = zone;
    assert.deepEqual(malaysiaTime(1700000000000), { date: '2023-11-15', time: '06:13' });
  }
  if (before === undefined) delete process.env.TZ;
  else process.env.TZ = before;
  assert.equal(malaysiaTime(undefined), null);
});

test('zips are read back exactly, and damage is noticed', async () => {
  const zip = await makeZip({ 'diary.json': '{"a":"谢谢 🙏"}', 'pics/one.webp': new Uint8Array(100_000).fill(7) });
  const files = await readZip(zip);
  assert.deepEqual(files.map((file) => [file.name, file.size]), [['diary.json', 19], ['pics/one.webp', 100_000]]);
  assert.equal(await (await files[0].blob()).text(), '{"a":"谢谢 🙏"}');
  await assert.rejects(readZip(zip.slice(0, zip.size - 30)), /incomplete or damaged/);
  const bytes = new Uint8Array(await zip.arrayBuffer());
  bytes[30 + 'diary.json'.length + 3] ^= 0xff;
  const [broken] = await readZip(new Blob([bytes]));
  await assert.rejects(broken.blob());
});

test('entries keep their text, photo order and mood, and unusual parts are named', () => {
  const json = diaryJson({ date: '2026-12-13', title: 'one\ntwo', content: 'first', photos: ['b.webp', 'a.webp'], tagList: ['x'] });
  json.diaryBodyList.push({ type: 'text', content: '=1+1' }, { type: 'audio' }, { type: 'image', imageList: [{ imageName: 'v.mp4', mediaInfo: { duration: 9 } }] });
  const entry = readDiaryJson(json);
  assert.deepEqual([entry.date, entry.title, entry.content, entry.photos, entry.mood], ['2026-12-13', 'one\ntwo', 'first\n\n=1+1', ['b.webp', 'a.webp'], 'happy']);
  assert.deepEqual(entry.extras, ['an unknown part called "audio"', 'a video']);
  assert.throws(() => readDiaryJson({ diaryBodyList: [] }), /no readable date/);
});

test('the TXT export is split only at the real end of each entry', () => {
  const { entries, problems } = readDiaryTxt(diaryTxt([
    { date: '2021-01-04', title: 'a title', content: 'Powered by MyDiary\nis a phrase I typed\n-----\nmore ' }, { date: '2021-01-03' },
  ]).replaceAll('\n', '\r\n'));
  assert.deepEqual(entries, [
    { date: '2021-01-04', title: 'a title', content: 'Powered by MyDiary\nis a phrase I typed\n-----\nmore' }, { date: '2021-01-03', title: '', content: '' },
  ]);
  assert.deepEqual(problems, []);
  assert.equal(readDiaryTxt('\n2021/01/04\n\nhello').problems.length, 1);
  assert.equal(readDiaryTxt(`2021/02/30\n\nhello\nPowered by MyDiary\n------`).problems.length, 1);
});

test('gratitudes are split into items and the original is kept', async () => {
  const first = 'saw a lighthouse. it was tall\r\n\r\nflew a kite. it stayed up. \r\n\r\nsoup for dinner';
  const { entries } = readGratitudeCsv(gratitudeCsv([['2026-12-26', first], ['2026-12-25', 'read a "long" book, twice\n\nwatered the plants. ']]));
  assert.deepEqual(entries.map((entry) => entry.items.length), [3, 2]);
  assert.equal(entries[0].original, first.replaceAll('\r\n', '\n'));
  const withBom = await read([text('g.csv', `\uFEFF${gratitudeCsv([['2026-12-26', first]])}`)]);
  assert.equal(withBom.gratitudes.length, 1);
  assert.equal(entries[1].items[0], 'read a "long" book, twice');
  assert.deepEqual(splitItems('1. sun\n2)rain\n- wind\n• 雪\n1.5 hours of sleep\n-5 degrees\n-'), ['sun', 'rain', 'wind', '雪', '1.5 hours of sleep', '-5 degrees']);
});

test('the same photo name in two entries stays with the right entry', async () => {
  const first = await diaryZip({ date: '2026-12-01' }, { 'same.webp': 'photo one' });
  const second = await diaryZip({ date: '2026-12-02', photos: ['same.webp', 'gone.webp'] }, { 'same.webp': 'photo number two', 'extra.webp': 'photo' });
  const third = await diaryZip({ date: '2026-12-03' }, { 'bad.webp': 'not one' });
  const found = await read([first, second, third]);
  const sizes = Object.fromEntries(found.entries.map((entry) => [entry.date, entry.photos.map((photo) => photo.size ?? photo.problem)]));
  assert.deepEqual(sizes, { '2026-12-01': [9], '2026-12-02': [16, 'is missing from the backup'], '2026-12-03': ['can\'t be opened'] });
  const report = compareBackup(found, { today: TODAY });
  assert.deepEqual(flagsOf(report, 'photos').map((flag) => flag.date), ['2026-12-02', '2026-12-02', '2026-12-03']);
  assert.ok(report.photos.driveBytes > 400_000);
});

test('one big zip of zips, several entries in one zip, and loose files all work', async () => {
  const [a, b] = await zips([{ date: '2026-12-01' }, { date: '2026-12-02' }]);
  const big = { name: 'Dropbox.zip', blob: await makeZip({ [`backup/${a.name}`]: await a.blob.arrayBuffer(), [`backup/${b.name}`]: await b.blob.arrayBuffer() }) };
  const many = { name: 'many.zip', blob: await makeZip({ 'x/diary.json': JSON.stringify(diaryJson({ date: '2026-12-03', photos: ['p.webp'] })), 'x/pics/p.webp': 'photo', 'y/diary.json': JSON.stringify(diaryJson({ date: '2026-12-04' })) }) };
  const loose = [text('old/day.json', JSON.stringify(diaryJson({ date: '2026-12-05', photos: ['p.webp'] }))), text('old/pics/p.webp', 'photo'), text('old/other.json', '{}'), text('old/.DS_Store', '')];
  let last;
  const report = compareBackup(await read([big, many, ...loose], { onProgress: (progress) => { last = progress; } }), { today: TODAY });
  assert.equal(report.counts.entries, 5);
  assert.deepEqual(last, { done: 3, total: 3 });
  assert.deepEqual([report.flags, report.problems, report.unknown], [[], [], ['old/other.json']]);
});

test('unreadable files are listed and do not stop the check', async () => {
  const good = await diaryZip({ date: '2026-12-01' });
  const report = await check([good, text('broken.zip', 'nope'), { name: 'empty.zip', blob: await makeZip({ 'readme.md': 'hi' }) }, { name: 'bad.zip', blob: await makeZip({ 'diary.json': '{oops' }) }]);
  assert.equal(report.counts.entries, 1);
  assert.deepEqual(report.problems.map((problem) => problem.file).sort(), ['bad.zip, diary.json', 'broken.zip', 'empty.zip']);
});

test('two entries on one date beside an empty day get the right suggestion', async () => {
  const day = (date, time, created) => ({ date, time, folder: `${date} ${time}`, title: `${date} ${time}`, created: created && malaysia(...created) });
  const before = await check(await zips([day('2026-12-01'), day('2026-12-03', '09:00'), day('2026-12-03', '20:00'), day('2026-12-04')]));
  assert.deepEqual(flagsOf(before, 'doubled').map((flag) => [flag.time, flag.suggest]), [['09:00', '2026-12-02'], ['20:00', undefined]]);
  assert.deepEqual(before.gaps, []);
  const after = await check(await zips([day('2026-12-02'), day('2026-12-03', '09:00'), day('2026-12-03', '20:00'), day('2026-12-05')]));
  assert.deepEqual(flagsOf(after, 'doubled').map((flag) => [flag.time, flag.suggest]), [['09:00', undefined], ['20:00', '2026-12-04']]);
  const none = await check(await zips([day('2026-12-02'), day('2026-12-03', '09:00'), day('2026-12-03', '20:00'), day('2026-12-04')]));
  assert.deepEqual(flagsOf(none, 'doubled').map((flag) => flag.suggest), [undefined, undefined]);
  const future = await check(await zips([day('2026-12-27'), day(TODAY, '09:00'), day(TODAY, '20:00')]));
  assert.deepEqual(flagsOf(future, 'doubled').map((flag) => flag.suggest), [undefined, undefined]);
});

test('entries in a row that are one day late are found, and nothing else is', async () => {
  const runOf = async (days) => flagsOf(await check(await zips(days.map(([day, time]) => ({ date: `2026-11-${day}`, time, folder: `${day} ${time}` })))), 'shifted').map((flag) => [flag.date.slice(-2), flag.suggest.slice(-2)]);
  const trip = [['01', '21:00'], ['03', '04:00'], ['04', '05:00'], ['05', '03:00'], ['05', '15:00'], ['06', '21:00']];
  assert.deepEqual(await runOf(trip), [['03', '02'], ['04', '03'], ['05', '04']]);
  assert.deepEqual(await runOf([...trip, ['02', '21:00']]), []); // no empty day to fill
  assert.deepEqual(await runOf(trip.with(2, ['04', '12:00'])), []); // one was written in the daytime
  assert.deepEqual(await runOf(trip.toSpliced(4, 1)), []); // no day with two
  assert.deepEqual(await runOf(trip.toSpliced(2, 1)), [['05', '04']]); // starts again after another empty day
});

test('the backup is compared with the TXT export', async () => {
  const entries = [
    { date: '2026-12-01', title: 'same', content: 'words here' }, { date: '2026-12-02', title: 'moved', content: 'abc' },
    { date: '2026-12-04', title: 'changed', content: 'new words' }, { date: '2026-12-05', title: 'backup only' },
    { date: '2026-12-06', title: 'was deleted', deleted: true }, { date: '2026-12-07', title: 'draft', draft: true }, { date: '2026-12-08', mood: '' },
  ];
  const txt = diaryTxt([
    { date: '2026-12-01', title: 'same words', content: 'here' }, { date: '2026-12-03', title: 'moved', content: 'abc' },
    { date: '2026-12-04', title: 'changed', content: 'old words' }, { date: '2026-12-06', title: 'was deleted' },
    { date: '2026-12-08' }, { date: '2026-12-09', title: 'txt only' },
  ]);
  const report = await check([...await zips(entries), text('all.txt', txt), text('again.txt', txt)]);
  const found = Object.fromEntries(['dates_differ', 'text_differs', 'only_backup', 'only_txt', 'skipped_in_txt'].map((kind) => [kind, flagsOf(report, kind).map((flag) => flag.otherDate ?? flag.date)]));
  assert.deepEqual(found, { dates_differ: ['2026-12-03'], text_differs: ['2026-12-04'], only_backup: ['2026-12-05'], only_txt: ['2026-12-09'], skipped_in_txt: ['2026-12-06'] });
  assert.equal(report.counts.txt, 6);
  assert.deepEqual(report.skipped.map((entry) => entry.skip), ['deleted', 'draft']);
  assert.deepEqual(report.moods, [{ code: 'mood_basic_002', becomes: 'happy', count: 4, dates: ['2026-12-05', '2026-12-04', '2026-12-01'] }]);
});

test('only the newest copy of an entry counts', async () => {
  const copy = (content, updated) => diaryZip({ date: '2026-12-01', folder: 'one', content, updated }).then((zip) => ({ ...zip, name: `${content}.zip` }));
  const found = await read([await copy('old', 1000), await copy('new', 3000), await copy('older', 500)]);
  const report = compareBackup(found, { today: TODAY });
  assert.deepEqual([report.counts.entries, report.repeats, report.flags], [1, 2, []]);
  const tie = await check([await copy('this', 1000), await copy('that', 1000)]);
  assert.equal(flagsOf(tie, 'versions').length, 1);
});

test('smaller things are flagged without a wrong alarm', async () => {
  const report = await check([
    ...await zips([
      { date: '2026-11-01' }, { date: '2026-11-03', time: '02:00' }, { date: '2026-11-04', time: '02:00', title: 'two\nlines' },
      { date: '2026-11-05', time: '23:30' }, { date: '2026-11-09', created: malaysia('2026-11-20') },
    ]),
    text('g.csv', gratitudeCsv([['2026-11-01', 'a'], ['2026-11-01', 'b'], ['2026-11-02', 'c'], ['bad', 'd']])),
  ], { rows: { entries: [{ id: 'a', date: '2026-11-01', source: 'app' }], gratitude: [{ id: 'b', date: '2026-11-02', source: 'app' }], log: [] } });
  assert.deepEqual(flagsOf(report, 'overseas').map((flag) => [flag.date, flag.suggest]), [['2026-11-03', '2026-11-02'], ['2026-11-05', '2026-11-06']]);
  assert.deepEqual(flagsOf(report, 'late').map((flag) => flag.otherDate), ['2026-11-20']);
  assert.deepEqual(['title_break', 'in_app', 'gratitude_doubled', 'gratitude_in_app'].map((kind) => flagsOf(report, kind).map((flag) => flag.date)), [['2026-11-04'], ['2026-11-01'], ['2026-11-01'], ['2026-11-02']]);
  assert.deepEqual(report.gaps, [{ from: '2026-11-02', to: '2026-11-02' }, { from: '2026-11-06', to: '2026-11-08' }]);
  assert.deepEqual(report.years, [{ year: '2026', entries: 5, txt: 0, photos: 0, gratitudes: 2, missing: 4 }]);
  assert.equal(report.problems.length, 1);
});

test('a check can be stopped', async () => {
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(read(await zips([{ date: '2026-12-01' }]), { signal: stop.signal }), { name: 'AbortError' });
});
