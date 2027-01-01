// The diary itself: what is in the Sheet, what is still on this device, and
// how the two are brought together. No screen code in here.
import { AuthError } from './google-auth.js';
import { ApiError, OfflineError } from './google-api.js';
import { MissingSheetError } from './cloud.js';
import { longDate } from './dates.js';
import { HIDDEN } from './import-rows.js';

const MAX_CELL = 50_000;
const SAVE_DELAY_MS = 400;
const PARTS = {
  entry: { tab: 'Entries', idField: 'entryId', list: 'entries', name: 'diary entry' },
  gratitude: { tab: 'Gratitude', idField: 'gratitudeId', list: 'gratitude', name: 'gratitude list' },
};

const parseList = (text) => {
  try {
    const value = JSON.parse(text || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};
const cleanItems = (items) => items.map((item) => item.trim()).filter(Boolean);
const photoIds = (photos) => photos.flatMap((photo) => [photo.id, photo.thumb]).filter(Boolean);

// A day can have several moods. The mood_id cell holds them separated by commas,
// in the order they were chosen.
export const parseMoods = (cell) => (cell ?? '').split(',').map((id) => id.trim()).filter(Boolean);

export const parseFirsts = (row) => parseList(row?.first_times).map(String);

const entryFields = (row) => ({
  moods: parseMoods(row?.mood_id), title: row?.title ?? '', content: row?.content ?? '', photos: parseList(row?.photo_ids),
  starred: row?.starred === 'yes', firsts: parseFirsts(row),
});
const gratitudeFields = (row) => ({ items: parseList(row?.items).map(String) });
const fieldsOf = { entry: entryFields, gratitude: gratitudeFields };

export const hasDiary = (day) => Boolean(day.moods.length || day.title.trim() || day.content.trim() || day.photos.length || cleanItems(day.firsts).length);
export const isEmpty = (day) => !hasDiary(day) && !cleanItems(day.items).length;

function buildRow(part, day, base, id, stamp) {
  const shared = { ...(base ?? { id, created_at: stamp, source: 'app', review_status: '', review_note: '' }), date: day.date, updated_at: stamp };
  if (part === 'gratitude') return { original_text: '', ...shared, items: JSON.stringify(cleanItems(day.items)) };
  return {
    source_id: '', ...shared,
    mood_id: day.moods.join(','), title: day.title.trim(), content: day.content,
    photo_ids: JSON.stringify(day.photos.map(({ id: photo, thumb, w, h }) => ({ id: photo, thumb, w, h }))),
    starred: day.starred ? 'yes' : '', first_times: JSON.stringify(cleanItems(day.firsts)),
  };
}

function needsSaving(part, day, base) {
  // A star on a day that only has gratitudes needs a diary row to be kept in.
  if (!base) return part === 'entry' ? hasDiary(day) || (day.starred && !isEmpty(day)) : cleanItems(day.items).length > 0;
  if (base.date !== day.date) return true;
  if (part === 'gratitude') return JSON.stringify(cleanItems(day.items)) !== JSON.stringify(gratitudeFields(base).items);
  const old = entryFields(base);
  return old.starred !== day.starred || JSON.stringify(old.firsts) !== JSON.stringify(cleanItems(day.firsts))
    || old.moods.join() !== day.moods.join() || old.title !== day.title.trim() || old.content !== day.content
    || day.photos.some((photo) => photo.local) || photoIds(old.photos).join() !== photoIds(day.photos).join();
}

// updated_at stamps tell one save from another, on this device and others. Each is
// newer than `after`, the row it replaces, and random microseconds keep two devices
// that save in the same instant from sharing one.
export function makeStamp(ms, after = 0) {
  const time = new Date(Math.max(ms, after + 1)).toISOString();
  const micros = String(crypto.getRandomValues(new Uint16Array(1))[0] % 1000).padStart(3, '0');
  return time.replace('Z', `${micros}Z`);
}

export function createJournal({
  vault, cloud, hasToken, onChange = () => {}, now = () => new Date(), newId = () => crypto.randomUUID(),
}) {
  let data = null; // the last copy of the Sheet; null until first loaded on this device
  let connection = { state: 'signed_out' };
  let connected = false;
  let running = null;
  let runAgain = false;
  let changing = null;
  let savingKey = null;
  let openKey = null;
  const docs = new Map(); // days being written or waiting to sync, plus the one on screen
  const timers = new Map();
  let writes = Promise.resolve();

  const newStamp = (doc) => makeStamp(now().getTime(), Math.max(
    ...[doc.stamp, doc.base.entry?.updated_at, doc.base.gratitude?.updated_at].map((stamp) => Date.parse(stamp) || 0),
  ));

  const setConnection = (state, message = '') => {
    connection = { state, message };
    onChange();
  };

  // ---- keeping drafts on the device ----

  function persist(doc) {
    clearTimeout(timers.get(doc.key));
    timers.delete(doc.key);
    // One write at a time, so an older version can never land after a newer one.
    writes = writes.catch(() => {}).then(() => {
      const nothingToKeep = !docs.has(doc.key) || doc.status === 'clean' || (isEmpty(doc) && !hasBase(doc) && !doc.tried.length);
      return nothingToKeep ? vault.deleteDoc(doc.key) : vault.saveDoc(doc);
    });
    return writes;
  }
  function persistSoon(doc) {
    clearTimeout(timers.get(doc.key));
    timers.set(doc.key, setTimeout(() => persist(doc), SAVE_DELAY_MS));
  }
  const flush = () => {
    for (const key of [...timers.keys()]) if (docs.has(key)) persist(docs.get(key));
    return writes;
  };

  // ---- finding and opening days ----

  const hasBase = (doc) => Boolean(doc.base.entry || doc.base.gratitude);
  const docFor = (date, entryId) => [...docs.values()].find((doc) => (entryId ? doc.entryId === entryId : doc.date === date));

  // Rows that no open or waiting day is already in charge of.
  function freeRows(list) {
    const { idField } = Object.values(PARTS).find((part) => part.list === list);
    const owned = new Set([...docs.values()].map((doc) => doc[idField]));
    return (data?.[list] ?? []).filter((row) => !owned.has(row.id) && !HIDDEN.has(row.review_status));
  }

  function rowsFor(date, entryId) {
    const entries = freeRows('entries').filter((row) => row.date === date);
    const entry = entryId ? entries.find((row) => row.id === entryId) : entries[0];
    // If a date has several entries, its gratitude list goes with the first.
    const gratitude = !entry || entry === entries[0] ? freeRows('gratitude').find((row) => row.date === date) : null;
    return { entry: entry ?? null, gratitude: gratitude ?? null };
  }

  function open(date, entryId) {
    let doc = docFor(date, entryId);
    if (!doc) {
      const base = rowsFor(date, entryId);
      doc = {
        key: newId(), date, status: 'clean', rev: 0, stamp: '', problem: '', deleting: false,
        entryId: base.entry?.id ?? newId(), gratitudeId: base.gratitude?.id ?? newId(),
        base, tried: [], conflict: {}, trash: [],
        ...entryFields(base.entry), ...gratitudeFields(base.gratitude),
      };
      docs.set(doc.key, doc);
    }
    openKey = doc.key;
    return doc;
  }

  function close(doc) {
    if (openKey === doc.key) openKey = null;
    const isUnchanged = !doc.tried.length && !Object.keys(PARTS).some((part) => needsSaving(part, doc, doc.base[part]));
    if (doc.status !== 'clean' && !(doc.status === 'draft' && isUnchanged)) return persist(doc);
    docs.delete(doc.key);
    return persist(doc);
  }

  function statusOf(doc) {
    const isConnected = connection.state === 'syncing' || (connection.state === 'ok' && hasToken());
    if (savingKey === doc.key || (doc.status === 'queued' && isConnected)) return 'saving';
    if (doc.status === 'clean') return hasBase(doc) ? 'saved' : 'new';
    if (doc.status === 'queued' || doc.status === 'delete') return 'not_synced';
    return doc.status; // draft, conflict or problem
  }

  // Everything to show in the list, newest first.
  function listDays() {
    const days = [];
    const seen = new Set();
    const waiting = [...docs.values()].filter((doc) => doc.status !== 'delete' && (!isEmpty(doc) || hasBase(doc) || doc.status === 'conflict'));
    const gratitudeByDate = new Map(freeRows('gratitude').map((row) => [row.date, row]));
    for (const row of freeRows('entries')) {
      const gratitude = seen.has(row.date) ? null : gratitudeByDate.get(row.date);
      seen.add(row.date);
      days.push({ date: row.date, entryId: row.id, status: 'saved', ...entryFields(row), ...gratitudeFields(gratitude), original: gratitude?.original_text ?? '' });
    }
    for (const [date, row] of gratitudeByDate) {
      if (!seen.has(date)) days.push({ date, status: 'saved', ...entryFields(null), ...gratitudeFields(row), original: row.original_text });
    }
    for (const doc of waiting) {
      days.push({ ...entryFields(null), date: doc.date, entryId: doc.entryId, status: statusOf(doc), moods: doc.moods, title: doc.title, content: doc.content, photos: doc.photos, starred: doc.starred, firsts: doc.firsts, items: doc.items });
    }
    return days.map((day) => ({ ...day, items: cleanItems(day.items), firsts: cleanItems(day.firsts) }))
      .filter((day) => !isEmpty(day) || day.status !== 'saved')
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  const isTaken = (date) => {
    const other = [...docs.values()].some((doc) => doc.date === date && doc.key !== openKey && doc.status !== 'delete' && (!isEmpty(doc) || hasBase(doc)));
    return other || freeRows('entries').some((row) => row.date === date) || freeRows('gratitude').some((row) => row.date === date);
  };

  // ---- writing ----

  function edit(doc, changes) {
    Object.assign(doc, changes);
    doc.rev++;
    if (doc.status !== 'conflict') doc.status = 'draft';
    doc.problem = '';
    persistSoon(doc);
    onChange();
  }

  // Returns false if the date already has something on it.
  function moveTo(doc, date) {
    if (isTaken(date)) return false;
    edit(doc, { date });
    return true;
  }

  async function addPhoto(doc, { blob, thumb, w, h }) {
    const local = `local-${newId()}`;
    await vault.savePhoto(local, blob, { pending: true });
    await vault.savePhoto(`${local}-small`, thumb, { pending: true });
    edit(doc, { photos: [...doc.photos, { local, w, h }] });
  }

  function removePhoto(doc, photo) {
    doc.trash.push(...photoIds([photo]));
    edit(doc, { photos: doc.photos.filter((other) => other !== photo) });
    if (photo.local) forgetLocalPhoto(photo);
  }
  const forgetLocalPhoto = (photo) => Promise.all([vault.deletePhoto(photo.local), vault.deletePhoto(`${photo.local}-small`)]);

  function tooLong(doc) {
    const cells = {
      'The diary text': doc.content, 'The title': doc.title,
      'The gratitude list': JSON.stringify(cleanItems(doc.items)), 'The photo list': JSON.stringify(doc.photos), 'The list of first times': JSON.stringify(cleanItems(doc.firsts)),
    };
    const [name, text] = Object.entries(cells).find(([, value]) => value.length > MAX_CELL) ?? [];
    return name ? `${name} is ${text.length.toLocaleString('en')} characters. Google Sheets allows ${MAX_CELL.toLocaleString('en')}. Please shorten it. Your draft is safe on this device.` : '';
  }

  async function save(doc) {
    if (isEmpty(doc) && !hasBase(doc)) return;
    doc.problem = tooLong(doc);
    doc.status = doc.problem ? 'problem' : 'queued';
    doc.stamp = newStamp(doc);
    onChange();
    await persist(doc);
    if (!doc.problem) await sync();
  }

  // Stars a day or adds a first time without opening it for writing. A day with writing that isn't saved
  // keeps the change in its draft, because saving would send the unfinished text too.
  async function mark({ date, entryId }, changes) {
    const wasOpen = openKey;
    const doc = open(date, entryId);
    const isUnfinished = ['draft', 'problem', 'conflict'].includes(doc.status);
    edit(doc, changes);
    const saving = isUnfinished ? null : save(doc);
    await close(doc);
    openKey = wasOpen;
    await saving;
  }

  async function remove(doc) {
    if (!hasBase(doc) && !doc.tried.length) return discard(doc);
    doc.status = 'delete';
    doc.deleting = true;
    doc.rev++;
    onChange();
    await persist(doc);
    return sync();
  }

  // Drops this device's changes and goes back to what is in the Sheet.
  async function discard(doc) {
    await Promise.all(doc.photos.filter((photo) => photo.local).map(forgetLocalPhoto));
    docs.delete(doc.key);
    await persist(doc);
    onChange();
  }

  // The user's answer when a day was changed on two devices.
  async function resolve(doc, part, keep) {
    const parts = doc.deleting ? Object.keys(doc.conflict) : [part];
    for (const name of parts) {
      const { remote } = doc.conflict[name];
      const { idField } = PARTS[name];
      doc.base[name] = remote;
      doc[idField] = remote?.id ?? newId();
      if (keep === 'theirs') {
        Object.assign(doc, fieldsOf[name](remote));
        if (remote) doc.date = remote.date;
      }
      delete doc.conflict[name];
    }
    if (doc.deleting && keep === 'theirs') doc.deleting = false;
    doc.rev++;
    if (!Object.keys(doc.conflict).length) {
      doc.status = doc.deleting ? 'delete' : 'queued';
      doc.stamp = newStamp(doc);
    }
    onChange();
    await persist(doc);
    if (doc.status !== 'conflict') await sync();
  }

  // ---- syncing ----

  const upsert = (list, row) => {
    const index = data[list].findIndex((other) => other.id === row.id);
    if (index < 0) data[list].push(row);
    else data[list][index] = row;
  };

  async function uploadPhoto(doc, photo, date) {
    const [blob, thumb] = await Promise.all([vault.loadPhoto(photo.local), vault.loadPhoto(`${photo.local}-small`)]);
    if (!blob || !thumb) throw new Error('A photo is no longer on this device. Remove it and add it again.');
    if (!photo.id) {
      [photo.id, photo.thumb] = await cloud.newFileIds(2);
      await persist(doc); // remembered before uploading, so a retry reuses the same IDs
    }
    await cloud.savePhoto({ id: photo.id, thumbId: photo.thumb, date, blob, thumb });
    await vault.photoUploaded(photo.local, photo.id);
    await vault.photoUploaded(`${photo.local}-small`, photo.thumb);
    const { local } = photo;
    delete photo.local;
    await persist(doc);
    await forgetLocalPhoto({ local });
  }

  async function syncDoc(doc) {
    const { rev, stamp } = doc;
    const photos = [...doc.photos];
    for (const photo of photos) if (photo.local) await uploadPhoto(doc, photo, doc.date);
    // The writer may keep typing meanwhile; this saves the text as it was when Save was tapped.
    if (doc.rev !== rev) return;
    const day = { ...doc, photos };

    for (const [part, { tab, idField, list, name }] of Object.entries(PARTS)) {
      const base = doc.base[part];
      if (!needsSaving(part, day, base)) continue;
      const row = buildRow(part, day, base, doc[idField], stamp);
      doc.tried.push(stamp);
      await persist(doc);
      const result = await cloud.saveRow(tab, row, { base, mine: doc.tried });
      if (result.status === 'conflict') doc.conflict[part] = { remote: result.remote };
      else if (result.status === 'date_taken') throw new Error(`${longDate(day.date)} already has a ${name} from another device. Choose a different date.`);
      else {
        doc.base[part] = row;
        upsert(list, row);
      }
    }

    if (Object.keys(doc.conflict).length) {
      doc.status = 'conflict';
    } else {
      const inUse = new Set([...photoIds(day.photos), ...photoIds(doc.photos)]);
      for (const id of doc.trash.filter((item) => !inUse.has(item))) await cloud.trashPhoto(id);
      doc.trash = doc.trash.filter((id) => inUse.has(id));
      if (doc.rev === rev) {
        doc.status = 'clean';
        doc.tried = [];
        doc.trash = [];
      }
    }
    await persist(doc);
    if (doc.status === 'clean' && doc.key !== openKey) docs.delete(doc.key);
  }

  async function syncDelete(doc) {
    doc.trash = [...new Set([...doc.trash, ...photoIds(doc.photos), ...photoIds(entryFields(doc.base.entry).photos)])];
    await persist(doc);
    for (const [part, { tab, idField, list }] of Object.entries(PARTS)) {
      const id = doc[idField];
      const result = await cloud.deleteRow(tab, id, { base: doc.base[part], mine: doc.tried });
      if (result.status === 'conflict') {
        doc.conflict[part] = { remote: result.remote };
        continue;
      }
      doc.base[part] = null;
      if (part === 'entry') await Promise.all(doc.photos.filter((photo) => photo.local).map(forgetLocalPhoto));
      Object.assign(doc, fieldsOf[part](null));
      data[list] = data[list].filter((row) => row.id !== id);
    }
    if (Object.keys(doc.conflict).length) {
      doc.status = 'conflict';
      return persist(doc);
    }
    for (const id of doc.trash) await cloud.trashPhoto(id);
    docs.delete(doc.key);
    return persist(doc);
  }

  async function refresh() {
    data = await cloud.load();
    await vault.saveData(data);
    // If the day on screen has no unsaved changes, bring it up to date too.
    const doc = docs.get(openKey);
    if (doc?.status !== 'clean') return;
    docs.delete(doc.key);
    const base = rowsFor(doc.date, doc.base.entry?.id);
    docs.set(doc.key, doc);
    const isSame = (part) => base[part]?.id === doc.base[part]?.id && base[part]?.updated_at === doc.base[part]?.updated_at;
    if (isSame('entry') && isSame('gratitude')) return; // leave the page alone while someone is writing
    Object.assign(doc, {
      base, entryId: base.entry?.id ?? newId(), gratitudeId: base.gratitude?.id ?? newId(), refreshed: (doc.refreshed ?? 0) + 1,
      ...entryFields(base.entry), ...gratitudeFields(base.gratitude),
    });
  }

  const stopsEverything = (error) => error instanceof AuthError || error instanceof OfflineError || error instanceof MissingSheetError
    || (error instanceof ApiError && (error.isRateLimit || error.status >= 500 || error.isDisabled));

  async function connectOnce() {
    if (!connected) {
      await vault.savePlaces(await cloud.connect(await vault.loadPlaces()));
      connected = true;
    }
    data ??= await cloud.load();
  }

  async function runOnce() {
    if (!hasToken()) return setConnection('signed_out');
    setConnection('syncing');
    try {
      await connectOnce();
      for (const doc of [...docs.values()].filter(({ status }) => status === 'queued' || status === 'delete')) {
        savingKey = doc.key;
        onChange();
        try {
          await (doc.status === 'delete' ? syncDelete(doc) : syncDoc(doc));
        } catch (error) {
          if (stopsEverything(error)) throw error;
          doc.status = 'problem';
          doc.problem = error.message;
          await persist(doc);
        }
      }
      savingKey = null;
      await refresh();
      setConnection('ok');
    } catch (error) {
      savingKey = null;
      if (error instanceof AuthError) setConnection('signed_out');
      else if (error instanceof OfflineError) setConnection('offline');
      else {
        connected = false;
        setConnection('error', error instanceof ApiError && error.isDisabled
          ? 'Google Drive or Sheets is not switched on in Google Cloud.' : error.message);
      }
    }
  }

  // For imports and reviews: changes several rows at once, all or none. Takes turns
  // with syncing, so a copy loaded earlier can't replace the newer rows.
  async function change(changes) {
    while (running || changing) await (running ?? changing.catch(() => {}));
    changing = (async () => {
      if (!hasToken()) throw new AuthError('expired');
      const ids = new Set(changes.filter(({ before }) => before).map(({ before }) => before.id));
      if ([...docs.values()].some((doc) => doc.status !== 'clean' && (ids.has(doc.entryId) || ids.has(doc.gratitudeId)))) {
        throw new Error('One of these days has changes on this device that are not saved yet. Open it and save it first.');
      }
      await connectOnce();
      const result = await cloud.changeRows(changes);
      if (result.status !== 'saved') return result;
      const lists = { Entries: 'entries', Gratitude: 'gratitude', ImportLog: 'log' };
      const keyOf = (tab, row) => (tab === 'ImportLog' ? row.item : row.id);
      for (const [tab, list] of Object.entries(lists)) {
        const mine = changes.filter((item) => item.tab === tab);
        if (!mine.length) continue;
        const rows = new Map((data[list] ?? []).map((row) => [keyOf(tab, row), row]));
        for (const { before, after } of mine) {
          if (after) rows.set(keyOf(tab, after), after);
          else rows.delete(keyOf(tab, before));
        }
        data[list] = [...rows.values()];
      }
      await vault.saveData(data);
      onChange();
      return result;
    })().finally(() => { changing = null; });
    return changing;
  }

  function sync() {
    if (changing) return changing.catch(() => {}).then(sync);
    if (running) {
      runAgain = true;
      return running;
    }
    running = (async () => {
      do {
        runAgain = false;
        await runOnce();
      } while (runAgain && connection.state === 'ok');
    })().finally(() => { running = null; });
    return running;
  }

  return {
    async start() {
      data = await vault.loadData();
      for (const doc of await vault.loadDocs()) {
        doc.moods ??= parseMoods(doc.mood_id); // drafts from before several moods were possible
        doc.starred ??= false; // and from before stars and first times
        doc.firsts ??= [];
        docs.set(doc.key, doc);
      }
    },
    open, close, edit, moveTo, isTaken, addPhoto, removePhoto, save, mark, remove, discard, resolve, change, sync, flush, listDays, statusOf,
    hasDiaryOn: (date) => listDays().some((day) => day.date === date && hasDiary(day)),
    // Text typed into an unsaved new day can follow the writer to another date.
    canCarry: (doc) => !hasBase(doc) && !doc.tried.length && !isEmpty(doc),
    hasBase,
    // Photos already in Drive for days that are not fully saved from this device.
    draftPhotoIds: () => [...docs.values()].flatMap((doc) => photoIds(doc.photos)),
    setSignedOut: () => setConnection('signed_out'),
    get connection() { return connection; },
    get isLoaded() { return Boolean(data); },
    get unreadable() { return data?.unreadable ?? 0; },
    get moods() { return data?.moods ?? []; },
    // The Sheet's rows as they are, for importing and reviewing.
    get rows() { return { entries: data?.entries ?? [], gratitude: data?.gratitude ?? [], log: data?.log ?? [] }; },

    async photoBlob(photo, size) {
      const id = size === 'thumb'
        ? (photo.local ? `${photo.local}-small` : photo.thumb)
        : (photo.local ?? photo.id);
      const saved = await vault.loadPhoto(id);
      if (saved) return saved;
      const blob = await cloud.downloadPhoto(id);
      await vault.savePhoto(id, blob);
      return blob;
    },
  };
}
