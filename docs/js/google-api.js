import { AuthError } from './google-auth.js';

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
}

export function createApi({ auth, fetch = globalThis.fetch.bind(globalThis) }) {
  async function get(url) {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${auth.getToken()}` } });
    if (response.ok) return response.json();
    if (response.status === 401) {
      auth.forget();
      throw new AuthError('expired');
    }
    const { error } = await response.json().catch(() => ({}));
    const reason = error?.details?.find((item) => item.reason)?.reason
      ?? error?.errors?.[0]?.reason ?? error?.status ?? 'unknown';
    throw new ApiError(response.status, reason);
  }

  async function getAccount() {
    const { user } = await get('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)');
    return user.emailAddress;
  }

  // Asks for a sheet that doesn't exist. "Not found" proves the Sheets API is
  // switched on, without creating anything in Drive.
  async function checkSheets() {
    try {
      await get('https://sheets.googleapis.com/v4/spreadsheets/mydiary-connection-check?fields=spreadsheetId');
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }
  }

  return { getAccount, checkSheets };
}
