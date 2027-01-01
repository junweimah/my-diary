// Runs before the app on the demo page (demo.html). It gives the app a pretend Google with a made-up
// diary, and memory in place of everything a browser remembers. Reloading starts again from the beginning,
// and a real diary opened in the same browser is never read or changed.
import { createCloud } from '../cloud.js';
import { today } from '../dates.js';
import { createApi } from '../google-api.js';
import { STORES } from '../local-db.js';
import { ask, el } from '../ui.js';
import { makeDiary } from './diary.js';
import { createFakeGoogle } from './fake-google.js';
import { picture, readName } from './pictures.js';

const PIN = '246810';
const ACCOUNT = { id: 'account-1', email: 'demo@example.com' };
const THUMB_SIDE = 400;
const REPLY_MS = 60; // the real Google isn't instant either

// ---- memory in place of the browser's storage ----

const stores = Object.fromEntries(STORES.map((name) => [name, new Map()]));
const db = {
  get: async (store, key) => stores[store].get(key),
  put: async (store, key, value) => void stores[store].set(key, structuredClone(value)),
  delete: async (store, key) => void stores[store].delete(key),
  entries: async (store) => [...stores[store]],
  clear: async () => STORES.forEach((name) => stores[name].clear()),
};

// The theme and text size are kept in localStorage, which the real app on this address uses too.
const kept = new Map();
Object.defineProperty(window, 'localStorage', {
  value: {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, String(value)),
    removeItem: (key) => void kept.delete(key),
  },
});

// ---- the pretend Google ----

const google = createFakeGoogle();

// Pictures are drawn when they are first looked at.
async function draw({ scene, seed, isSmall }, { w, h }) {
  const scale = isSmall ? THUMB_SIDE / Math.max(w, h) : 1;
  const [width, height] = [Math.round(w * scale), Math.round(h * scale)];
  const url = URL.createObjectURL(new Blob([picture(scene, seed, width, height)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    canvas.getContext('2d').drawImage(image, 0, 0, width, height);
    return await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', 0.85); });
  } finally {
    URL.revokeObjectURL(url);
  }
}

const sizes = new Map();
window.fetch = async (url, init) => {
  await new Promise((resolve) => setTimeout(resolve, REPLY_MS));
  const id = new URL(url).pathname.split('/').pop();
  if (sizes.has(id) && !google.blobs.has(id)) google.blobs.set(id, await draw(readName(id), sizes.get(id)));
  return google.fetch(url, init);
};
window.google = {
  accounts: {
    oauth2: {
      hasGrantedAllScopes: () => true,
      initTokenClient: ({ callback }) => ({ requestAccessToken: () => setTimeout(() => callback({ access_token: 'demo', expires_in: 1e7 }), REPLY_MS) }),
    },
  },
};

async function fillDiary() {
  await createCloud({ api: createApi({ auth: { getToken: () => 'demo', forget() {} }, fetch: google.fetch }) }).connect(); // makes the empty Sheet and folders
  const [sheet] = Object.values(google.state.sheets);
  const rows = (title) => sheet.find((tab) => tab.title === title).rows;
  for (const { date, moods, title, content, photos, items, starred, firsts = [] } of makeDiary(today())) {
    const stamp = `${date}T13:30:00.000Z`;
    for (const { id, thumb, w, h } of photos) {
      for (const [file, tag] of [[id, 'photo'], [thumb, 'thumb']]) {
        sizes.set(file, { w, h });
        google.state.files[file] = { id: file, name: `${date}_${file}.webp`, mimeType: 'image/webp', parents: [], appProperties: { mydiary: tag }, trashed: false, createdTime: stamp };
      }
    }
    if (moods.length || title || content || photos.length) rows('Entries').push([`entry-${date}`, date, title, content, moods.join(','), JSON.stringify(photos), stamp, stamp, 'app', '', '', '', starred ? 'yes' : '', JSON.stringify(firsts)]);
    if (items.length) rows('Gratitude').push([`thanks-${date}`, date, JSON.stringify(items), '', stamp, stamp, 'app', '', '']);
  }
}

// ---- what the visitor is told ----

async function explain({ isFirst = false } = {}) {
  const again = await ask({
    title: 'This is a demo',
    body: [
      'Two years of an invented person\'s diary, with drawings for photos.',
      'Try anything: write, add a photo, change or delete. Nothing leaves this device, and reloading the page starts again.',
      'The real app keeps your diary in your own Google Drive.',
    ],
    actions: [!isFirst && { label: 'Start again', value: true }, { label: isFirst ? 'Look around' : 'Close', kind: '' }].filter(Boolean),
  });
  if (again) location.reload();
}

// Links to Google have nothing to open here.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href*=".google.com/"]');
  if (!link) return;
  event.preventDefault();
  ask({ title: link.textContent, body: 'In the real app this opens your own Google Drive, where you can always read your diary, even without the app. The demo has no Google Drive.', actions: [{ label: 'Close' }] });
});

window.mydiaryDemo = {
  db,
  async start(app) {
    await fillDiary();
    await app.finishSetup(PIN, ACCOUNT);
    document.body.append(el('button', { type: 'button', class: 'demo-badge', onclick: () => explain() }, el('span', { class: 'name' }, 'Demo'), el('span', { class: 'pin-hint' }, `Demo PIN: ${PIN}`)));
    // Not again after a reload, because by then they know.
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') explain({ isFirst: true });
  },
};
