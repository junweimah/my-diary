// Checks an old backup without uploading or saving anything. Reads one zip at a
// time, compares the backup with the TXT export, and lists what needs a decision.
import { addDays } from './dates.js';
import { isDiaryJson, isDiaryTxt, isGratitudeCsv, malaysiaTime, readDiaryJson, readDiaryTxt, readGratitudeCsv } from './import-read.js';
import { HIDDEN, entryRowId, gratitudeRowId } from './import-rows.js';
import { readZip } from './import-zip.js';

const AT_ONCE = 3;
const MAX_CELL = 50_000;
const DAY_MS = 86_400_000;
const MAX_SIDE = 2048;

const folderOf = (name) => name.slice(0, name.lastIndexOf('/') + 1);
const baseName = (name) => name.slice(name.lastIndexOf('/') + 1);
const endsWith = (file, ending) => file.name.toLowerCase().endsWith(ending);
const isClutter = ({ name }) => /(^|\/)(\.|__MACOSX\/|thumbs\.db$|desktop\.ini$)/i.test(name);

// ---- reading ----

export async function readBackup({ files, photoTools, signal, onProgress = () => {} }) {
  const found = { entries: [], txt: [], gratitudes: [], problems: [], unknown: [], zips: 0, photoCount: 0, photoBytes: 0, outPixels: 0 };
  const sample = { pixels: 0, bytes: 0, thumbs: 0, count: 0 };
  const seenInFiles = { txt: new Set(), gratitudes: new Set() };
  const problem = (file, text) => found.problems.push({ file, text });

  // Exporting twice gives two files with the same entries, so repeats between files are left out.
  function addAll(kind, list, keyOf) {
    const seen = seenInFiles[kind];
    const fresh = list.filter((item) => !seen.has(keyOf(item)));
    fresh.forEach((item) => seen.add(keyOf(item)));
    found[kind].push(...fresh);
  }

  async function checkPhoto(name, files) {
    // Only this entry's own folder is searched: other entries can use the same file name.
    const file = files.find((other) => other.name === name) ?? files.find((other) => other.name.toLowerCase() === name.toLowerCase());
    if (!file) return { name: baseName(name), problem: 'is missing from the backup' };
    file.isUsed = true;
    const number = found.photoCount++;
    found.photoBytes += file.size;
    try {
      const blob = await file.blob();
      const { w, h } = await photoTools.measure(blob);
      const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
      const pixels = w * h * scale * scale;
      found.outPixels += pixels;
      // Shrinking every photo would be slow, so a sample gives the space estimate.
      if (number < 5 || number % 25 === 0) {
        const { size, thumbSize } = await photoTools.shrink(blob);
        sample.pixels += pixels;
        sample.bytes += size;
        sample.thumbs += thumbSize;
        sample.count++;
      }
      return { name: baseName(name), path: file.name, size: file.size, w, h };
    } catch {
      return { name: baseName(name), problem: 'can\'t be opened' };
    }
  }

  // `open` lists the same files again later, so photos needn't stay in memory until the import.
  async function readFolder(files, label, open = async () => files) {
    let isUseful = false;
    for (const file of files) {
      signal?.throwIfAborted();
      const where = label ? `${label}, ${file.name}` : file.name;
      const isJson = endsWith(file, '.json');
      if (!isJson && !endsWith(file, '.txt') && !endsWith(file, '.csv')) continue;
      try {
        const text = await (await file.blob()).text();
        if (isJson) {
          const json = JSON.parse(text);
          if (!isDiaryJson(json)) continue;
          file.isUsed = isUseful = true;
          const entry = readDiaryJson(json);
          const pics = `${folderOf(file.name)}pics/`;
          const photos = [];
          for (const name of entry.photos) photos.push(await checkPhoto(pics + name, files));
          const unused = files.filter((other) => other.name.startsWith(pics) && !other.isUsed && !isClutter(other));
          unused.forEach((other) => { other.isUsed = true; });
          found.entries.push({ ...entry, photos, unusedPhotos: unused.map((other) => baseName(other.name)), file: where, openFiles: open });
        } else if (isDiaryTxt(text)) {
          file.isUsed = isUseful = true;
          const { entries, problems } = readDiaryTxt(text);
          addAll('txt', entries, (entry) => entry.date + textKey(entry));
          problems.forEach((message) => problem(where, message));
        } else if (isGratitudeCsv(text)) {
          file.isUsed = isUseful = true;
          const { entries, problems } = readGratitudeCsv(text);
          addAll('gratitudes', entries, (entry) => entry.date + entry.original);
          problems.forEach((message) => problem(where, message));
        }
      } catch (error) {
        file.isUsed = isUseful = true;
        problem(where, error instanceof SyntaxError ? 'The file can\'t be read.' : error.message);
      }
    }
    found.unknown.push(...files.filter((file) => !file.isUsed && !isClutter(file)).map((file) => (label ? `${label}, ${file.name}` : file.name)));
    return isUseful;
  }

  const [zips, loose] = [files.filter((file) => endsWith(file, '.zip')), files.filter((file) => !endsWith(file, '.zip'))];
  const queue = zips.map((file) => ({ ...file }));
  let total = queue.length;
  let done = 0;
  onProgress({ done, total });
  await readFolder(loose.map((file) => ({ ...file })), '');

  async function work() {
    for (let zip = queue.shift(); zip; zip = queue.shift()) {
      signal?.throwIfAborted();
      try {
        const inside = await readZip(await zip.blob());
        // Dropbox hands over a folder as one big zip with the smaller zips inside.
        const nested = inside.filter((file) => endsWith(file, '.zip'));
        queue.push(...nested);
        total += nested.length;
        const isUseful = await readFolder(inside.filter((file) => !endsWith(file, '.zip')), zip.name, async () => readZip(await zip.blob()));
        if (nested.length) total--;
        else {
          found.zips++;
          done++;
          if (!isUseful) problem(zip.name, 'There is no diary entry in this zip file.');
        }
      } catch (error) {
        signal?.throwIfAborted();
        done++;
        problem(zip.name, error.message);
      }
      onProgress({ done, total });
    }
  }
  // Workers can run out of zips while a big one is still being opened, so go round again.
  while (queue.length) await Promise.all(Array.from({ length: AT_ONCE }, work));
  signal?.throwIfAborted();
  found.driveBytes = sample.count ? Math.round(found.outPixels * (sample.bytes / sample.pixels) + found.photoCount * (sample.thumbs / sample.count)) : 0;
  return found;
}

