// Where the diary lives in Google Drive: one Sheet plus a Photos folder.
import { ApiError } from './google-api.js';
import { isDate } from './dates.js';
import { MOODS_VERSION, moodUpdates, STARTER_MOODS } from './moods.js';
import { HIDDEN } from './import-rows.js';

export const COLUMNS = {
  Entries: ['id', 'date', 'title', 'content', 'mood_id', 'photo_ids', 'created_at', 'updated_at', 'source', 'source_id', 'review_status', 'review_note', 'starred', 'first_times'],
  Gratitude: ['id', 'date', 'items', 'original_text', 'created_at', 'updated_at', 'source', 'review_status', 'review_note'],
  Moods: ['mood_id', 'emoji', 'label', 'old_app_code', 'sort_order', 'active'],
  Settings: ['key', 'value'],
  ImportLog: ['run_id', 'started_at', 'step', 'item', 'result', 'details'],
};
const NEW_COLUMNS = ['starred', 'first_times']; // added after the first version
const DATA_VERSION = '1';
const FOLDER = 'application/vnd.google-apps.folder';
const SHEET = 'application/vnd.google-apps.spreadsheet';

export class MissingSheetError extends Error {
  constructor(isTrashed) {
    super(isTrashed
      ? 'Your diary Sheet is in Google Drive\'s trash. Open Drive, restore it, then try again.'
      : 'Your diary Sheet can\'t be found in Google Drive. Nothing has been changed. Check Drive before writing more.');
    this.name = 'MissingSheetError';
  }
}

// The column that tells rows apart in each tab.
const KEY = { Entries: 'id', Gratitude: 'id', Moods: 'mood_id', Settings: 'key', ImportLog: 'item' };

const columnLetter = (index) => String.fromCharCode(65 + index);

// If someone formats a date cell by hand, Google returns a day number instead of text.
const cellText = (value, column) => (column === 'date' && typeof value === 'number'
  ? new Date(Date.UTC(1899, 11, 30 + value)).toISOString().slice(0, 10)
  : String(value ?? ''));

function toObjects([header = [], ...rows]) {
  return rows.filter((row) => row.some((cell) => cell !== ''))
    .map((row) => Object.fromEntries(header.map((name, i) => [name, cellText(row[i], name)])));
}

function newTabRequests() {
  const rows = {
    Moods: STARTER_MOODS.map(([id, emoji, label], i) => [id, emoji, label, '', String(i + 1), 'yes']),
    Settings: [['data_version', DATA_VERSION], ['moods_version', MOODS_VERSION]],
  };
  return Object.entries(COLUMNS).flatMap(([title, header], index) => {
    const sheetId = 1001 + index;
    return [
      { addSheet: { properties: { sheetId, title, index, gridProperties: { rowCount: 1000, columnCount: 26, frozenRowCount: 1 } } } },
      { repeatCell: { range: { sheetId }, cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } }, fields: 'userEnteredFormat.numberFormat' } },
      {
        updateCells: {
          start: { sheetId, rowIndex: 0, columnIndex: 0 },
          rows: [header, ...(rows[title] ?? [])].map((row) => ({ values: row.map((stringValue) => ({ userEnteredValue: { stringValue } })) })),
          fields: 'userEnteredValue',
        },
      },
    ];
  });
}

