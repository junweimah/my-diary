// Made by scripts/build-sw.mjs. Don't edit docs/sw.js by hand.
// Keeps a copy of the app's own files so it opens offline. It never touches
// diary data or requests to Google.
const PREFIX = 'mydiary-app-';
const CACHE = `${PREFIX}d31fec9b7c2f`;
const FILES = {
  "app.webmanifest": "173a03e70605b71805ea75c38cbe94381908b9ca1e283198fe219d984fe20dcb",
  "css/app.css": "7c1c835832a7edfee115a134825b05c30a37d34d52eb8afbe65400e3f3df7e42",
  "fonts/inter-latin-ext.woff2": "94a98d06adb9dec204fdd3e93b5f4358959297d6757c6643a48b780ee71ffe4b",
  "fonts/inter-latin.woff2": "547e20084dd8c790810ed9d511253308763e1843eaf701fcb2119e6f317074fc",
  "fonts/lora-latin-ext.woff2": "69106bfe3e8d32ceed93948e122c005df7777ba7140cef5a15405262959f39df",
  "fonts/lora-latin.woff2": "ed33b5f4174c5c7071be0e67eedb61b5e8646297b8df79ca721725bf04999e7c",
  "icons/icon-192.png": "b6af0d5b8a38f5019871ca13fca118c40e62071885f5b032d8bcf38be1c045e7",
  "icons/icon-512.png": "c43d8e9a6902c50e8d72e4ac2f5df6c0d182f3ed3f378087accc5a14fbb05421",
  "icons/icon-maskable-512.png": "5291a5c8e8f5ab8187971ddd8769d289e8e8bc4b1802412beadba50acdc40ac0",
  "icons/icon.svg": "0f2cb5312fd2d26ed8e3b67af4312fcf79c46fa16622f7d6d5bc631c91d50a76",
  "index.html": "e49abfabd792d710a078290fbcb15c809797eb11e612ff228bd3c07060969cb9",
  "js/cloud.js": "5787919c8c7606ba1b4c72bb4a86b9b6d55fcde1a569ad3fedba7a364abe140f",
  "js/config.js": "3cf8472dca2c38c45c875cf1ad504e079b1f692c79deaf6750e02a0e36fe1c55",
  "js/crypto.js": "546c1f4503336f529522823d6c24141496b3fc6801a15e3b24ab747882fb632c",
  "js/dates.js": "8a13c64a6009fc64ab7d8a05ddf7a7630df5fa59a572fc425f39c80cb4c6709c",
  "js/export-zip.js": "8282ba473245046c204e3016bf64a1b8b5fbdecd85c084e867ca5b47d4829f60",
  "js/export.js": "2669436d150202aea0079da984eefb6ac1588f8e2045347655077658c3c20bc3",
  "js/google-api.js": "b4cd8a255e4279075a8954a9c7797307b042921c04a12ac0b3ba15d1ba5b2a6f",
  "js/google-auth.js": "fbd58ba09065d46c575d12cdeda91665b492743a0cc7858524976c87a777d306",
  "js/import-check.js": "04e7cddc959ffbe9228ac252844659dd2f674249e7af8b0f2a07ddbc94bd23fe",
  "js/import-read.js": "ef5ac69c1b1095f272ea71af5b95a20288e7d03453eb10638e0d4c6b3dc649dd",
  "js/import-review.js": "e9043ad347e799a734dc61542b79e4fb020aa30806a440de6d64f52450c016d0",
  "js/import-rows.js": "2cc6a1bf651371a1c85b43bd03c990c133f7f890fa507941864725bb63883b0a",
  "js/import-run.js": "bb41f27ace2e631e1100088ddb61f45d1164f8f19fa0fdd4eefdd9a80f68d99d",
  "js/import-verify.js": "868ba46b071d6d38bf780c11b3de0acb56a319d312141f41159bb292fbd5cc5f",
  "js/import-zip.js": "16a62fdf27d0702702d0e94bc6c10f5919e26c84954bac47df469a700306996f",
  "js/journal.js": "d410a656d56ddeab462b941a430c1a283e1b07d5f8ffcb5411c727a50c3b20bf",
  "js/local-db.js": "44e8c06f19b290f4ccccb89876296df42cfcafd466204d5b85638300f3ce1928",
  "js/main.js": "9fd19c9bbc45f6423ef27377419ae56aac53c174e208186f355637a3cbef5501",
  "js/mood-line.js": "510d65687d5e3bbb7b808331e2c9ba36ab1b4d75e5632ba3ec2808f53660f476",
  "js/moods.js": "3ae6c3d814803acd42a5f5775433784b671346cac77cb8e78b223b5063cee22b",
  "js/photos.js": "5911fede4ddc210492ab163b32c43d618a2486619bd748ece77a5c0c97b843cb",
  "js/random-day.js": "1a1a6c13639b06a0bd0818a060004bb53574365c45133e24bc2959ea83d377d8",
  "js/recap.js": "5659b5cfc2e47af58bc37b713410e3dfb64961ae0e691b606b7080f91c2df88f",
  "js/search.js": "fc339cc362eefe8d0a8fc2b3465faee4b892c56a5c4fcfe869beda67c1ff525e",
  "js/shell.js": "d831b54ca790c699148f1a7b61969edfec43ba8de9330b553717010a10590612",
  "js/stats.js": "66c9ba153cf3b751ba88507b39c74ad5c4055dc865102a39ad19f08832ac520b",
  "js/theme.js": "ad44af181fb182939650cd2b9835eecdb90b5525c5e97e213dc5897bdd4022d3",
  "js/ui.js": "d002ab90b86fdb21f225215b7cf99cd1f89fcffeb064c8f03987bb11aa24d65b",
  "js/unused-photos.js": "cc343a4f903d860cf8239d8ba6c24636722558fc5dc3c5d3e0a848c512f18d15",
  "js/vault.js": "fcaed1f924d69130758bff7d9b887f13d4026605a9fc48cfad78690fc39508dd",
  "js/view-calendar.js": "6f1b971600659b6e5e1f5efcef78130c63f1098289296c6cd685a23d275ef28a",
  "js/view-day.js": "ce88b565761fdf5fa1fb7ec74cbbf316759d7f64613bd952a80e62ccef0ff934",
  "js/view-editor.js": "a3ef8f1a4af0a9de01f2a1f9a6c2cfaa9637d55d5e173e136991b2ba6ad1cb0c",
  "js/view-gallery.js": "747082332acdacd77cc03c27c9ac96fef1ffd05e7032e1d4cf5f9ebb67f4e4dc",
  "js/view-home.js": "31a77ee0d84d5a86e48ebabb1942aae14ac16575b1a53acb3bdc8463932749d9",
  "js/view-import-steps.js": "c58185bd025bfdabe8002be88410f25f1cc00db2857027446202183981cd0374",
  "js/view-import.js": "62f211a0eeacdf01f76b630360eb0f0b53a020204f0462199b3e67afce841b50",
  "js/view-lock.js": "167defc51b8bcd3be49f6ef321f8118cf8e9edceb9df8f9451abe8c78531af53",
  "js/view-mood-line.js": "779d75c82ce62c2c3f99bf6eef93136d9c142edf95dba999c3fa10056e0b6275",
  "js/view-photo.js": "2e6b0f3edc20bf9a91e5d86f44d340e7cf4deb25925cfdafcec2e554473cf7f5",
  "js/view-recap.js": "938d6ab9d4e20e44799fa973146de7e75732851df4af6185dcdd6de58cafd220",
  "js/view-review.js": "c11ebafcbe513a08441e5abd034aef670bb878aae4a45c46f97064f665f8e15a",
  "js/view-settings.js": "447c0bd1bd4bbce67c2c4884aa23681f1118fe057d70224d0345428a6c8210f7",
  "js/view-stats.js": "a6a982dcc05232bfb82cb06d2786ffe95473c1908f975e1105d36261f19fe783",
  "js/view-unused-photos.js": "fbf544dd8e49a3253e7ba74bcea7fedf170b13fc838c84ba6eecdf17139c057a"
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
  if (request.mode === 'navigate' && /\/demo(\.html)?$/.test(url.pathname)) return; // the demo is a page of its own
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request.mode === 'navigate' ? 'index.html' : request, { ignoreSearch: true });
    return saved ?? fetch(request);
  })());
});
