// Made by scripts/build-sw.mjs. Don't edit docs/sw.js by hand.
// Keeps a copy of the app's own files so it opens offline. It never touches
// diary data or requests to Google.
const PREFIX = 'mydiary-app-';
const CACHE = `${PREFIX}dcac5aba9509`;
const FILES = {
  "app.webmanifest": "38d0ab56b58be02d6876050b3ef82184747b8b2c02e0c22e23563626e3f1d764",
  "css/app.css": "039ba0b79c7af55f8af830af85516f113bc3014313344a5c55f04e278cb6fd3a",
  "icons/icon-192.png": "d8a9e8b9e4e71c5680b97993f63c7f70ee66ee8a653e9507c1cbaf626e762c26",
  "icons/icon-512.png": "826774a4676acaff47ce37f0c5d5ef84ef699dfcd0ce6aa43dabd1123dc8db28",
  "icons/icon-maskable-512.png": "05d07a1975735bcd87a3a75f17ede0b6fdf3dc3fa8505acd3f7c67c49148a950",
  "icons/icon.svg": "cec55f01dddf77fa0258eecd21e5fd6d928a3dbcd0a7381cd62262828ed303a7",
  "index.html": "58fb2ea1624c0b74aba5ce233237f45d49ef91446024fc435b5c0c1efeb05f00",
  "js/cloud.js": "8377ab47748559a2050cb59ed1e6f6e9816fcc9196164881161e4cce5e7cc6ab",
  "js/config.js": "3cf8472dca2c38c45c875cf1ad504e079b1f692c79deaf6750e02a0e36fe1c55",
  "js/crypto.js": "546c1f4503336f529522823d6c24141496b3fc6801a15e3b24ab747882fb632c",
  "js/dates.js": "0cd50a384b85e2fdda0b50b4278b5a83b758b48b28e6a4e3bdaedb2585aa1d49",
  "js/google-api.js": "a4a27f2f96a0abd3d873d77189f46781a5eaf77aebeb8b8d0a66d7821e460919",
  "js/google-auth.js": "fbd58ba09065d46c575d12cdeda91665b492743a0cc7858524976c87a777d306",
  "js/journal.js": "56fbd62f3854bfecb5224e78008ec190d0c19d266305389eb0abcd305671f7f1",
  "js/local-db.js": "44e8c06f19b290f4ccccb89876296df42cfcafd466204d5b85638300f3ce1928",
  "js/main.js": "27a4a90ffd97338011581e2ceb239115f5419418551d55df96f931f2f7945c06",
  "js/moods.js": "7edf318e20fbcda1fae5ceb61b199ee4c5b92eed2a1f1db6d2f350ab0a8c7003",
  "js/photos.js": "e7dbd4bd454d3693ffeffc7445eb8f6d6eee27e299a42eb699a1e5ae586b5400",
  "js/search.js": "3929cfde2540b1f99d28992f665ffcf1b48d48a9ad3703f8c21970205ab7c69e",
  "js/ui.js": "d3a1fe74f3f14e0da9c24e5e04e9e653cd42775efe1bd12933fcfbec8fabb3f6",
  "js/vault.js": "53cae4b635b4b86691b8af85f6d05d8e24641737da1ecd10f002df81c3df5d26",
  "js/view-calendar.js": "15e99ac46f6d89fc12072d1dc6b35ce852bffc000b98357daecbdaca98d8d7f5",
  "js/view-day.js": "f842c4f211918bb4d7c1c42681daed2752ea67dbca13aae75fb588b9f903ac28",
  "js/view-editor.js": "bb3a64615c4a176765c01048d097edb6549bab4867d97f4ca562ddbbcd16bdf7",
  "js/view-home.js": "b4451ab6cfad832519be82053ce2855342b5731747af986ce5c04e25f0d41239",
  "js/view-lock.js": "44f51eb67be91d0659f955d8c475eadea8f99bc1b597be2e8270181d0d063551",
  "js/view-settings.js": "a7a7bf52bbc2cc3391c8c10f75e690985e523a2bdf1cd3dec88ce4ffb7004665"
};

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
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request.mode === 'navigate' ? 'index.html' : request, { ignoreSearch: true });
    return saved ?? fetch(request);
  })());
});
