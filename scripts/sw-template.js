// Made by scripts/build-sw.mjs. Don't edit docs/sw.js by hand.
// Keeps a copy of the app's own files so it opens offline. It never touches
// diary data or requests to Google.
const PREFIX = 'mydiary-app-';
const CACHE = `${PREFIX}__VERSION__`;
const FILES = __FILES__;

async function fetchChecked(path, expected) {
  const response = await fetch(path, { cache: 'reload' });
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer()));
  const actual = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  // Right after an update, GitHub may still serve some old files. Refusing them
  // means the previous version keeps working until all new files are ready.
  if (!response.ok || actual !== expected) throw new Error(`${path} is not up to date yet`);
  return [path, response];
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const files = await Promise.all(Object.entries(FILES).map(([path, hash]) => fetchChecked(path, hash)));
    const cache = await caches.open(CACHE);
    await Promise.all(files.map(([path, response]) => cache.put(path, response)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Other sites on the same github.io address share this storage: only remove our own.
    const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate' && /\/demo(\.html)?$/.test(url.pathname)) return; // the demo is a page of its own
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request.mode === 'navigate' ? 'index.html' : request, { ignoreSearch: true });
    return saved ?? fetch(request);
  })());
});
