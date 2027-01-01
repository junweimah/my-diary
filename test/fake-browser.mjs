// Puts the pretend Google into the page when running `npm start`.
// In the browser console: fake.offline = true, fake.expire(), fake.tab('Entries').
import { createFakeGoogle, newState } from './fake-google.mjs';
import { diaryTxt, diaryZip, gratitudeCsv, malaysia } from './made-up-backup.mjs';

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
    const moods = ['calm', 'grateful,calm', 'tired', '', 'excited,loved,joyful', 'stressed'];
    const stamp = '2020-01-01T00:00:00.000Z';
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 300 });
    const context = canvas.getContext('2d');
    for (const [i, colour] of ['#24506b', '#7a5a3a', '#4b6b45'].entries()) {
      context.fillStyle = colour;
      context.fillRect(0, 0, 400, 300);
      google.blobs.set(`seed-${i}`, await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp'); }));
      google.state.files[`seed-${i}`] = { id: `seed-${i}`, name: `seed_${i}.webp`, appProperties: { mydiary: 'photo' }, createdTime: '2020-01-01T00:00:00.000Z' };
    }
    const picture = (i) => ({ id: `seed-${i % 3}`, thumb: `seed-${i % 3}`, w: 400, h: 300 });
    for (let i = 2; i < years * 365; i++) {
      if (i % 11 === 0) continue;
      const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const isMemory = i % 365 < 2;
      const photos = i % 5 && !isMemory ? [] : Array.from({ length: (i % 6) + 1 }, (_, n) => picture(i + n));
      const text = `Made-up text for day ${i}. ${'Walked, ate and rested. '.repeat(i % 40)}${i % 50 ? '' : 'Saw a lighthouse at the end.'}`;
      rows('Entries').push([`seed-e${i}`, date, i % 4 ? `Made-up day ${i}` : '', text, moods[i % 6], JSON.stringify(photos), stamp, stamp, 'app', '', '', '', i % 40 === 5 ? 'yes' : '', i % 60 === 7 ? JSON.stringify([`Did thing ${i}`]) : '']);
      if (i % 3 === 0) rows('Gratitude').push([`seed-g${i}`, date, JSON.stringify(['good food', `friend number ${i}`]), '', stamp, stamp, 'app', '', '']);
    }
    await remember();
  },
  // Puts a made-up old backup into the "Choose files" box of the import page.
  async backup(days = 400) {
    const pictures = [];
    for (const [w, h] of [[1600, 1200], [900, 1600], [3000, 2000]]) {
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const context = canvas.getContext('2d');
      for (let i = 0; i < 300; i++) {
        context.fillStyle = `hsl(${(i * 47) % 360} 40% 50%)`;
        context.fillRect((i * 331) % w, (i * 197) % h, w / 8, h / 8);
      }
      const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.95); });
      pictures.push(new Uint8Array(await blob.arrayBuffer()));
    }
    const dates = Array.from({ length: days }, (_, i) => new Date(Date.now() - (i + 2) * 86_400_000).toISOString().slice(0, 10));
    const entries = dates.map((date, i) => ({ date, time: i % 40 === 3 ? '23:40' : '21:00', title: i % 4 ? `Made-up day ${i}` : '', content: `Made-up text ${i}. `.repeat(1 + (i % 30)), mood: ['mood_basic_001', 'mood_basic_002', 'mood_cute_010', ''][i % 4] }))
      .filter((_, i) => i % 30 !== 9);
    entries.push({ ...entries[20], time: '22:10', title: 'Second entry on this day', content: 'Written a day late.' }, { ...entries[7], date: entries[8].date, title: 'Two\nlines', content: 'Another.' });
    const zips = await Promise.all(entries.map((entry, i) => diaryZip({
      ...entry, created: malaysia(entry.date, entry.time), folder: `default_diary_${i}`,
      ...(i === 12 ? { photos: ['photo.webp', 'gone.webp'] } : {}),
    }, i % 5 === 2 ? { 'photo.webp': i === 47 ? 'broken' : pictures[i % 3] } : {})));
    const txt = diaryTxt(entries.filter((_, i) => i !== 5).map((entry, i) => (i === 60 ? { ...entry, date: '2019-05-05' } : entry)));
    const csv = gratitudeCsv(dates.map((date, i) => [date, `good food\r\n\r\nfriend ${i}`]));
    const transfer = new DataTransfer();
    for (const { name, blob } of [...zips, { name: 'all.txt', blob: new Blob([txt]) }, { name: 'gratitude.csv', blob: new Blob([csv]) }]) transfer.items.add(new File([blob], name));
    const input = document.querySelector('input[type=file][accept*=zip]');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    return transfer.files.length;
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
