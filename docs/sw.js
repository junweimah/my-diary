// Made by scripts/build-sw.mjs. Don't edit docs/sw.js by hand.
// Keeps a copy of the app's own files so it opens offline. It never touches
// diary data or requests to Google.
const PREFIX = 'mydiary-app-';
const CACHE = `${PREFIX}d82bc68aa0be`;
const FILES = {
  "app.webmanifest": "173a03e70605b71805ea75c38cbe94381908b9ca1e283198fe219d984fe20dcb",
  "css/app.css": "5376cc5552f745e753834a8bfd83f42a2712122a890ab4f59b8638d07e10ecd0",
  "fonts/inter-latin-ext.woff2": "94a98d06adb9dec204fdd3e93b5f4358959297d6757c6643a48b780ee71ffe4b",
  "fonts/inter-latin.woff2": "547e20084dd8c790810ed9d511253308763e1843eaf701fcb2119e6f317074fc",
  "fonts/lora-latin-ext.woff2": "69106bfe3e8d32ceed93948e122c005df7777ba7140cef5a15405262959f39df",
  "fonts/lora-latin.woff2": "ed33b5f4174c5c7071be0e67eedb61b5e8646297b8df79ca721725bf04999e7c",
  "icons/icon-192.png": "b6af0d5b8a38f5019871ca13fca118c40e62071885f5b032d8bcf38be1c045e7",
  "icons/icon-512.png": "c43d8e9a6902c50e8d72e4ac2f5df6c0d182f3ed3f378087accc5a14fbb05421",
  "icons/icon-maskable-512.png": "5291a5c8e8f5ab8187971ddd8769d289e8e8bc4b1802412beadba50acdc40ac0",
  "icons/icon.svg": "0f2cb5312fd2d26ed8e3b67af4312fcf79c46fa16622f7d6d5bc631c91d50a76",
  "index.html": "e49abfabd792d710a078290fbcb15c809797eb11e612ff228bd3c07060969cb9",
  "js/cloud.js": "78e7d864f610ffa600f70d183eaaa5b26aed82eb21232de0dbe5ced473b02c4c",
  "js/config.js": "3cf8472dca2c38c45c875cf1ad504e079b1f692c79deaf6750e02a0e36fe1c55",
  "js/crypto.js": "546c1f4503336f529522823d6c24141496b3fc6801a15e3b24ab747882fb632c",
  "js/dates.js": "8a13c64a6009fc64ab7d8a05ddf7a7630df5fa59a572fc425f39c80cb4c6709c",
  "js/export-zip.js": "8282ba473245046c204e3016bf64a1b8b5fbdecd85c084e867ca5b47d4829f60",
  "js/export.js": "23f262d9c9e4c0772cf73134b098445bcb9aaededee419d992b97ecea0bbebf0",
  "js/google-api.js": "b4cd8a255e4279075a8954a9c7797307b042921c04a12ac0b3ba15d1ba5b2a6f",
  "js/google-auth.js": "fbd58ba09065d46c575d12cdeda91665b492743a0cc7858524976c87a777d306",
  "js/highlights.js": "acb2b67d34a0a4034353baf2b9ce133f30ca85c1fa3ac00ebc070fa394f94067",
  "js/import-check.js": "04e7cddc959ffbe9228ac252844659dd2f674249e7af8b0f2a07ddbc94bd23fe",
  "js/import-read.js": "ef5ac69c1b1095f272ea71af5b95a20288e7d03453eb10638e0d4c6b3dc649dd",
  "js/import-review.js": "627bb4f3fd737a12bf0df3378edc0432789a3fd8cb0cec7d6f0ab6e8b886493c",
  "js/import-rows.js": "2cc6a1bf651371a1c85b43bd03c990c133f7f890fa507941864725bb63883b0a",
  "js/import-run.js": "bb41f27ace2e631e1100088ddb61f45d1164f8f19fa0fdd4eefdd9a80f68d99d",
  "js/import-verify.js": "868ba46b071d6d38bf780c11b3de0acb56a319d312141f41159bb292fbd5cc5f",
  "js/import-zip.js": "16a62fdf27d0702702d0e94bc6c10f5919e26c84954bac47df469a700306996f",
  "js/journal.js": "ef2f97660801256c2456dd4179ab1ca4ceb751484b964804bedabfc3c35f24e4",
  "js/local-db.js": "44e8c06f19b290f4ccccb89876296df42cfcafd466204d5b85638300f3ce1928",
  "js/main.js": "f4bbb04abdb2adbfa921d72d32495edffff771344566ff39ff04b3f05b0e0d14",
  "js/mood-line.js": "510d65687d5e3bbb7b808331e2c9ba36ab1b4d75e5632ba3ec2808f53660f476",
  "js/moods.js": "3ae6c3d814803acd42a5f5775433784b671346cac77cb8e78b223b5063cee22b",
  "js/photos.js": "5911fede4ddc210492ab163b32c43d618a2486619bd748ece77a5c0c97b843cb",
  "js/random-day.js": "1a1a6c13639b06a0bd0818a060004bb53574365c45133e24bc2959ea83d377d8",
  "js/recap.js": "b7edd74edc90f73ad65d5ae1419a0da809ece581d8aa9c07766fa32512bae1a2",
  "js/search.js": "4c2997fb6c72fa894ced6ba730f1e3650055dafa550c0121929a051015035684",
  "js/shell.js": "83f9643ffe4eeebe81e78a9b2202b774326e1849085bb88fd68ef3acf2aedf6d",
  "js/side-reader.js": "38e1d73af8fa4aea2991e969511f0cbd5bf16bd2fe4cb20fb42f0ae0b4cdd23b",
  "js/stats.js": "66c9ba153cf3b751ba88507b39c74ad5c4055dc865102a39ad19f08832ac520b",
  "js/theme.js": "ad44af181fb182939650cd2b9835eecdb90b5525c5e97e213dc5897bdd4022d3",
  "js/ui.js": "17b6148f9037e8b2900acb2c807baa48fed82838d31092c7596306d9806d2d6d",
  "js/unused-photos.js": "cc343a4f903d860cf8239d8ba6c24636722558fc5dc3c5d3e0a848c512f18d15",
  "js/vault.js": "393e51f6b052e7a7742002e7bd68696a17ee14b226ec3c73cbe6845d409a4fd3",
  "js/view-calendar.js": "f976d7f52e4f9e299fa8b541bea7f5d80a6e7bef0216d7abc5770e33915188b6",
  "js/view-day.js": "1e9083db68549ab9883902c620ed26efaa220a2c64f15657831b0e9b957ee2f9",
  "js/view-editor.js": "b5a58458de3cf62e72f26635273ce8dbff37f2b1fe8acd014de68abadb652507",
  "js/view-finder.js": "a06879a667b94702ac61083379709895b9cca0c0c0b286a6860d381c6b0d3a21",
  "js/view-gallery.js": "747082332acdacd77cc03c27c9ac96fef1ffd05e7032e1d4cf5f9ebb67f4e4dc",
  "js/view-highlights.js": "5b70842be51b4cf810d7b594948db0cc5f9ea35296d97fba250dfc80d964d7d1",
  "js/view-home.js": "6c8720d501de8d575f6fd468bb028d03765e71789c72e89579a22446da9fb6f1",
  "js/view-import-steps.js": "c58185bd025bfdabe8002be88410f25f1cc00db2857027446202183981cd0374",
  "js/view-import.js": "62f211a0eeacdf01f76b630360eb0f0b53a020204f0462199b3e67afce841b50",
  "js/view-lock.js": "167defc51b8bcd3be49f6ef321f8118cf8e9edceb9df8f9451abe8c78531af53",
  "js/view-mood-line.js": "779d75c82ce62c2c3f99bf6eef93136d9c142edf95dba999c3fa10056e0b6275",
  "js/view-photo.js": "2e6b0f3edc20bf9a91e5d86f44d340e7cf4deb25925cfdafcec2e554473cf7f5",
  "js/view-recap.js": "19e9d11b0f68ca7233aeaec91b067aed619e447b3bef792062d4e806aea12006",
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
