// Made by scripts/build-sw.mjs. Don't edit docs/sw.js by hand.
// Keeps a copy of the app's own files so it opens offline. It never touches
// diary data or requests to Google.
const PREFIX = 'mydiary-app-';
const CACHE = `${PREFIX}309cb6217bfe`;
const FILES = {
  "app.webmanifest": "38d0ab56b58be02d6876050b3ef82184747b8b2c02e0c22e23563626e3f1d764",
  "css/app.css": "3f37bb75a809db817b0054ad849d9ca906b17855d6ce0a96a1ac18c2e142bcd9",
  "icons/icon-192.png": "d8a9e8b9e4e71c5680b97993f63c7f70ee66ee8a653e9507c1cbaf626e762c26",
  "icons/icon-512.png": "826774a4676acaff47ce37f0c5d5ef84ef699dfcd0ce6aa43dabd1123dc8db28",
  "icons/icon-maskable-512.png": "05d07a1975735bcd87a3a75f17ede0b6fdf3dc3fa8505acd3f7c67c49148a950",
  "icons/icon.svg": "cec55f01dddf77fa0258eecd21e5fd6d928a3dbcd0a7381cd62262828ed303a7",
  "index.html": "58fb2ea1624c0b74aba5ce233237f45d49ef91446024fc435b5c0c1efeb05f00",
  "js/cloud.js": "15744144e2157835d38b848c472291995f1b9fe872f9cb4f7d1ee77e2656dc7e",
  "js/config.js": "3cf8472dca2c38c45c875cf1ad504e079b1f692c79deaf6750e02a0e36fe1c55",
  "js/crypto.js": "546c1f4503336f529522823d6c24141496b3fc6801a15e3b24ab747882fb632c",
  "js/dates.js": "8a13c64a6009fc64ab7d8a05ddf7a7630df5fa59a572fc425f39c80cb4c6709c",
  "js/google-api.js": "8e8ab05266f937bf09000bb10c813a172d8145e116ad8f63008835e77188124d",
  "js/google-auth.js": "fbd58ba09065d46c575d12cdeda91665b492743a0cc7858524976c87a777d306",
  "js/import-check.js": "8ab4558f7328dd2ecf0b2dfd7d442fffc41c2f5dd29db4a893fd341d0172b090",
  "js/import-read.js": "67469fffda871a366d79f1f8e399c79578b16d352c1b871618503ca4f5e135ba",
  "js/import-review.js": "1b07a036254c2da322e38aaa77a9b2e050978483f7f953c1dcb3b8333e529856",
  "js/import-rows.js": "6f8041643c051daa77f6edd4c28d20e107f70947aec2112db2f6d1b8880229e5",
  "js/import-run.js": "bb41f27ace2e631e1100088ddb61f45d1164f8f19fa0fdd4eefdd9a80f68d99d",
  "js/import-verify.js": "868ba46b071d6d38bf780c11b3de0acb56a319d312141f41159bb292fbd5cc5f",
  "js/import-zip.js": "16a62fdf27d0702702d0e94bc6c10f5919e26c84954bac47df469a700306996f",
  "js/journal.js": "afc4958dfbe6bc99026663613d51d629f921b589253cb31a53847c2c64897c1e",
  "js/local-db.js": "44e8c06f19b290f4ccccb89876296df42cfcafd466204d5b85638300f3ce1928",
  "js/main.js": "19ef3c0f7fe46bdf8b78f1c4d1b9ef999492b9e2cef2d5e116dd8b101cc5e5a7",
  "js/moods.js": "7edf318e20fbcda1fae5ceb61b199ee4c5b92eed2a1f1db6d2f350ab0a8c7003",
  "js/photos.js": "5911fede4ddc210492ab163b32c43d618a2486619bd748ece77a5c0c97b843cb",
  "js/search.js": "739371b49bff8d8f791a41f349a548ec940c23df5fc17f0331a1c82eb0f7e6c3",
  "js/ui.js": "5ef97325d7d3910ae90a39d60bc91d924f0ae6ba69348119ce893bfe0e49762c",
  "js/vault.js": "fcaed1f924d69130758bff7d9b887f13d4026605a9fc48cfad78690fc39508dd",
  "js/view-calendar.js": "4d5716091bea1e0f4395ec8d132a43d27bb0d09231525a17bb78e6a5eb94617c",
  "js/view-day.js": "3f4f6279093e2416d6c8460b6ea9b8b744f8448c7416f1f906ac6acf3baed6db",
  "js/view-editor.js": "b2638075a6979e0cf8f293ade74ed7f9243f7e89f178aae9fc2fe611421d3280",
  "js/view-home.js": "c033ab96480fb4808943ed884897b9b320d9debf0a73ef6adb7580f0507a926d",
  "js/view-import-steps.js": "71fcafad7c841e3971efcc7d9059421a235a6946a8965eac449ce45d2acd8a27",
  "js/view-import.js": "0241b5bc9e5bfe0f89fd5c99e069ebc573ba926c4e73daaafcc8e958e6acf396",
  "js/view-lock.js": "e84372d626ec6690560c29584fd6ac39f440675115d686d3c1bb053eccc504b2",
  "js/view-review.js": "b6f9db5b813a24066244b4626cc08d14774ff123bde357a361107b17f7be16b3",
  "js/view-settings.js": "a6ed39921227d5f02b224f8e975da3c81d50cabb5bad3465b2fad9c6b68351cc"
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
