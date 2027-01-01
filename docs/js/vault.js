// Everything this device remembers, encrypted with the key the PIN opens.
import {
  changeLock, createLock, decryptBytes, decryptJson, encryptBytes, encryptJson, fingerprint, openLock,
} from './crypto.js';

const FREE_ATTEMPTS = 3;
const DELAYS_S = [30, 60, 300, 900, 3600];
const MAX_CACHED_PHOTO_BYTES = 150 * 1024 * 1024;

export function createVault({ db, now = Date.now, iterations }) {
  let key = null;

  const read = async (name) => {
    const box = await db.get('meta', name);
    return box ? decryptJson(key, box) : null;
  };
  const write = async (name, value) => db.put('meta', name, await encryptJson(key, value));

  return {
    isSetUp: async () => Boolean(await db.get('meta', 'lock')),

    // Also used after "Forgot PIN": the old key is gone, so old data is wiped.
    async setUp(pin, account) {
      await db.clear();
      const created = await createLock(pin, iterations);
      key = created.key;
      const salt = crypto.randomUUID();
      await db.put('meta', 'account', { salt, hash: await fingerprint(account.id, salt) });
      await write('profile', { email: account.email });
      await db.put('meta', 'pinLength', pin.length);
      await db.put('meta', 'lock', created.lock);
    },

    // Returns { ok } or { ok: false, waitMs } while attempts are being slowed down.
    async unlock(pin) {
      const attempts = (await db.get('meta', 'attempts')) ?? { failed: 0, until: 0 };
      if (attempts.until > now()) return { ok: false, waitMs: attempts.until - now() };
      // Count the attempt first, so closing the page mid-check doesn't hide it.
      const failed = attempts.failed + 1;
      const delay = failed < FREE_ATTEMPTS ? 0 : DELAYS_S[Math.min(failed - FREE_ATTEMPTS, DELAYS_S.length - 1)] * 1000;
      await db.put('meta', 'attempts', { failed, until: now() + delay });
      const opened = await openLock(await db.get('meta', 'lock'), pin);
      if (!opened) return { ok: false, waitMs: delay }; // an import behind the PIN screen keeps its key
      key = opened;
      await db.delete('meta', 'attempts');
      await db.put('meta', 'pinLength', pin.length);
      return { ok: true };
    },

    // How many digits to wait for before checking the PIN. Unknown (0) on devices
    // set up before this was added, until the next unlock.
    pinLength: async () => (await db.get('meta', 'pinLength')) ?? 0,
    waitMs: async () => Math.max(0, ((await db.get('meta', 'attempts'))?.until ?? 0) - now()),

    async changePin(oldPin, newPin) {
      const lock = await changeLock(await db.get('meta', 'lock'), oldPin, newPin);
      if (lock) {
        await db.put('meta', 'lock', lock);
        await db.put('meta', 'pinLength', newPin.length);
      }
      return Boolean(lock);
    },

    async isSameAccount(accountId) {
      const saved = await db.get('meta', 'account');
      return !saved || saved.hash === await fingerprint(accountId, saved.salt);
    },

    wipe: () => db.clear(),
    countUnsynced: async () => (await db.entries('docs')).length,

    loadProfile: () => read('profile'),
    loadData: () => read('data'),
    saveData: (value) => write('data', value),
    loadPlaces: () => read('places'),
    savePlaces: (value) => write('places', value),

    // Photo IDs chosen by an import that hasn't finished.
    loadImport: () => read('import'),
    saveImport: (value) => write('import', value),

    // Old entries that were turned down as a first time, and the words to look for.
    loadFinder: () => read('finder'),
    saveFinder: (value) => write('finder', value),

    async loadDocs() {
      return Promise.all((await db.entries('docs')).map(([, box]) => decryptJson(key, box)));
    },
    saveDoc: async (doc) => db.put('docs', doc.key, await encryptJson(key, doc)),
    deleteDoc: (docKey) => db.delete('docs', docKey),

    async savePhoto(id, blob, { pending = false } = {}) {
      const box = await encryptBytes(key, new Uint8Array(await blob.arrayBuffer()));
      await db.put('photos', id, { ...box, type: blob.type, size: blob.size, pending, savedAt: now() });
    },
    async loadPhoto(id) {
      const record = await db.get('photos', id);
      return record ? new Blob([await decryptBytes(key, record)], { type: record.type }) : null;
    },
    // After upload, keep an ordinary cached copy under the photo's Drive ID.
    async photoUploaded(localId, driveId) {
      const record = await db.get('photos', localId);
      if (record) await db.put('photos', driveId, { ...record, pending: false });
    },
    deletePhoto: (id) => db.delete('photos', id),

    async trimPhotos() {
      const cached = (await db.entries('photos')).filter(([, photo]) => !photo.pending)
        .sort(([, a], [, b]) => b.savedAt - a.savedAt);
      let total = 0;
      for (const [id, photo] of cached) {
        total += photo.size;
        if (total > MAX_CACHED_PHOTO_BYTES) await db.delete('photos', id);
      }
    },
  };
}
