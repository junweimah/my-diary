import { GOOGLE_CLIENT_ID, GOOGLE_SCOPE } from './config.js';
import { AuthError, createAuth, loadGoogleScript } from './google-auth.js';
import { ApiError, OfflineError, createApi } from './google-api.js';
import { createCloud } from './cloud.js';
import { createJournal } from './journal.js';
import { openDb } from './local-db.js';
import { createVault } from './vault.js';
import { STARTER_MOODS } from './moods.js';
import { homeView } from './view-home.js';
import { calendarView } from './view-calendar.js';
import { dayView } from './view-day.js';
import { editorView } from './view-editor.js';
import { settingsView } from './view-settings.js';
import { importView } from './view-import.js';
import { reviewView } from './view-review.js';
import { statsView } from './view-stats.js';
import { recapView, recapsView } from './view-recap.js';
import { highlightsView } from './view-highlights.js';
import { finderView } from './view-finder.js';
import { highlightsOf } from './highlights.js';
import { pickRandomDay } from './random-day.js';
import { createShell } from './shell.js';
import { createExporter } from './export.js';
import { createImporter } from './import-run.js';
import { createReview } from './import-review.js';
import { createUnusedPhotos } from './unused-photos.js';
import { preparePhoto, withImageType } from './photos.js';
import { lockView, setupView } from './view-lock.js';

const LOCK_AFTER_MS = 5 * 60_000;
const REFRESH_AFTER_MS = 2 * 60_000;

const AUTH_MESSAGES = {
  script_blocked: 'Google sign-in could not load. Check your internet connection or ad blocker.',
  popup_failed_to_open: 'Your browser blocked the Google window. Allow pop-ups for this site, or tap Reconnect.',
  popup_closed: 'The Google window closed before sign-in finished.',
  access_denied: 'Google sign-in was cancelled or not allowed for this account.',
  permission_missing: 'The app needs permission for the Drive files it creates. Try again and allow it.',
  wrong_account: 'That is a different Google account from the one this diary uses.',
  expired: 'Your Google sign-in has expired.',
};

// "mood_basic_002" from the old app reads as "Old mood 002" until it is given a meaning.
const oldMoodName = (id) => (id.startsWith('mood_') ? `Old mood ${id.slice(5).replace(/^basic_/, '').replaceAll('_', ' ')}` : id);

// Set by js/demo/start.js on the demo page (demo.html) only. The real app never has it.
const demo = window.mydiaryDemo ?? null;

const root = document.getElementById('app');
const photoUrls = new Map();
let auth = null;
let view = null;
let unlocked = false;
let isCovered = false; // the PIN screen is up while an import or export carries on behind it
let hiddenAt = 0;
let lockTimer;
let lastSync = 0;
const scrolls = {}; // where the entry list, the calendar, the highlights, the stats and the recaps were left

// Google's script may not have loaded yet, for example when offline.
const authNow = {
  getToken() {
    if (!auth) throw new AuthError('expired');
    return auth.getToken();
  },
  forget: () => auth?.forget(),
};
const hasToken = () => Boolean(auth?.hasToken());

const vault = createVault({ db: demo?.db ?? await openDb() });
const api = createApi({ auth: authNow });
// Refreshes the frame and whatever screen is open.
function onChange() {
  if (!unlocked) return view?.update?.();
  shell.update();
  view?.update?.();
}
const cloud = createCloud({ api });
const journal = createJournal({ vault, cloud, hasToken, onChange });
const importer = createImporter({ vault, cloud, journal, onChange, preparePhoto: async (blob) => preparePhoto(await withImageType(blob)) });

// Screens inside the app sit in the frame. The PIN screens have no route and fill the page.
function show(next, route = null) {
  view?.destroy?.();
  view = next;
  if (!route) return root.replaceChildren(next.el);
  shell.show(next, route);
  if (root.firstChild !== shell.el) root.replaceChildren(shell.el);
  shell.update();
}

function toPlace() {
  const place = scrolls[view.name];
  window.scrollTo(0, place ? place + shell.offset : 0);
}