// ---- comparing ----

const textKey = ({ title, content }) => `${title}${content}`.normalize('NFC').replace(/\s+/g, '');
const groupBy = (list, keyOf) => Map.groupBy(list, keyOf);
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

// An entry can be in the backup more than once. The one changed last is the one to use.
function newestVersions(entries, flag) {
  const kept = [];
  let repeats = 0;
  for (const [, versions] of groupBy(entries, (entry) => entry.sourceId)) {
    versions.sort((a, b) => b.updated - a.updated);
    const [newest, ...older] = versions;
    kept.push(newest);
    repeats += older.length;
    if (older.some((other) => other.updated === newest.updated && textKey(other) !== textKey(newest))) {
      flag('versions', newest, 'The backup has two copies saved at the same moment with different text.');
    }
  }
  return { kept, repeats };
}

function matchTxt(entries, skipped, txt, flag) {
  const freeTxt = new Set(txt);
  const freeEntries = new Set(entries);
  const pair = (entry, other) => { freeEntries.delete(entry); freeTxt.delete(other); };
  const pairUp = (isMatch, onPair = () => {}) => {
    const txtByKey = groupBy([...freeTxt], isMatch);
    for (const entry of [...freeEntries]) {
      const key = isMatch(entry);
      const other = key && txtByKey.get(key)?.find((candidate) => freeTxt.has(candidate));
      if (!other) continue;
      pair(entry, other);
      onPair(entry, other);
    }
  };
  // Same date and text first, so entries with equal text on two dates find their own partner.
  pairUp((entry) => `${entry.date} ${textKey(entry)}`);
  pairUp(textKey, (entry, other) => flag('dates_differ', entry, 'The TXT export has this entry on another date.', { otherDate: other.date }));
  const skippedKeys = new Map(skipped.map((entry) => [`${entry.date} ${textKey(entry)}`, entry]));
  for (const other of [...freeTxt]) {
    const entry = skippedKeys.get(`${other.date} ${textKey(other)}`);
    if (!entry) continue;
    freeTxt.delete(other);
    flag('skipped_in_txt', entry, `The backup marks this entry as ${entry.skip === 'draft' ? 'a draft' : 'deleted'}, but it is in the TXT export.`);
  }
  pairUp((entry) => entry.date, (entry) => flag('text_differs', entry, 'The backup and the TXT export have different text for this entry.'));
  return { onlyBackup: [...freeEntries], onlyTxt: [...freeTxt] };
}

// Several rows on one date become one list, so nothing is lost or hidden.
function joinGratitudes(rows) {
  return [...groupBy(rows, (row) => row.date)].map(([date, group]) => ({
    date, items: group.flatMap((row) => row.items), original: group.map((row) => row.original).join('\n\n'), count: group.length, flags: [],
  })).sort(byDate);
}

export function parseDetails(row) {
  try {
    return JSON.parse(row.details || '{}');
  } catch {
    return {};
  }
}

