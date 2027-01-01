// Puts the whole diary in one zip: JSON, CSV and photos. It can pause and go on,
// because a big diary may take longer than one Google sign-in lasts.
import { today } from './dates.js';
import { createZip } from './export-zip.js';
import { AuthError } from './google-auth.js';
import { ApiError } from './google-api.js';
import { HIDDEN } from './import-rows.js';
import { parseMoods } from './journal.js';

const WORKERS = 3;
const EXTENSIONS = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif' };
const parse = (text) => JSON.parse(text || '[]');

const csvCell = (value) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
// The mark at the start tells Excel the file is UTF-8, so emoji and accents survive.
export const toCsv = (rows) => `\ufeff${rows.map((row) => row.map((value) => csvCell(String(value ?? ''))).join(',')).join('\r\n')}\r\n`;

const README = `My Diary export

diary.json   Everything: entries, gratitudes and moods.
diary.csv    One row for each diary entry. Opens in Excel or Google Sheets.
gratitude.csv  One row for each day's gratitude list.
photos/      Photos by year, named by date. diary.json and diary.csv say which entry each one belongs to.

These files are not encrypted. Anyone who has them can read your diary, so keep them somewhere private.
`;

export function createExporter({ journal, vault, cloud, moodOf, onChange = () => {}, now = () => new Date() }) {
  const state = { status: 'idle', done: 0, total: 0, message: '', reason: '', result: null };
  let job = null;

  const set = (changes) => { Object.assign(state, changes); onChange(); };

  async function loadPhoto(photo) {
    try {
      // Not kept on the device: a whole diary of photos would push out everything else.
      return await vault.loadPhoto(photo.id) ?? await cloud.downloadPhoto(photo.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }

  async function run(current) {
    set({ status: 'running', message: '', reason: '' });
    let failure = null;
    async function worker() {
      while (!failure && job === current && state.status === 'running') {
        const photo = current.waiting.shift();
        if (!photo) return;
        try {
          const blob = await loadPhoto(photo);
          if (job !== current) return;
          if (blob) {
            photo.path = `${photo.name}.${EXTENSIONS[blob.type] ?? 'webp'}`;
            await current.zip.add(photo.path, blob);
          } else current.missing.push(photo.date);
          if (job === current) set({ done: state.done + 1 });
        } catch (error) {
          current.waiting.unshift(photo);
          failure ??= error;
        }
      }
    }
    await Promise.all(Array.from({ length: WORKERS }, worker));
    if (job !== current) return;
    if (failure) return set({ status: 'paused', reason: failure instanceof AuthError ? 'signed_out' : 'error', message: failure.message });
    await finish(current);
  }

  async function finish({ zip, rows, photos, missing, withPhotos }) {
    const paths = (row) => photos.get(row.id).map(({ path }) => path).filter(Boolean);
    const moods = (row) => parseMoods(row.mood_id).map((id) => moodOf(id).label);
    const hidden = (row) => HIDDEN.has(row.review_status);
    const data = {
      about: 'My Diary export', version: 1, exported_at: now().toISOString(), has_photos: withPhotos,
      entries: rows.entries.map(({ photo_ids: ignored, ...row }) => ({ ...row, starred: row.starred === 'yes', first_times: parse(row.first_times), moods: moods(row), photos: paths(row) })),
      gratitudes: rows.gratitude.map((row) => ({ ...row, items: parse(row.items) })),
      moods: rows.moods,
    };
    const text = (content, type) => new Blob([content], { type });
    await zip.add('diary.json', text(JSON.stringify(data, null, 2), 'application/json'));
    await zip.add('diary.csv', text(toCsv([
      ['date', 'title', 'content', 'moods', 'photos', 'favourite', 'first_times', 'created_at', 'updated_at'],
      ...rows.entries.map((row) => [row.date, row.title, row.content, moods(row).join(', '), paths(row).join('; '), row.starred, parse(row.first_times).join('\n'), row.created_at, row.updated_at]),
    ]), 'text/csv'));
    await zip.add('gratitude.csv', text(toCsv([
      ['date', 'gratitudes', 'original_text'],
      ...rows.gratitude.filter((row) => !hidden(row)).map((row) => [row.date, parse(row.items).join('\n'), row.original_text]),
    ]), 'text/csv'));
    await zip.add('read me.txt', text(README, 'text/plain'));
    const blob = zip.finish();
    job = null;
    set({
      status: 'done',
      result: { blob, name: `my-diary-${today(now())}.zip`, entries: rows.entries.length, gratitudes: rows.gratitude.filter((row) => !hidden(row)).length, missing: missing.sort() },
    });
  }

  const guard = (work) => work.catch((error) => { job = null; set({ status: 'idle', message: error.message }); });

  return {
    state,
    get isRunning() { return state.status === 'running'; },
    async start({ withPhotos = true } = {}) {
      if (job) return;
      const current = { withPhotos, missing: [], waiting: [], photos: new Map(), zip: createZip({ now: now() }) };
      job = current;
      set({ status: 'running', done: 0, total: 0, message: '', reason: '', result: null });
      await guard((async () => {
        await journal.sync(); // the export must hold the newest version
        if (job !== current) return;
        if (journal.connection.state !== 'ok') throw new Error('Connect to Google first, then try again.');
        const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
        const { entries, gratitude } = journal.rows;
        current.rows = { entries: entries.toSorted(byDate), gratitude: gratitude.toSorted(byDate), moods: journal.moods };
        const perDate = new Map();
        for (const row of current.rows.entries) {
          current.photos.set(row.id, parse(row.photo_ids).map((photo) => {
            const number = (perDate.get(row.date) ?? 0) + 1;
            perDate.set(row.date, number);
            return { id: photo.id, date: row.date, name: `photos/${row.date.slice(0, 4)}/${row.date} ${number}`, path: '' };
          }));
        }
        if (withPhotos) current.waiting = [...current.photos.values()].flat();
        set({ total: current.waiting.length });
        await run(current);
      })());
    },
    resume: () => (job && state.status === 'paused' ? guard(run(job)) : undefined),
    cancel() {
      job = null;
      set({ status: 'idle', done: 0, total: 0, message: '', reason: '', result: null });
    },
  };
}
