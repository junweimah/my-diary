// Made by scripts/build-sw.mjs. Don't edit docs/sw.js by hand.
// Keeps a copy of the app's own files so it opens offline. It never touches
// diary data or requests to Google.
const PREFIX = 'mydiary-app-';
const CACHE = `${PREFIX}923e806faf91`;
const FILES = {
  "app.webmanifest": "38d0ab56b58be02d6876050b3ef82184747b8b2c02e0c22e23563626e3f1d764",
  "css/app.css": "e69647091b7bc35c2c150896cfdc7dfdacaf77c215e597ca04f514fbdf7107e6",
  "icons/icon-192.png": "d8a9e8b9e4e71c5680b97993f63c7f70ee66ee8a653e9507c1cbaf626e762c26",
  "icons/icon-512.png": "826774a4676acaff47ce37f0c5d5ef84ef699dfcd0ce6aa43dabd1123dc8db28",
  "icons/icon-maskable-512.png": "05d07a1975735bcd87a3a75f17ede0b6fdf3dc3fa8505acd3f7c67c49148a950",
  "icons/icon.svg": "cec55f01dddf77fa0258eecd21e5fd6d928a3dbcd0a7381cd62262828ed303a7",
  "index.html": "58fb2ea1624c0b74aba5ce233237f45d49ef91446024fc435b5c0c1efeb05f00",
  "js/cloud.js": "8377ab47748559a2050cb59ed1e6f6e9816fcc9196164881161e4cce5e7cc6ab",
  "js/config.js": "3cf8472dca2c38c45c875cf1ad504e079b1f692c79deaf6750e02a0e36fe1c55",
  "js/crypto.js": "546c1f4503336f529522823d6c24141496b3fc6801a15e3b24ab747882fb632c",
  "js/dates.js": "16e7a2d0c0e83f7acb5bf410f234dae8a19b6011793924ff41808e3602ae5ae0",
  "js/google-api.js": "a4a27f2f96a0abd3d873d77189f46781a5eaf77aebeb8b8d0a66d7821e460919",
  "js/google-auth.js": "fbd58ba09065d46c575d12cdeda91665b492743a0cc7858524976c87a777d306",
  "js/import-check.js": "9a044a92754d646b2343f7439b56ebfb047985773c9d3311279588fd574ec750",
  "js/import-read.js": "0f302e5a1c6a56b0b75cb892e5b64e7803d25784579e422654ba42677a875835",
  "js/import-zip.js": "16a62fdf27d0702702d0e94bc6c10f5919e26c84954bac47df469a700306996f",
  "js/journal.js": "b218351270156a99eeefb359c7e4bf5987d03eadf74faf9b156d30570b2f9b09",
  "js/local-db.js": "44e8c06f19b290f4ccccb89876296df42cfcafd466204d5b85638300f3ce1928",
  "js/main.js": "2e6cee7ef24606267367288df930fcf96aa78a6907075bc32a63d8022e55b9a2",
  "js/moods.js": "7edf318e20fbcda1fae5ceb61b199ee4c5b92eed2a1f1db6d2f350ab0a8c7003",
  "js/photos.js": "c51aaa9b1c361109d2762a7e5f66977e240543345eb21e46e62d907fbc35b2fc",
  "js/search.js": "739371b49bff8d8f791a41f349a548ec940c23df5fc17f0331a1c82eb0f7e6c3",
  "js/ui.js": "fc5a4073ee1bc45224e3c68537b8c4bf46a9fe86b55ba311d54102d8559198f7",
  "js/vault.js": "17021add58c5a111c4261156fcec557f721c11d6a982ce893c13e8777a8c127f",
  "js/view-calendar.js": "4d5716091bea1e0f4395ec8d132a43d27bb0d09231525a17bb78e6a5eb94617c",
  "js/view-day.js": "2b73b0dee0947e5e8577e8ddce089c2a263aa1d82a5735d66e3a0cc158469d78",
  "js/view-editor.js": "b2638075a6979e0cf8f293ade74ed7f9243f7e89f178aae9fc2fe611421d3280",
  "js/view-home.js": "b92cca06f27d1bfd71a57ad84525a7ec472460f4db21417675de5c437f61a8d8",
  "js/view-import.js": "41299e087409f13051f40197b049bfcd2a1335834460f75882c57f6243838cc5",
  "js/view-lock.js": "e84372d626ec6690560c29584fd6ac39f440675115d686d3c1bb053eccc504b2",
  "js/view-settings.js": "fefe61f873a080419c5645f5f51e1d79f87751ce2005ef246e9569b88ae09634"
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
