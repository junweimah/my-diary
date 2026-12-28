// Made by scripts/build-sw.mjs. Don't edit docs/sw.js by hand.
// Keeps a copy of the app's own files so it opens offline. It never touches
// diary data or requests to Google.
const PREFIX = 'mydiary-app-';
const CACHE = `${PREFIX}8772e393a4cc`;
const FILES = {
  "app.webmanifest": "173a03e70605b71805ea75c38cbe94381908b9ca1e283198fe219d984fe20dcb",
  "css/app.css": "a8b3a3acb4a90293c00a4549160f7ea67cd5dd0e6f1764cda119400122c630c4",
  "fonts/inter-latin-ext.woff2": "94a98d06adb9dec204fdd3e93b5f4358959297d6757c6643a48b780ee71ffe4b",
  "fonts/inter-latin.woff2": "547e20084dd8c790810ed9d511253308763e1843eaf701fcb2119e6f317074fc",
  "fonts/lora-latin-ext.woff2": "69106bfe3e8d32ceed93948e122c005df7777ba7140cef5a15405262959f39df",
  "fonts/lora-latin.woff2": "ed33b5f4174c5c7071be0e67eedb61b5e8646297b8df79ca721725bf04999e7c",
  "icons/icon-192.png": "b6af0d5b8a38f5019871ca13fca118c40e62071885f5b032d8bcf38be1c045e7",
  "icons/icon-512.png": "c43d8e9a6902c50e8d72e4ac2f5df6c0d182f3ed3f378087accc5a14fbb05421",
  "icons/icon-maskable-512.png": "5291a5c8e8f5ab8187971ddd8769d289e8e8bc4b1802412beadba50acdc40ac0",
  "icons/icon.svg": "0f2cb5312fd2d26ed8e3b67af4312fcf79c46fa16622f7d6d5bc631c91d50a76",
  "index.html": "e49abfabd792d710a078290fbcb15c809797eb11e612ff228bd3c07060969cb9",
  "js/cloud.js": "15744144e2157835d38b848c472291995f1b9fe872f9cb4f7d1ee77e2656dc7e",
  "js/config.js": "3cf8472dca2c38c45c875cf1ad504e079b1f692c79deaf6750e02a0e36fe1c55",
  "js/crypto.js": "546c1f4503336f529522823d6c24141496b3fc6801a15e3b24ab747882fb632c",
  "js/dates.js": "8a13c64a6009fc64ab7d8a05ddf7a7630df5fa59a572fc425f39c80cb4c6709c",
  "js/export-zip.js": "8282ba473245046c204e3016bf64a1b8b5fbdecd85c084e867ca5b47d4829f60",
  "js/export.js": "2669436d150202aea0079da984eefb6ac1588f8e2045347655077658c3c20bc3",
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
  "js/main.js": "60ffd033d0b52758178af3b858efe9dd8591ca21c2ec4b4aaabb942f4c810205",
  "js/moods.js": "9f4099001a0b1aaf36dbd086e7f27afd0709da2b31f4d9afa04b6788b74ccba2",
  "js/photos.js": "5911fede4ddc210492ab163b32c43d618a2486619bd748ece77a5c0c97b843cb",
  "js/search.js": "739371b49bff8d8f791a41f349a548ec940c23df5fc17f0331a1c82eb0f7e6c3",
  "js/shell.js": "0510cfa41f8269d6fa483400620387440608c8223172596f48b6553b4f7a0524",
  "js/stats.js": "d3bcf5722cca4ab37098ee40f2d1769180a5e5c14fc0c14758e1ebeb7e2a100c",
  "js/theme.js": "5ea2b323b15a67b5205d4e83684fc33984b70acfe05368567a4f0bbaf2adb19d",
  "js/ui.js": "002653b2dac6908ae3b9740f763d040e963ec9f7c5289bc16f82d9b77528d291",
  "js/vault.js": "fcaed1f924d69130758bff7d9b887f13d4026605a9fc48cfad78690fc39508dd",
  "js/view-calendar.js": "4449522ba517436e8c323a64b9039b93d757559e868831e2b59727f6d0f14479",
  "js/view-day.js": "23d9c1bf21037eb705e2edabb66bcd02ee8323cd1d4b0e29e3adfacb139beb39",
  "js/view-editor.js": "b2638075a6979e0cf8f293ade74ed7f9243f7e89f178aae9fc2fe611421d3280",
  "js/view-home.js": "487f7e7d1c68cc78d48ebfec4ec95ee6949a828dde0624586997b1b78499c45f",
  "js/view-import-steps.js": "71fcafad7c841e3971efcc7d9059421a235a6946a8965eac449ce45d2acd8a27",
  "js/view-import.js": "0241b5bc9e5bfe0f89fd5c99e069ebc573ba926c4e73daaafcc8e958e6acf396",
  "js/view-lock.js": "e84372d626ec6690560c29584fd6ac39f440675115d686d3c1bb053eccc504b2",
  "js/view-review.js": "b6f9db5b813a24066244b4626cc08d14774ff123bde357a361107b17f7be16b3",
  "js/view-settings.js": "2836ecbce416c1e04204e472e6251397ba058218a5ef9fcf24e22844e575608e",
  "js/view-stats.js": "d02bda5d95ca024724e2e42d042d1ccd943471f8a3bcd621452c2ecefda8003d"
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