export function createCloud({ api }) {
  let places = null; // { folder, sheet, photos }
  let tabs = {};
  let headers = {};
  const monthFolders = new Map();

  // `known` holds the IDs this device used before, if any.
  async function find(tag, knownId) {
    const [file] = await api.findByTag(tag);
    if (file) return file.id;
    if (!knownId) return null;
    // Drive's search can lag behind, so ask for the known file directly.
    const known = await api.getFile(knownId).catch((error) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    });
    return known && !known.trashed ? known.id : null;
  }

  async function connect(known) {
    const sheetFound = await find('sheet', known?.sheet);
    if (!sheetFound) {
      // Never quietly start an empty diary if one existed before.
      const [trashed] = await api.findByTag('sheet', { includeTrashed: true });
      if (trashed || known?.sheet) throw new MissingSheetError(Boolean(trashed));
    }
    const folder = await find('root', known?.folder)
      ?? await api.createFile({ name: 'My Diary App', mimeType: FOLDER, tag: 'root' });
    const photos = await find('photos', known?.photos)
      ?? await api.createFile({ name: 'Photos', mimeType: FOLDER, tag: 'photos', parent: folder });
    const sheet = sheetFound
      ?? await api.createFile({ name: 'My Diary', mimeType: SHEET, tag: 'sheet', parent: folder });

    let current = await api.getTabs(sheet);
    if (!current.some((tab) => tab.title in COLUMNS)) {
      // One request, so the tabs are either all there or not there at all.
      await api.changeSheet(sheet, [
        ...newTabRequests(), ...current.map((tab) => ({ deleteSheet: { sheetId: tab.id } })),
      ]);
      current = await api.getTabs(sheet);
    }
    tabs = Object.fromEntries(current.map((tab) => [tab.title, tab.id]));
    places = { folder, sheet, photos };
    headers = {};
    monthFolders.clear();
    if ('Entries' in tabs) await addNewColumns();
    if (tabs.Moods && tabs.Settings) {
      const [moods, settings] = await api.readRanges(sheet, ['Moods', 'Settings']);
      // Skipped if someone has rearranged these tabs: the diary itself still works.
      const isUsual = [['Moods', moods], ['Settings', settings]].every(([tab, rows]) => COLUMNS[tab].every((name) => rows[0]?.includes(name)));
      if (isUsual) await changeRows(moodUpdates(toObjects(moods), toObjects(settings)));
    }
    return places;
  }

  // A Sheet from before stars and first times gets their columns once, after everything it already has.
  // This is done before anything is saved, or a star could be lost for want of a place to put it.
  async function addNewColumns() {
    const [[header = []]] = await api.readRanges(places.sheet, ['Entries!1:1']);
    const missing = NEW_COLUMNS.filter((name) => !header.includes(name));
    if (!missing.length) return;
    const [rows] = await api.readRanges(places.sheet, ['Entries']);
    const columnIndex = Math.max(...rows.map((row) => row.length)); // past any notes that have no heading
    await api.changeSheet(places.sheet, [{
      updateCells: { start: { sheetId: tabs.Entries, rowIndex: 0, columnIndex }, rows: [{ values: missing.map((stringValue) => ({ userEnteredValue: { stringValue } })) }], fields: 'userEnteredValue' },
    }]);
  }

  async function load() {
    const names = ['Entries', 'Gratitude', 'Moods', 'ImportLog'];
    const values = await api.readRanges(places.sheet, names);
    names.forEach((name, i) => checkHeader(name, values[i][0] ?? []));
    const [entries, gratitude, moods, log] = values.map(toObjects);
    const isReadable = (row) => row.id && isDate(row.date);
    return {
      entries: entries.filter(isReadable),
      gratitude: gratitude.filter(isReadable),
      moods: moods.filter((row, i) => moods.findIndex((other) => other.mood_id === row.mood_id) === i), log,
      unreadable: [...entries, ...gratitude].filter((row) => !isReadable(row)).length,
    };
  }

  function checkHeader(tab, header) {
    const missing = COLUMNS[tab].filter((name) => !header.includes(name));
    if (missing.length) throw new Error(`The ${tab} tab of your Sheet is missing these columns: ${missing.join(', ')}.`);
    headers[tab] = header;
  }

  async function needHeaders(names) {
    const missing = names.filter((tab) => !headers[tab]);
    if (!missing.length) return;
    const values = await api.readRanges(places.sheet, missing.map((tab) => `${tab}!1:1`));
    missing.forEach((tab, i) => checkHeader(tab, values[i][0] ?? []));
  }
  const columnRange = (tab, name) => {
    const letter = columnLetter(headers[tab].indexOf(name));
    return `${tab}!${letter}:${letter}`;
  };

  async function findRow(tab, id) {
    await needHeaders([tab]);
    const [[ids = []], [dates = []], [updated = []], [review = []]] = await api.readRanges(
      places.sheet, ['id', 'date', 'updated_at', 'review_status'].map((name) => columnRange(tab, name)), 'COLUMNS',
    );
    const index = ids.indexOf(id, 1);
    return {
      number: index + 1, // 0 when not found
      updatedAt: cellText(updated[index]),
      othersOn: (date) => dates.flatMap((cell, i) => (i > 0 && i !== index && cellText(cell, 'date') === date && !HIDDEN.has(review[i]) ? [i + 1] : [])),
    };
  }

  const rowRange = (tab, number) => `${tab}!A${number}:${columnLetter(headers[tab].length - 1)}${number}`;

  async function readRow(tab, number) {
    const [[row = []]] = await api.readRanges(places.sheet, [rowRange(tab, number)]);
    return toObjects([headers[tab], row])[0] ?? null;
  }

  // `base` is the row as it was when editing began. `mine` lists the updated_at
  // stamps of this device's own earlier tries, whose replies may have been lost.
  async function saveRow(tab, row, { base = null, mine = [] } = {}) {
    const found = await findRow(tab, row.id);
    if (found.number) {
      if (found.updatedAt === row.updated_at) return { status: 'saved' };
      if (found.updatedAt !== base?.updated_at && !mine.includes(found.updatedAt)) {
        return { status: 'conflict', remote: await readRow(tab, found.number) };
      }
      if (base && base.date !== row.date && found.othersOn(row.date).length) return { status: 'date_taken' };
      // null tells Google to leave a column we don't know about unchanged.
      await api.writeRow(places.sheet, rowRange(tab, found.number), headers[tab].map((name) => row[name] ?? null));
      return { status: 'saved' };
    }
    if (base) return { status: 'conflict', remote: null };
    const [other] = found.othersOn(row.date);
    if (other) return { status: 'conflict', remote: await readRow(tab, other) };
    await api.appendRow(places.sheet, `${tab}!A1`, headers[tab].map((name) => row[name] ?? ''));
    return { status: 'saved' };
  }

  async function deleteRow(tab, id, { base = null, mine = [] } = {}) {
    const found = await findRow(tab, id);
    if (!found.number) return { status: 'saved' };
    if (found.updatedAt !== base?.updated_at && !mine.includes(found.updatedAt)) {
      return { status: 'conflict', remote: await readRow(tab, found.number) };
    }
    await api.changeSheet(places.sheet, [{
      deleteDimension: { range: { sheetId: tabs[tab], dimension: 'ROWS', startIndex: found.number - 1, endIndex: found.number } },
    }]);
    return { status: 'saved' };
  }

  // Several changes in one request that either all happen or none do. Each change is
  // { tab, before, after }: no `before` adds a row, no `after` removes it. A change that
  // is already in the Sheet is passed over, so repeating the request is safe.
  async function changeRows(changes) {
    const names = [...new Set(changes.map(({ tab }) => tab))];
    if (!names.length) return { status: 'saved' };
    await needHeaders(names);
    const hasStamp = (tab) => headers[tab].includes('updated_at');
    const columns = await api.readRanges(
      places.sheet, names.flatMap((tab) => [columnRange(tab, KEY[tab]), columnRange(tab, hasStamp(tab) ? 'updated_at' : KEY[tab])]), 'COLUMNS',
    );
    const current = Object.fromEntries(names.map((tab, i) => {
      const [ids = []] = columns[i * 2];
      const [stamps = []] = columns[i * 2 + 1];
      return [tab, { rows: new Map(ids.map((id, row) => [String(id), row])), stamps }];
    }));
    const cell = (value) => ({ userEnteredValue: { stringValue: String(value ?? '') } });
    const updates = [];
    const removed = [];
    const added = Object.fromEntries(names.map((tab) => [tab, []]));
    for (const { tab, before, after } of changes) {
      const row = current[tab].rows.get(String((before ?? after)[KEY[tab]]));
      if (!before) {
        if (row === undefined) added[tab].push({ values: headers[tab].map((name) => cell(after[name])) });
        continue;
      }
      if (row === undefined) {
        if (after) return { status: 'conflict' };
        continue;
      }
      if (hasStamp(tab)) {
        const stamp = cellText(current[tab].stamps[row]);
        if (after && stamp === after.updated_at) continue;
        if (stamp !== before.updated_at) return { status: 'conflict' };
      }
      if (!after) removed.push({ tab, row });
      // Column by column, so columns the app doesn't know are left alone.
      else {
        headers[tab].forEach((name, columnIndex) => {
          if (!(name in after) || after[name] === before[name]) return;
          updates.push({ updateCells: { start: { sheetId: tabs[tab], rowIndex: row, columnIndex }, rows: [{ values: [cell(after[name])] }], fields: 'userEnteredValue' } });
        });
      }
    }
    const requests = [
      ...updates,
      // From the bottom up, so the row numbers above stay right.
      ...removed.sort((a, b) => b.row - a.row).map(({ tab, row }) => ({
        deleteDimension: { range: { sheetId: tabs[tab], dimension: 'ROWS', startIndex: row, endIndex: row + 1 } },
      })),
      ...names.filter((tab) => added[tab].length).map((tab) => ({ appendCells: { sheetId: tabs[tab], rows: added[tab], fields: 'userEnteredValue' } })),
    ];
    if (requests.length) await api.changeSheet(places.sheet, requests);
    return { status: 'saved' };
  }

  // The promise is what's remembered, so photos uploading together share one new folder.
  function folderFor(tag, name, parent) {
    if (!monthFolders.has(tag)) {
      const finding = api.findByTag(tag).then(([existing]) => existing?.id ?? api.createFile({ name, mimeType: FOLDER, tag, parent }));
      finding.catch(() => monthFolders.delete(tag));
      monthFolders.set(tag, finding);
    }
    return monthFolders.get(tag);
  }

  async function savePhoto({ id, thumbId, date, blob, thumb }) {
    const [year, month] = date.split('-');
    const yearFolder = await folderFor(`photos-${year}`, year, places.photos);
    const parent = await folderFor(`photos-${year}-${month}`, month, yearFolder);
    const name = `${date}_${id.slice(-6)}`;
    const ending = (type) => type.split('/')[1].replace('jpeg', 'jpg');
    await api.uploadFile({ id, name: `${name}.${ending(blob.type)}`, tag: 'photo', parent, blob });
    await api.uploadFile({ id: thumbId, name: `${name}_small.${ending(thumb.type)}`, tag: 'thumb', parent, blob: thumb });
  }

  const listPhotoFiles = async () => (await Promise.all(['photo', 'thumb'].map(api.listFiles))).flat();

  return {
    connect, load, saveRow, deleteRow, changeRows, savePhoto,
    listPhotoFiles,
    listPhotoIds: async () => new Set((await listPhotoFiles()).map(({ id }) => id)),
    newFileIds: api.newFileIds,
    downloadPhoto: api.downloadFile,
    trashPhoto: api.trashFile,
  };
}