function render(route) {
  if (view?.name) scrolls[view.name] = Math.max(0, window.scrollY - shell.offset);
  if (route.view === 'day') {
    const next = dayView(app, route);
    show(next, route);
    if (!next.exists) return history.back(); // deleted since, so skip past it
  } else if (route.view === 'editor') show(editorView(app, route), route);
  else if (route.view === 'calendar') show(Object.assign(calendarView(app), { name: 'calendar' }), route);
  else if (route.view === 'highlights') show(Object.assign(highlightsView(app), { name: 'highlights' }), route);
  else if (route.view === 'finder') show(finderView(app), route);
  else if (route.view === 'stats') show(Object.assign(statsView(app), { name: 'stats' }), route);
  else if (route.view === 'recaps') show(Object.assign(recapsView(app), { name: 'recaps' }), route);
  else if (route.view === 'recap') show(Object.assign(recapView(app, route), { name: `recap ${route.month}` }), route);
  else if (route.view === 'settings') show(settingsView(app), route);
  else if (route.view === 'import') show(importView(app), route);
  else if (route.view === 'review') show(reviewView(app), route);
  else show(Object.assign(homeView(app, route), { name: route.search ? 'search' : 'home' }), { ...route, view: 'home' });
  toPlace();
  view.ready?.();
}

let preparing = null;
function prepareGoogle() {
  preparing ??= loadGoogleScript().then((oauth2) => {
    auth = createAuth({ oauth2, clientId: GOOGLE_CLIENT_ID, scope: GOOGLE_SCOPE });
  }).catch((error) => {
    preparing = null; // so the next tap tries again
    throw error;
  });
  return preparing;
}

const app = {
  isDemo: Boolean(demo), vault, journal, authMessage: '', email: '', places: null, backup: null,
  importer, review: createReview({ journal }), listPhotoIds: cloud.listPhotoIds,
  unusedPhotos: createUnusedPhotos({ journal, cloud, vault }),

  describe(error) {
    if (error instanceof AuthError) return AUTH_MESSAGES[error.code] ?? `Google sign-in failed (${error.message}).`;
    if (error instanceof ApiError && error.isDisabled) return 'Google Drive is not switched on in Google Cloud.';
    if (error instanceof OfflineError) return 'Could not reach Google. Check your internet connection.';
    return error.message;
  },

  // Screens are kept in the browser's history so the phone's Back button works.
  go(route, { replace = false } = {}) {
    // A recap opens at its start. Only going back returns to where it was left.
    if (route.view === 'recap') delete scrolls[`recap ${route.month}`];
    if (route.view === 'recaps') delete scrolls.recaps;
    history[replace ? 'replaceState' : 'pushState'](route, '');
    render(route);
  },
  back: () => history.back(),
  // Finished days open for reading. Anything unfinished opens where you left off.
  // `among` keeps the arrows there to highlights of one kind.
  openDay(day, { among } = {}) {
    const isUnfinished = ['draft', 'problem', 'conflict'].includes(day.status);
    app.go({ view: isUnfinished ? 'editor' : 'day', date: day.date, entryId: day.entryId, among });
  },

  // From a random day the next one takes its place, so closing always leads back to where you started.
  openRandomDay({ current = null, among } = {}) {
    const days = journal.listDays();
    const day = pickRandomDay(among ? highlightsOf(days, among) : days, { current });
    if (day) app.go({ view: 'day', date: day.date, entryId: day.entryId, random: true, among }, { replace: Boolean(current) });
  },

  // Must run soon after a tap, or the browser may block Google's window.
  async connect() {
    app.authMessage = '';
    try {
      await prepareGoogle();
      if (!auth.hasToken()) {
        await auth.signIn({ hint: app.email });
        if (!(await vault.isSameAccount((await api.getAccount()).id))) {
          auth.forget();
          throw new AuthError('wrong_account');
        }
      }
      await app.sync();
    } catch (error) {
      if (error.code === 'replaced') return;
      app.authMessage = navigator.onLine ? app.describe(error) : '';
      onChange();
    }
  },
  async sync() {
    lastSync = Date.now();
    await journal.sync();
    app.places ??= await vault.loadPlaces();
    onChange();
  },
  async save(doc) {
    await journal.save(doc);
    if (!hasToken() && doc.status === 'queued' && navigator.onLine) await app.connect();
  },
  async remove(doc) {
    await journal.remove(doc);
    if (!hasToken() && doc.status === 'delete' && navigator.onLine) await app.connect();
  },

  moods() {
    const rows = journal.moods.length ? journal.moods
      : STARTER_MOODS.map(([mood_id, emoji, label], i) => ({ mood_id, emoji, label, sort_order: String(i), active: 'yes' }));
    return rows.filter((mood) => mood.active !== 'no').sort((a, b) => a.sort_order - b.sort_order);
  },
  moodsOf: (day) => day.moods.map(app.mood),
  mood: (id) => (id ? journal.moods.find((mood) => mood.mood_id === id) ?? app.moods().find((mood) => mood.mood_id === id)
    ?? { mood_id: id, emoji: '', label: oldMoodName(id) } : null),

  photoUrl(photo, size) {
    const key = `${size} ${photo.id ?? photo.local}`;
    if (!photoUrls.has(key)) {
      const loading = journal.photoBlob(photo, size).then((blob) => URL.createObjectURL(blob));
      loading.catch(() => photoUrls.delete(key));
      photoUrls.set(key, loading);
    }
    return photoUrls.get(key);
  },

  // ---- opening and locking ----

  async unlock(pin) {
    const result = await vault.unlock(pin);
    if (result.ok && isCovered) {
      isCovered = false;
      unlocked = true;
      render(history.state ?? { view: 'home' });
    } else if (result.ok) await enter();
    return result;
  },
  async forgotPin() {
    if (isCovered) return location.reload(); // ends the import first, because a new PIN clears this device
    show(setupView(app, { reset: true, unsynced: await vault.countUnsynced() }));
  },
  async signInForSetup(reset) {
    await prepareGoogle();
    await auth.signIn();
    const account = await api.getAccount();
    if (reset && !(await vault.isSameAccount(account.id))) {
      auth.forget();
      throw new AuthError('wrong_account');
    }
    return account;
  },
  async finishSetup(pin, account) {
    await vault.setUp(pin, account);
    if (!demo) navigator.storage?.persist?.(); // asks the browser not to clear drafts to free space
    await enter();
  },
  // Reloading is the surest way to clear the diary, key and token from memory.
  // During an import or export the PIN screen goes on top instead, so it can finish.
  async lock({ isForced = false } = {}) {
    unlocked = false;
    // Reloading would empty the demo, so there the PIN screen always goes on top.
    if ((demo || isBusy()) && !isForced) {
      document.querySelectorAll('dialog').forEach((dialog) => dialog.close());
      isCovered = true;
      return show(await lockView(app));
    }
    document.body.hidden = true;
    await journal.flush().catch(() => {});
    location.reload();
  },
  async signOut() {
    unlocked = false;
    document.body.hidden = true;
    authNow.forget();
    await vault.wipe();
    location.reload();
  },
};

