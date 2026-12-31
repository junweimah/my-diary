// A pretend Google Drive and Sheets, just complete enough for the demo and the tests.
// `state` is plain data so the browser version can keep it between reloads.

export const newState = () => ({ files: {}, sheets: {}, nextId: 1, clock: 0 });

const reply = (status, body) => new Response(body instanceof Blob ? body : JSON.stringify(body), { status });
const failure = (status, reason) => reply(status, { error: { status: reason, errors: [{ reason }] } });
const checksum = (text) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, text.length).toString(16);
const columnIndex = (letter) => letter.charCodeAt(0) - 65;

export function createFakeGoogle(state = newState()) {
  const hooks = { before: null, after: null, log: [], pageSize: 1000 };
  const blobs = new Map();
  const makeId = () => `fake-${state.nextId++}`;

  function addFile(id, { name, mimeType, parents = [], appProperties = {}, md5Checksum }) {
    const createdTime = new Date(Date.UTC(2020, 0, 1) + state.clock++).toISOString();
    state.files[id] = { id, name, mimeType, parents, appProperties, md5Checksum, trashed: false, createdTime };
    if (mimeType === 'application/vnd.google-apps.spreadsheet') state.sheets[id] = [{ id: 0, title: 'Sheet1', rows: [] }];
    return reply(200, { id });
  }

  function parseRange(sheet, text) {
    const [title, cells = ''] = text.split('!');
    const tab = sheet.find((item) => item.title === title);
    const [, c1 = 'A', r1, c2 = 'Z', r2] = cells.match(/^([A-Z])?(\d+)?(?::([A-Z])?(\d+)?)?$/) ?? [];
    const first = r1 ? r1 - 1 : 0;
    return { tab, first, last: r2 ? r2 - 1 : (r1 && !cells.includes(':') ? first : Infinity), from: columnIndex(c1), to: columnIndex(c2) };
  }

  const trimEnd = (list, isBlank) => {
    const copy = [...list];
    while (copy.length && isBlank(copy.at(-1))) copy.pop();
    return copy;
  };

  function readRange(sheet, text, dimension) {
    const { tab, first, last, from, to } = parseRange(sheet, text);
    let rows = tab.rows.slice(first, last + 1).map((row) => row.slice(from, to + 1));
    if (dimension === 'COLUMNS') {
      const width = Math.max(0, ...rows.map((row) => row.length));
      rows = Array.from({ length: width }, (_, i) => rows.map((row) => row[i] ?? ''));
    }
    rows = trimEnd(rows.map((row) => trimEnd(row, (cell) => cell === '')), (row) => !row.length);
    return { range: text, ...(rows.length && { values: rows }) };
  }

  const cellsOf = (rows) => rows.map((row) => row.values.map((cell) => cell.userEnteredValue.stringValue));

  function changeSheet(id, requests) {
    const sheet = structuredClone(state.sheets[id]);
    for (const request of requests) {
      const [[kind, value]] = Object.entries(request);
      if (kind === 'addSheet') {
        if (sheet.some((tab) => tab.title === value.properties.title)) return failure(400, 'INVALID_ARGUMENT');
        sheet.push({ id: value.properties.sheetId, title: value.properties.title, rows: [] });
      } else if (kind === 'updateCells') {
        const { sheetId, rowIndex, columnIndex } = value.start;
        const { rows } = sheet.find((tab) => tab.id === sheetId);
        cellsOf(value.rows).forEach((cells, r) => {
          const row = (rows[rowIndex + r] ??= []);
          cells.forEach((cell, c) => {
            while (row.length < columnIndex + c) row.push('');
            row[columnIndex + c] = cell;
          });
        });
      } else if (kind === 'appendCells') {
        const rows = cellsOf(value.rows);
        if (rows.flat().some((cell) => cell.length > 50_000)) return failure(400, 'INVALID_ARGUMENT');
        sheet.find((tab) => tab.id === value.sheetId).rows.push(...rows);
      } else if (kind === 'deleteSheet') {
        sheet.splice(sheet.findIndex((tab) => tab.id === value.sheetId), 1);
      } else if (kind === 'deleteDimension') {
        const { sheetId, startIndex, endIndex } = value.range;
        sheet.find((tab) => tab.id === sheetId).rows.splice(startIndex, endIndex - startIndex);
      } else if (kind !== 'repeatCell') throw new Error(`Fake Google does not know ${kind}`);
    }
    state.sheets[id] = sheet;
    return reply(200, {});
  }

  async function upload(init) {
    const { boundary } = init.headers['Content-Type'].match(/boundary=(?<boundary>.+)$/).groups;
    // One character per byte, so photo data comes through unchanged.
    const bytes = new Uint8Array(await init.body.arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const [, meta, media] = text.split(`--${boundary}`);
    const body = (part) => part.slice(part.indexOf('\r\n\r\n') + 4, -2);
    const metadata = JSON.parse(body(meta));
    if (state.files[metadata.id]) return failure(409, 'fileIdInUse');
    const type = media.match(/Content-Type: (\S+)/)[1];
    blobs.set(metadata.id, new Blob([Uint8Array.from(body(media), (char) => char.charCodeAt(0))], { type }));
    return addFile(metadata.id, { ...metadata, mimeType: type, md5Checksum: checksum(body(media)) });
  }

  async function drive(path, params, init, method) {
    const json = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    if (path === '/drive/v3/about') return reply(200, { user: { permissionId: 'account-1', emailAddress: 'someone@example.com' } });
    if (path === '/upload/drive/v3/files') return upload(init);
    if (path === '/drive/v3/files/generateIds') return reply(200, { ids: Array.from({ length: Number(params.get('count')) }, makeId) });
    if (path === '/drive/v3/files' && method === 'POST') return addFile(makeId(), json);
    if (path === '/drive/v3/files') {
      const q = params.get('q');
      const tag = q.match(/value='([^']+)'/)[1];
      const files = Object.values(state.files)
        .filter((file) => file.appProperties.mydiary === tag && !(q.includes('trashed=false') && file.trashed))
        .sort((a, b) => (a.createdTime < b.createdTime ? -1 : a.createdTime > b.createdTime ? 1 : 0));
      const from = Number(params.get('pageToken') ?? 0);
      const to = from + Math.min(Number(params.get('pageSize')), hooks.pageSize);
      return reply(200, { files: files.slice(from, to), ...(to < files.length && { nextPageToken: String(to) }) });
    }
    const file = state.files[path.split('/').pop()];
    if (!file) return failure(404, 'notFound');
    if (method === 'PATCH') Object.assign(file, json);
    if (params.get('alt') === 'media') return blobs.has(file.id) ? reply(200, blobs.get(file.id)) : failure(404, 'notFound');
    return reply(200, file);
  }

  function sheets(path, params, init, method) {
    const [, id, , action = '', range = '', append] = path.match(/^\/v4\/spreadsheets\/([^/:]+)(:batchUpdate)?(?:\/(values)(?::batchGet|\/(.+?)(:append)?))?$/) ?? [];
    const sheet = state.sheets[id];
    if (!sheet) return failure(404, 'NOT_FOUND');
    const json = init.body ? JSON.parse(init.body) : null;
    if (path.endsWith(':batchUpdate')) return changeSheet(id, json.requests);
    if (path.endsWith(':batchGet')) {
      return reply(200, { valueRanges: params.getAll('ranges').map((text) => readRange(sheet, text, params.get('majorDimension'))) });
    }
    if (action === 'values') {
      if (params.get('valueInputOption') !== 'RAW') throw new Error('Cells must be written as RAW');
      const { tab, first, from } = parseRange(sheet, decodeURIComponent(range));
      const [values] = json.values;
      if (values.some((value) => String(value ?? '').length > 50_000)) return failure(400, 'INVALID_ARGUMENT');
      if (append) tab.rows.push(values);
      else if (method === 'PUT') values.forEach((value, i) => { if (value !== null) tab.rows[first][from + i] = value; });
      return reply(200, {});
    }
    return reply(200, { sheets: sheet.map((tab) => ({ properties: { sheetId: tab.id, title: tab.title } })) });
  }

  return {
    state, hooks, blobs,
    async fetch(url, init = {}) {
      const { hostname, pathname, searchParams } = new URL(url);
      const method = init.method ?? 'GET';
      const call = `${method} ${decodeURIComponent(pathname)}`;
      hooks.log.push(call);
      const early = await hooks.before?.(call);
      if (early) return early;
      const response = hostname.startsWith('sheets')
        ? sheets(pathname, searchParams, init, method) : await drive(pathname, searchParams, init, method);
      return (await hooks.after?.(call, response)) ?? response;
    },
    tab(title) {
      const [sheet] = Object.values(state.sheets);
      const [header, ...rows] = sheet.find((item) => item.title === title).rows;
      return rows.map((row) => Object.fromEntries(header.map((name, i) => [name, row[i] ?? ''])));
    },
    failure,
  };
}
