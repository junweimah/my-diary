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
