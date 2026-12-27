// Puts the pretend Google into the page when running `npm start`.
// In the browser console: fake.offline = true, fake.expire(), fake.tab('Entries').
import { createFakeGoogle, newState } from './fake-google.mjs';

const KEY = 'fake-google';
const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
const google = createFakeGoogle(saved?.state ?? newState());
for (const [id, url] of saved?.blobs ?? []) {
  const [head, data] = url.split(',');
  google.blobs.set(id, new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: head.slice(5, -7) }));
}

const toUrl = (blob) => new Promise((resolve) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.readAsDataURL(blob);
});
async function remember() {
  const blobs = await Promise.all([...google.blobs].map(async ([id, blob]) => [id, await toUrl(blob)]));
  localStorage.setItem(KEY, JSON.stringify({ state: google.state, blobs }));
}

let validToken = null;
let count = 0;
const realFetch = window.fetch.bind(window);
window.fake = {
  google, offline: false, popup: 'ok', signIns: 0, delay: 80,
  expire() { validToken = null; },
  tab: google.tab,
  reset() { localStorage.removeItem(KEY); },
  // Fills the diary with made-up days. Reload afterwards.
  async seed(years = 6) {
    const [sheet] = Object.values(google.state.sheets);
    const rows = (title) => sheet.find((tab) => tab.title === title).rows;
    const moods = ['calm', 'grateful,calm', 'tired', '', 'excited,loved,proud', 'stressed'];
    const stamp = '2020-01-01T00:00:00.000Z';
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 300 });
    const context = canvas.getContext('2d');
    for (const [i, colour] of ['#24506b', '#7a5a3a', '#4b6b45'].entries()) {
      context.fillStyle = colour;
      context.fillRect(0, 0, 400, 300);
      google.blobs.set(`seed-${i}`, await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp'); }));
      google.state.files[`seed-${i}`] = { id: `seed-${i}`, appProperties: { mydiary: 'photo' }, createdTime: 0 };
    }
    const picture = (i) => ({ id: `seed-${i % 3}`, thumb: `seed-${i % 3}`, w: 400, h: 300 });
    for (let i = 2; i < years * 365; i++) {
      if (i % 11 === 0) continue;
      const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const isMemory = i % 365 < 2;
      const photos = i % 5 && !isMemory ? [] : Array.from({ length: (i % 6) + 1 }, (_, n) => picture(i + n));
      const text = `Made-up text for day ${i}. ${'Walked, ate and rested. '.repeat(i % 40)}${i % 50 ? '' : 'Saw a lighthouse at the end.'}`;
      rows('Entries').push([`seed-e${i}`, date, i % 4 ? `Made-up day ${i}` : '', text, moods[i % 6], JSON.stringify(photos), stamp, stamp, 'app', '', '', '']);
      if (i % 3 === 0) rows('Gratitude').push([`seed-g${i}`, date, JSON.stringify(['good food', `friend number ${i}`]), '', stamp, stamp, 'app', '', '']);
    }
    await remember();
  },
};
window.fetch = async (url, init) => {
  if (!/^https:\/\/(www|sheets)\.googleapis\.com\//.test(url)) return realFetch(url, init);
  await new Promise((resolve) => setTimeout(resolve, window.fake.delay));
  if (window.fake.offline) throw new TypeError('offline');
  if (init.headers.Authorization !== `Bearer ${validToken}`) return google.failure(401, 'UNAUTHENTICATED');
  const response = await google.fetch(url, init);
  if (init.method && init.method !== 'GET') await remember();
  return response;
};
window.google = {
  accounts: {
    oauth2: {
      hasGrantedAllScopes: () => true,
      initTokenClient: (config) => ({
        requestAccessToken() {
          window.fake.signIns++;
          setTimeout(() => {
            if (window.fake.popup !== 'ok') return config.error_callback({ type: window.fake.popup });
            validToken = `fake-token-${++count}`;
            config.callback({ access_token: validToken, expires_in: 3600 });
          }, 100);
        },
      }),
    },
  },
};
