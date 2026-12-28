import { STORES } from '../docs/js/local-db.js';
import { createVault } from '../docs/js/vault.js';
import { createApi } from '../docs/js/google-api.js';
import { createCloud } from '../docs/js/cloud.js';
import { createJournal } from '../docs/js/journal.js';
import { AuthError } from '../docs/js/google-auth.js';

export function memoryDb() {
  const stores = Object.fromEntries(STORES.map((name) => [name, new Map()]));
  return {
    stores,
    get: async (store, key) => stores[store].get(key),
    put: async (store, key, value) => void stores[store].set(key, structuredClone(value)),
    delete: async (store, key) => void stores[store].delete(key),
    entries: async (store) => [...stores[store]],
    clear: async () => STORES.forEach((name) => stores[name].clear()),
  };
}

export const ACCOUNT = { id: 'account-1', email: 'someone@example.com' };
export const PIN = '246810';

// One phone or PC. Several devices can share the same fake Google.
export async function device(google, { db = memoryDb(), signedIn = true } = {}) {
  const session = { signedIn };
  const auth = {
    getToken() {
      if (!session.signedIn) throw new AuthError('expired');
      return 'token';
    },
    forget() { session.signedIn = false; },
  };
  const vault = createVault({ db, iterations: 1000 });
  if (await vault.isSetUp()) await vault.unlock(PIN);
  else await vault.setUp(PIN, ACCOUNT);
  const api = createApi({ auth, fetch: google.fetch, sleep: async () => {} });
  const cloud = createCloud({ api });
  const journal = createJournal({ vault, cloud, hasToken: () => session.signedIn });
  await journal.start();
  if (session.signedIn) await journal.sync();
  return { db, session, vault, journal, api, cloud };
}

export async function write(journal, date, changes) {
  const doc = journal.open(date);
  journal.edit(doc, changes);
  await journal.save(doc);
  return doc;
}

export const photo = (text = 'photo') => ({
  blob: new Blob([text], { type: 'image/webp' }), thumb: new Blob([`small ${text}`], { type: 'image/webp' }), w: 4, h: 3,
});