// `rows` is what the diary's Sheet holds now, including earlier imports.
export function compareBackup(found, { today, rows = { entries: [], gratitude: [], log: [] } }) {
  const log = new Map(rows.log.map((row) => [row.item, row]));
  const hereNow = new Map([...rows.entries, ...rows.gratitude].map((row) => [row.id, row]));
  // Something in the log but no longer in the Sheet was deleted or merged on purpose.
  const doneState = (id) => (hereNow.has(id) ? 'here' : log.has(id) ? 'removed' : '');
  for (const entry of found.entries) Object.assign(entry, { flags: [], done: doneState(entryRowId(entry)) });
  const gratitudes = joinGratitudes(found.gratitudes);
  for (const gratitude of gratitudes) gratitude.done = doneState(gratitudeRowId(gratitude.date));

  const flags = [];
  function flag(kind, item, text, more = {}) {
    if (item.done && kind !== 'changed') return; // decided on the Review screen instead
    const { date, title = '' } = item;
    flags.push({ kind, date, title, text, ...more });
    item.flags?.push({ kind, text, ...more });
  }

  const { kept, repeats } = newestVersions(found.entries, flag);
  const entries = kept.filter((entry) => !entry.skip).sort((a, b) => a.writtenAt - b.writtenAt);
  const skipped = kept.filter((entry) => entry.skip).sort(byDate);
  const { onlyBackup, onlyTxt } = found.txt.length && entries.length ? matchTxt(entries, skipped, found.txt, flag) : { onlyBackup: [], onlyTxt: [] };
  onlyBackup.forEach((entry) => flag('only_backup', entry, 'This entry is in the backup but not in the TXT export.'));
  onlyTxt.forEach((entry) => flag('only_txt', entry, 'This entry is in the TXT export but not in the backup.'));

  // What each date holds once everything is in: new entries, plus rows where they are now.
  const pending = entries.filter((entry) => !entry.done);
  const isImported = (row) => row.source === 'import';
  const importedRows = rows.entries.filter(isImported).map((row) => ({ ...row, done: 'here', created: Date.parse(row.created_at) }));
  const perDate = groupBy([...pending, ...importedRows], (entry) => entry.date);
  const appDates = new Set(rows.entries.filter((row) => !isImported(row)).map((row) => row.date));
  const taken = new Set([...perDate.keys(), ...onlyTxt.map((entry) => entry.date), ...appDates]);
  const isFree = (date) => !taken.has(date) && date <= today;
  const isDoubled = (date) => (perDate.get(date)?.length ?? 0) > 1;

  // On a trip further west, an evening is already the next day in Malaysia, so every entry lands
  // one day late. That shows as an empty day, then early-morning entries, up to a day with two.
  const suggested = new Set();
  const shifted = new Set();
  const isEarly = (entry) => Number(entry?.time?.slice(0, 2)) < 7;
  for (const date of perDate.keys()) {
    const gap = addDays(date, -1);
    if (!isFree(gap)) continue;
    const run = [];
    for (let day = date; ; day = addDays(day, 1)) {
      const group = (perDate.get(day) ?? []).toSorted((a, b) => (a.writtenAt ?? 0) - (b.writtenAt ?? 0));
      if (!isEarly(group[0]) || group.some((entry) => entry.done) || appDates.has(day)) break;
      run.push(group[0]);
      if (group.length === 1) continue;
      run.forEach((entry) => {
        shifted.add(entry);
        flag('shifted', entry, `Written at ${entry.time} Malaysia time.`, { suggest: addDays(entry.date, -1) });
      });
      suggested.add(gap);
      break;
    }
  }

  // Two entries on one day usually means the day before or after was skipped.
  const all = new Set([...taken]);
  for (const [date, group] of [...perDate].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (appDates.has(date)) group.forEach((entry) => flag('in_app', entry, 'You have already written on this date in this app.'));
    if (group.length < 2 || (group.length === 2 && group.some((entry) => shifted.has(entry)))) continue;
    const [before, after] = [addDays(date, -1), addDays(date, 1)];
    const canUse = (day) => isFree(day) && !suggested.has(day);
    let isSolved = false; // one move is enough when there are only two
    group.sort((a, b) => (a.created ?? a.writtenAt) - (b.created ?? b.writtenAt));
    group.forEach((entry, i) => {
      let suggest;
      if (i === 0 && canUse(before)) suggest = before;
      else if (i === group.length - 1 && !isSolved && canUse(after)) suggest = after;
      if (entry.done) suggest = undefined; // already imported, so this one stays
      if (suggest) suggested.add(suggest);
      if (suggest && group.length === 2) isSolved = true;
      flag('doubled', entry, `Entry ${i + 1} of ${group.length} on this date.`, { suggest, time: entry.time });
    });
  }

  for (const entry of entries) {
    const before = log.get(entryRowId(entry));
    if (before && entry.updated > (parseDetails(before).updated ?? Infinity)) flag('changed', entry, 'This entry was changed in the old app after it was imported.');
    const missing = entry.photos.filter((photo) => photo.problem);
    missing.forEach((photo) => flag('photos', entry, `The photo ${photo.name} ${photo.problem}.`));
    if (entry.unusedPhotos.length) flag('photos', entry, `The entry does not use these files in its photo folder: ${entry.unusedPhotos.join(', ')}.`);
    if (entry.extras.length) flag('extras', entry, `This entry also has ${entry.extras.join(', ')}.`);
    if (entry.title.includes('\n')) flag('title_break', entry, 'The title has more than one line.');
    if (Math.max(entry.title.length, entry.content.length) > MAX_CELL) flag('too_long', entry, 'The text is longer than Google Sheets allows in one cell.');

    const hour = Number(entry.time.slice(0, 2));
    const neighbour = hour >= 22 ? addDays(entry.date, 1) : hour < 7 ? addDays(entry.date, -1) : null;
    if (!shifted.has(entry) && neighbour && (isFree(neighbour) || isDoubled(neighbour) || isDoubled(entry.date))) {
      flag('overseas', entry, `Written at ${entry.time} Malaysia time.`, { suggest: neighbour });
    }
    if (Number.isFinite(entry.created) && Math.abs(entry.created - entry.writtenAt) > 3 * DAY_MS) {
      flag('late', entry, 'Created on another date in the old app.', { otherDate: malaysiaTime(entry.created)?.date });
    }
  }

  const appGratitudes = new Set(rows.gratitude.filter((row) => !isImported(row) && !HIDDEN.has(row.review_status)).map((row) => row.date));
  for (const gratitude of gratitudes) {
    if (gratitude.count > 1) flag('gratitude_doubled', gratitude, `The gratitude export has ${gratitude.count} rows for this date.`);
    if (appGratitudes.has(gratitude.date)) flag('gratitude_in_app', gratitude, 'You have already written gratitudes on this date in this app.');
    const row = hereNow.get(gratitudeRowId(gratitude.date));
    if (row && row.original_text !== gratitude.original) flag('changed', gratitude, 'This gratitude list was changed in the old app after it was imported.');
  }

  // Runs of days with nothing written, apart from those already suggested above.
  const gaps = [];
  const dates = [...all].sort();
  const missingPerYear = new Map();
  for (let i = 1; i < dates.length; i++) {
    for (let date = addDays(dates[i - 1], 1); date < dates[i]; date = addDays(date, 1)) {
      missingPerYear.set(date.slice(0, 4), (missingPerYear.get(date.slice(0, 4)) ?? 0) + 1);
      if (suggested.has(date)) continue;
      if (gaps.at(-1) && addDays(gaps.at(-1).to, 1) === date) gaps.at(-1).to = date;
      else gaps.push({ from: date, to: date });
    }
  }

  const yearOf = (item) => item.date.slice(0, 4);
  const years = [...new Set([...entries, ...found.txt, ...found.gratitudes].map(yearOf))].sort().reverse().map((year) => {
    const inYear = (list) => list.filter((item) => yearOf(item) === year);
    return {
      year, entries: inYear(entries).length, txt: inYear(found.txt).length,
      photos: inYear(entries).reduce((sum, entry) => sum + entry.photos.length, 0),
      gratitudes: new Set(inYear(found.gratitudes).map((row) => row.date)).size, missing: missingPerYear.get(year) ?? 0,
    };
  });

  const moods = [...groupBy(entries.filter((entry) => entry.oldMood), (entry) => entry.oldMood)].map(([code, group]) => ({
    code, becomes: group[0].mood === code ? '' : group[0].mood, count: group.length, dates: [...new Set([group.at(-1), group[group.length >> 1], group[0]].map((entry) => entry.date))],
  })).sort((a, b) => b.count - a.count);

  return {
    entries, gratitudes, years, moods, gaps, flags: flags.sort(byDate), repeats,
    skipped: skipped.map(({ date, title, skip }) => ({ date, title, skip })),
    problems: found.problems, unknown: found.unknown, zips: found.zips,
    counts: { entries: entries.length, txt: found.txt.length, gratitudes: gratitudes.length, imported: entries.filter((entry) => entry.done).length, noMood: entries.filter((entry) => !entry.oldMood).length },
    photos: { count: found.photoCount, bytes: found.photoBytes, driveBytes: found.driveBytes },
    // Many entries only in the TXT most likely means Dropbox hasn't finished.
    looksUnfinished: onlyTxt.length > 5 && onlyTxt.length > found.txt.length / 10,
  };
}