const shell = createShell(app);
app.exporter = createExporter({ journal, vault, cloud, moodOf: app.mood, onChange });
// Long jobs that must not be cut off by locking or by closing the page.
const isBusy = () => importer.isRunning || app.exporter.isRunning;

async function enter() {
  // Only one tab may use the diary at a time. The newest wins and older ones lock.
  if (!demo) navigator.locks?.request('mydiary-open', { steal: true }, () => new Promise(() => {})).catch(() => app.lock({ isForced: true }));
  await journal.start();
  app.email = (await vault.loadProfile()).email;
  app.places = await vault.loadPlaces();
  unlocked = true;
  history.replaceState({ view: 'home' }, '');
  render({ view: 'home' });
  app.connect();
  vault.trimPhotos().catch(() => {});
}

window.addEventListener('popstate', (event) => {
  if (!unlocked) return;
  document.querySelectorAll('dialog').forEach((dialog) => dialog.close());
  render(event.state ?? { view: 'home' });
  // The browser also scrolls to where the page was, but doesn't know the sync banner may have come or gone.
  const { name } = view;
  if (name) requestAnimationFrame(() => { if (view.name === name) toPlace(); });
});

document.addEventListener('visibilitychange', () => {
  if (!unlocked) return;
  clearTimeout(lockTimer);
  if (document.hidden) {
    hiddenAt = Date.now();
    journal.flush();
    if (!demo) lockTimer = setTimeout(() => app.lock(), LOCK_AFTER_MS);
  } else if (!demo && Date.now() - hiddenAt >= LOCK_AFTER_MS) {
    app.lock();
  } else if (hasToken() && Date.now() - lastSync > REFRESH_AFTER_MS) {
    app.sync();
  } else {
    onChange();
  }
});

window.addEventListener('beforeunload', (event) => { if (unlocked && isBusy()) event.preventDefault(); });
window.addEventListener('online', () => { if (unlocked && hasToken()) app.sync(); });

setInterval(() => {
  if (unlocked && !hasToken() && journal.connection.state === 'ok') journal.setSignedOut();
}, 30_000);

if (window.top !== window.self) {
  // Refuse to run inside another website's page.
  document.body.replaceChildren('Open this app in its own tab.');
} else {
  prepareGoogle().catch(() => {}); // loaded early so the last PIN digit can open Google's window at once
  if (demo) await demo.start(app);
  else show(await vault.isSetUp() ? await lockView(app) : setupView(app));
  const isLocal = location.hostname === 'localhost';
  if (!demo && 'serviceWorker' in navigator && (!isLocal || location.search.includes('sw'))) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
}
