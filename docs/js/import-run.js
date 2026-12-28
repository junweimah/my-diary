// Brings a checked backup into Google. Photos go up first, then the entries that use
// them together with their import log lines, in one request that either works or doesn't.
// Row IDs come from the old app, so repeating any step can't make a second copy.
import { AuthError } from './google-auth.js';
import { ApiError, OfflineError } from './google-api.js';
import { entryRow, entryRowId, gratitudeRow } from './import-rows.js';
import { makeStamp } from './journal.js';

const AT_ONCE = 3;
const MAX_ROWS = 50;
const MAX_PHOTOS = 12;
const GRATITUDES_AT_ONCE = 100;
const WAITS_S = [10, 30, 60, 60, 60];
const TRIAL_SIZE = 10;

export class FilesGoneError extends Error {
  constructor() {
    super('The backup files can no longer be read. Choose them again and run the check. What is already imported stays.');
    this.name = 'FilesGoneError';
  }
}

export const canImport = (entry) => !entry.done && !entry.flags.some(({ kind }) => kind === 'too_long');

// A small mix: the most photos, one of each kind of flag, then the newest.
export function pickTrial(entries) {
  const left = entries.filter(canImport).toReversed();
  const picked = new Set();
  // Whole dates are picked, so two entries on one day arrive together.
  const pick = (entry) => entry && left.filter(({ date }) => date === entry.date).forEach((other) => picked.add(other));
  pick(left.reduce((best, entry) => (entry.photos.length > (best?.photos.length ?? 1) ? entry : best), null));
  for (const kind of new Set(left.flatMap(({ flags }) => flags.map((flag) => flag.kind)))) {
    if (picked.size < TRIAL_SIZE - 2) pick(left.find(({ flags }) => flags.some((flag) => flag.kind === kind)));
  }
  for (const entry of left) if (picked.size < TRIAL_SIZE) pick(entry);
  return left.filter((entry) => picked.has(entry));
}

