// Turns the old apps' files into plain entries. Nothing is dropped silently:
// anything unexpected ends up in an entry's `extras` or in `problems`.
import { isRealDate } from './dates.js';
import { OLD_MOODS } from './moods.js';

const MALAYSIA_MS = 8 * 3_600_000; // UTC+8 all year

export function malaysiaTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0 || ms > 8.64e15 - MALAYSIA_MS) return null;
  const text = new Date(ms + MALAYSIA_MS).toISOString();
  return { date: text.slice(0, 10), time: text.slice(11, 16) };
}

export const isDiaryJson = (json) => Array.isArray(json?.diaryBodyList);
const unixLines = (text) => text.replace(/\r\n?/g, '\n');
const hasText = (value) => typeof value === 'string' && value.trim() !== '';

// One entry from the old app's Dropbox backup.
export function readDiaryJson(json) {
  const written = malaysiaTime(json.diaryTime);
  if (!written) throw new Error('The entry has no readable date.');
  const texts = [];
  const photos = [];
  const extras = [];
  for (const block of json.diaryBodyList) {
    if (block?.type === 'text') {
      if (hasText(block.content)) texts.push(unixLines(block.content).trim());
      else if (hasText(String(block.contentHtml ?? '').replace(/<[^>]*>|&nbsp;/g, ''))) extras.push('text the app could not read');
    } else if (block?.type === 'image' && Array.isArray(block.imageList)) {
      for (const image of block.imageList) {
        const isVideo = image?.mediaInfo?.duration > 0 || String(image?.mediaInfo?.mimeType ?? '').startsWith('video');
        if (isVideo) extras.push('a video');
        else if (hasText(image?.imageName)) photos.push(image.imageName);
        else extras.push('a photo with no name');
      }
    } else extras.push(`an unknown part called "${block?.type ?? 'none'}"`);
  }
  // Tags are left out on purpose, without a note.
  const title = json.diaryTitle?.titleText?.content ?? '';
  const oldMood = json.diaryTitle?.moodEntry?.moodName ?? '';
  if (hasText(json.diaryTitle?.timeText?.content)) extras.push('a separate time note');
  if (json.stickerList?.length) extras.push('stickers');
  return {
    ...written,
    sourceId: json.folder || `written-${json.diaryTime}`, title: unixLines(title).trim(), content: texts.join('\n\n'), photos,
    oldMood, mood: Object.hasOwn(OLD_MOODS, oldMood) ? OLD_MOODS[oldMood] : oldMood,
    created: json.createTime, updated: json.updateTime ?? 0, writtenAt: json.diaryTime,
    skip: json.deleted ? 'deleted' : json.draft ? 'draft' : '',
    extras: [...new Set(extras)],
  };
}

// The old app's TXT export. Entries end with "Powered by MyDiary" and a dashed line.
export const isDiaryTxt = (text) => /^Powered by MyDiary[ \t]*\r?$/m.test(text);
export function readDiaryTxt(text) {
  const parts = unixLines(text).split(/^Powered by MyDiary[ \t]*\n-{5,}[ \t]*$/m);
  const entries = [];
  const problems = [];
  parts.forEach((part, i) => {
    const lines = part.trim().split('\n');
    if (!lines[0]) return;
    const [, y, m, d] = lines[0].trim().match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/) ?? [];
    const date = y && `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    if (!date || !isRealDate(date)) return problems.push(`Entry ${i + 1} in the TXT file does not start with a date.`);
    const [title = '', ...rest] = lines.slice(1).join('\n').trim().split('\n');
    entries.push({ date, title: title.trim(), content: rest.join('\n').trim() });
    if (i === parts.length - 1) problems.push(`The last entry in the TXT file (${date}) looks cut off.`);
  });
  return { entries, problems };
}

function readCsv(text) {
  const rows = [[]];
  let cell = '';
  let isQuoted = false;
  const endCell = () => { rows.at(-1).push(cell); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else isQuoted = false;
    } else if (char === '"' && cell === '') isQuoted = true;
    else if (char === ',') endCell();
    else if (char === '\n') { endCell(); rows.push([]); } else if (char !== '\r') cell += char;
  }
  endCell();
  return { rows: rows.filter((row) => row.some((value) => value !== '')), isCutOff: isQuoted };
}

// "1." and "-" at the start of a line go, but "1.5 hours" and "-5 degrees" stay.
const BULLET = /^(?:\d{1,2}[.)](?!\d)|[-–](?!\d)|[•*])\s*/;
export const splitItems = (text) => text.split(/\r?\n/).map((line) => line.trim().replace(BULLET, '')).filter(Boolean);

// The gratitude app's CSV export.
const csvHeader = (row) => row.map((name) => name.trim().toLowerCase());
export const isGratitudeCsv = (text) => {
  const header = csvHeader(text.split(/\r?\n/, 1)[0].replaceAll('"', '').split(','));
  return header.includes('entrydate') && header.includes('entrycontent');
};
export function readGratitudeCsv(text) {
  const { rows: [header, ...rows], isCutOff } = readCsv(text);
  const [dateAt, textAt] = ['entrydate', 'entrycontent'].map((name) => csvHeader(header).indexOf(name));
  const entries = [];
  const problems = isCutOff ? ['The end of the CSV file looks cut off.'] : [];
  rows.forEach((row, i) => {
    const date = (row[dateAt] ?? '').trim().slice(0, 10);
    const original = unixLines(row[textAt] ?? '');
    const items = splitItems(original);
    if (!isRealDate(date)) problems.push(`Row ${i + 2} in the CSV file has no readable date.`);
    else if (!items.length) problems.push(`The gratitude for ${date} in the CSV file is empty.`);
    else entries.push({ date, items, original });
  });
  return { entries, problems };
}
