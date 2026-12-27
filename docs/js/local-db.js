// A thin wrapper around the browser's IndexedDB. Named with the "mydiary-"
// prefix because all sites on one github.io address share browser storage.

const NAME = 'mydiary-db';
export const STORES = ['meta', 'docs', 'photos'];

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function openDb() {
  const opening = indexedDB.open(NAME, 1);
  opening.onupgradeneeded = () => STORES.forEach((name) => opening.result.createObjectStore(name));
  const db = await done(opening);

  const write = (name, action) => new Promise((resolve, reject) => {
    const tx = db.transaction(name, 'readwrite');
    action(tx);
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });

  return {
    get: (store, key) => done(db.transaction(store).objectStore(store).get(key)),
    put: (store, key, value) => write(store, (tx) => tx.objectStore(store).put(value, key)),
    delete: (store, key) => write(store, (tx) => tx.objectStore(store).delete(key)),
    async entries(store) {
      const source = db.transaction(store).objectStore(store);
      const [keys, values] = await Promise.all([done(source.getAllKeys()), done(source.getAll())]);
      return keys.map((key, i) => [key, values[i]]);
    },
    clear: () => write(STORES, (tx) => STORES.forEach((name) => tx.objectStore(name).clear())),
  };
}