export function createImporter({
  journal, cloud, vault, preparePhoto, onChange = () => {}, now = () => new Date(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  let state = { status: 'idle', step: '', done: 0, total: 0, photos: 0, message: '', reason: '' };
  let run = null; // { id, startedAt, queue, waiting }
  let isPausing = false;
  let saving = null;
  let photoIds = {}; // chosen before uploading and remembered, so a retry reuses them
  let writes = Promise.resolve();

  const set = (changes) => { state = { ...state, ...changes }; onChange(); };
  const rememberIds = () => {
    const copy = structuredClone(photoIds);
    writes = writes.catch(() => {}).then(() => vault.saveImport(copy));
    return writes;
  };

  // Google limits how fast requests may come, and connections drop. Wait, then go on.
  async function patiently(action) {
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await action();
        if (attempt) set({ message: '' });
        return result;
      } catch (error) {
        const canWait = error instanceof OfflineError || (error instanceof ApiError && (error.isRateLimit || error.status >= 500));
        if (!canWait || isPausing || attempt === WAITS_S.length) throw error;
        set({ message: error instanceof OfflineError ? 'The connection dropped. Trying again soon.' : 'Google asked to slow down. Waiting a moment.' });
        await sleep(WAITS_S[attempt] * 1000);
      }
    }
  }

  async function uploadPhotos(entry, flags) {
    const wanted = entry.photos.filter((photo) => !photo.problem);
    if (!wanted.length) return [];
    const rowId = entryRowId(entry);
    if (photoIds[rowId]?.length !== wanted.length * 2) {
      photoIds[rowId] = await patiently(() => cloud.newFileIds(wanted.length * 2));
      await rememberIds();
    }
    let files;
    try {
      files = await entry.openFiles();
    } catch {
      throw new FilesGoneError();
    }
    const saved = [];
    for (const [i, photo] of wanted.entries()) {
      const [id, thumb] = photoIds[rowId].slice(i * 2);
      let original;
      try {
        original = await files.find((file) => file.name === photo.path).blob();
      } catch {
        throw new FilesGoneError();
      }
      let ready;
      try {
        ready = await preparePhoto(original);
      } catch {
        flags.push({ kind: 'photos', text: `The photo ${photo.name} can't be opened.` });
        continue;
      }
      await patiently(() => cloud.savePhoto({ id, thumbId: thumb, date: entry.date, blob: ready.blob, thumb: ready.thumb }));
      saved.push({ id, thumb, w: ready.w, h: ready.h });
    }
    return saved;
  }

  const logRow = (item, details) => ({
    tab: 'ImportLog', before: null,
    after: { run_id: run.id, started_at: run.startedAt, step: state.step, item, result: 'imported', details: JSON.stringify(details) },
  });

  async function prepare({ entry, gratitudes }) {
    if (gratitudes) {
      return {
        count: gratitudes.length, photos: 0,
        changes: gratitudes.flatMap((gratitude) => {
          const after = gratitudeRow(gratitude, makeStamp(now().getTime()));
          return [{ tab: 'Gratitude', before: null, after }, logRow(after.id, { stamp: after.updated_at })];
        }),
      };
    }
    const flags = [...entry.flags];
    const photos = await uploadPhotos(entry, flags);
    const after = entryRow(entry, photos, flags, makeStamp(now().getTime()));
    return {
      count: 1, photos: photos.length,
      changes: [{ tab: 'Entries', before: null, after }, logRow(after.id, { updated: entry.updated, stamp: after.updated_at, photos: photos.length })],
    };
  }

  function saveWaiting() {
    saving ??= (async () => {
      const batch = run.waiting.splice(0);
      if (!batch.length) return;
      try {
        await patiently(() => journal.change(batch.flatMap(({ changes }) => changes)));
      } catch (error) {
        run.waiting.unshift(...batch);
        throw error;
      }
      batch.forEach(({ changes }) => changes.forEach(({ after }) => { delete photoIds[after.id]; }));
      await rememberIds();
      const sum = (name) => batch.reduce((total, part) => total + part[name], 0);
      set({ done: state.done + sum('count'), photos: state.photos + sum('photos') });
    })().finally(() => { saving = null; });
    return saving;
  }

  async function work() {
    set({ status: 'running', message: '', reason: '' });
    isPausing = false;
    let failure = null;
    const worker = async () => {
      while (run.queue.length && !isPausing && !failure) {
        const item = run.queue.shift();
        try {
          run.waiting.push(await prepare(item));
        } catch (error) {
          run.queue.unshift(item);
          failure ??= error;
          return;
        }
        const sum = (name) => run.waiting.reduce((total, part) => total + part[name], 0);
        if (sum('count') >= MAX_ROWS || sum('photos') >= MAX_PHOTOS) await saveWaiting().catch((error) => { failure ??= error; });
      }
    };
    try {
      await journal.sync();
      const { state: connection, message } = journal.connection;
      if (connection !== 'ok') throw connection === 'signed_out' ? new AuthError('expired') : connection === 'offline' ? new OfflineError() : new Error(message);
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
      while (saving) await saving;
      if (failure) throw failure;
      await saveWaiting();
      if (run.queue.length) return set({ status: 'paused', reason: 'asked' });
      set({ status: 'done' });
      run = null;
      await journal.sync();
    } catch (error) {
      set({
        status: 'paused', message: error instanceof AuthError ? 'Your Google sign-in has expired.' : error instanceof OfflineError ? 'Google can\'t be reached. Check your internet connection.' : error.message,
        reason: error instanceof AuthError ? 'signed_out' : error instanceof FilesGoneError ? 'files' : 'error',
      });
    }
  }

  return {
    get state() { return state; },
    get isRunning() { return state.status === 'running'; },

    async start(step, { entries, gratitudes }) {
      if (state.status === 'running' || state.status === 'paused') return;
      photoIds = (await vault.loadImport()) ?? {};
      const queue = entries.filter(canImport).map((entry) => ({ entry }));
      const lists = gratitudes.filter((gratitude) => !gratitude.done);
      for (let i = 0; i < lists.length; i += GRATITUDES_AT_ONCE) queue.push({ gratitudes: lists.slice(i, i + GRATITUDES_AT_ONCE) });
      run = { id: crypto.randomUUID(), startedAt: now().toISOString(), queue, waiting: [] };
      state = { ...state, step, done: 0, photos: 0, total: queue.reduce((sum, item) => sum + (item.gratitudes?.length ?? 1), 0) };
      await work();
    },
    pause() { isPausing = true; set({ message: 'Pausing after the current photos…' }); },
    resume: () => (state.status === 'paused' && run ? work() : undefined),
    // Forgets the rest of a paused import. What is already imported stays.
    end() {
      if (state.status === 'running') return;
      run = null;
      set({ status: 'idle', message: '', reason: '' });
    },

    trialRows() {
      const { entries, gratitude, log } = journal.rows;
      const isTrial = new Set(log.filter((row) => row.step === 'trial').map((row) => row.item));
      return {
        entries: entries.filter((row) => isTrial.has(row.id)), gratitude: gratitude.filter((row) => isTrial.has(row.id)),
        log: log.filter((row) => row.step === 'trial'), hasFullImport: log.some((row) => row.step === 'full'),
      };
    },
    // Takes the trial's rows and log lines out together, then puts its photos in Drive's trash.
    async removeTrial() {
      const { entries, gratitude, log } = this.trialRows();
      const gone = (tab, rows) => rows.map((before) => ({ tab, before, after: null }));
      const photosOf = (row) => JSON.parse(row.photo_ids || '[]').flatMap(({ id, thumb }) => [id, thumb]).filter(Boolean);
      const result = await journal.change([...gone('Entries', entries), ...gone('Gratitude', gratitude), ...gone('ImportLog', log)]);
      if (result.status !== 'saved') throw new Error('Something changed on another device meanwhile. Nothing was removed. Try again.');
      const inUse = new Set(journal.rows.entries.flatMap(photosOf));
      for (const id of entries.flatMap(photosOf)) if (!inUse.has(id)) await patiently(() => cloud.trashPhoto(id));
      set({ status: 'idle', step: '', message: '' });
    },
  };
}

