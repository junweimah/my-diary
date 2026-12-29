// Plain requests to the Google Drive and Sheets APIs.
import { AuthError } from './google-auth.js';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const MAX_TRIES = 4;

export class ApiError extends Error {
  constructor(status, reason) {
    super(`Google returned ${status} ${reason}`);
    this.name = 'ApiError';
    this.status = status;
    this.reason = reason;
  }
  get isDisabled() {
    return this.reason === 'SERVICE_DISABLED' || this.reason === 'accessNotConfigured';
  }
  get isRateLimit() {
    return this.status === 429 || /rateLimitExceeded|RATE_LIMIT_EXCEEDED/i.test(this.reason);
  }
}

export class OfflineError extends Error {
  constructor() {
    super('Could not reach Google');
    this.name = 'OfflineError';
  }
}

export function createApi({
  auth,
  fetch = globalThis.fetch.bind(globalThis),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  async function send(url, { method = 'GET', json, body, headers, timeoutMs = 60_000 } = {}) {
    const init = { method, headers: { Authorization: `Bearer ${auth.getToken()}`, ...headers }, body };
    if (json) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(json);
    }
    let response;
    try {
      response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      throw new OfflineError();
    }
    if (response.ok) return response;
    if (response.status === 401) {
      auth.forget();
      throw new AuthError('expired');
    }
    const { error } = await response.json().catch(() => ({}));
    const reason = error?.details?.find((item) => item.reason)?.reason
      ?? error?.errors?.[0]?.reason ?? error?.status ?? 'unknown';
    throw new ApiError(response.status, reason);
  }

  async function request(url, options = {}) {
    // A POST that failed with a server error may still have been carried out,
    // so repeating it could create duplicates. Those are left to the caller.
    const isRepeatable = (options.method ?? 'GET') !== 'POST';
    for (let attempt = 1; ; attempt++) {
      try {
        return await send(url, options);
      } catch (error) {
        const canRetry = error instanceof ApiError && (error.isRateLimit || (isRepeatable && error.status >= 500));
        if (!canRetry || attempt === MAX_TRIES) throw error;
        await sleep(1000 * 2 ** (attempt - 1) + Math.random() * 500);
      }
    }
  }

  const getJson = async (url, options) => (await request(url, options)).json();
  const query = (params) => new URLSearchParams(params).toString();
  const tagged = (tag) => `appProperties has { key='mydiary' and value='${tag}' }`;

  return {
    async getAccount() {
      const { user } = await getJson(`${DRIVE}/about?fields=user(permissionId,emailAddress)`);
      return { id: user.permissionId, email: user.emailAddress };
    },

    // Oldest first, so two devices always agree on which file to use.
    async findByTag(tag, { includeTrashed = false } = {}) {
      const q = includeTrashed ? tagged(tag) : `${tagged(tag)} and trashed=false`;
      const { files } = await getJson(`${DRIVE}/files?${query({ q, orderBy: 'createdTime', pageSize: 10, fields: 'files(id,trashed)' })}`);
      return files;
    },
    // Every file with this tag, however many there are.
    async listFiles(tag) {
      const files = [];
      let pageToken;
      do {
        const page = await getJson(`${DRIVE}/files?${query({
          q: `${tagged(tag)} and trashed=false`, pageSize: 1000, fields: 'nextPageToken,files(id,name,createdTime,md5Checksum)', ...(pageToken && { pageToken }),
        })}`);
        files.push(...page.files);
        pageToken = page.nextPageToken;
      } while (pageToken);
      return files;
    },
    getFile: (id) => getJson(`${DRIVE}/files/${id}?fields=id,trashed`),
    async createFile({ name, mimeType, tag, parent }) {
      const file = await getJson(`${DRIVE}/files?fields=id`, {
        method: 'POST',
        json: { name, mimeType, appProperties: { mydiary: tag }, ...(parent && { parents: [parent] }) },
      });
      return file.id;
    },
    async newFileIds(count) {
      return (await getJson(`${DRIVE}/files/generateIds?${query({ count, space: 'drive', type: 'files' })}`)).ids;
    },
    // The ID is chosen beforehand, so repeating an upload can't make a second copy.
    async uploadFile({ id, name, tag, parent, blob }) {
      const boundary = `mydiary-${crypto.randomUUID()}`;
      const metadata = JSON.stringify({ id, name, parents: [parent], appProperties: { mydiary: tag } });
      const body = new Blob([
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
        `--${boundary}\r\nContent-Type: ${blob.type}\r\n\r\n`, blob, `\r\n--${boundary}--`,
      ]);
      try {
        await request(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
          method: 'POST', body, headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, timeoutMs: 180_000,
        });
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 409)) throw error; // 409: already uploaded
      }
    },
    downloadFile: async (id) => (await request(`${DRIVE}/files/${id}?alt=media`, { timeoutMs: 180_000 })).blob(),
    async trashFile(id) {
      try {
        await request(`${DRIVE}/files/${id}?fields=id`, { method: 'PATCH', json: { trashed: true } });
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error; // already gone
      }
    },

    async getTabs(sheetId) {
      const { sheets } = await getJson(`${SHEETS}/${sheetId}?fields=sheets.properties(sheetId,title)`);
      return sheets.map(({ properties }) => ({ id: properties.sheetId, title: properties.title }));
    },
    changeSheet: (sheetId, requests) => getJson(`${SHEETS}/${sheetId}:batchUpdate`, { method: 'POST', json: { requests } }),
    async readRanges(sheetId, ranges, majorDimension = 'ROWS') {
      const params = new URLSearchParams([
        ...ranges.map((range) => ['ranges', range]),
        ['majorDimension', majorDimension], ['valueRenderOption', 'UNFORMATTED_VALUE'],
      ]);
      const { valueRanges } = await getJson(`${SHEETS}/${sheetId}/values:batchGet?${params}`);
      return valueRanges.map((range) => range.values ?? []);
    },
    writeRow: (sheetId, range, row) => getJson(
      `${SHEETS}/${sheetId}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      { method: 'PUT', json: { values: [row] } },
    ),
    appendRow: (sheetId, range, row) => getJson(
      `${SHEETS}/${sheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { method: 'POST', json: { values: [row] } },
    ),
  };
}
