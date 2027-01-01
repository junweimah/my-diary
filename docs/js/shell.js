// The frame around every screen: a tab bar on phones, a side menu on a PC.
import { today } from './dates.js';
import { connectionLine, el, icon } from './ui.js';

const TABS = [['home', 'entries', 'Entries'], ['calendar', 'calendar', 'Calendar'], ['highlights', 'star', 'Highlights'], ['stats', 'stats', 'Stats']];
const PARENT = { import: 'settings', review: 'settings', recap: 'stats', recaps: 'stats', finder: 'highlights' };
const DONE_MS = 3000; // how long the green banner stays
const SYNC_MS = 900; // a quick sync still shows long enough to read

// "Syncing with Google" across the top of every tab. It turns green once Google has everything, then goes away.
// If syncing fails it goes away at once, and the connection line says what is wrong.
function syncBanner(app) {
  const bar = el('div', { class: 'sync-banner' });
  const slot = el('div', { class: 'sync-slot', role: 'status' }, bar);
  let phase = '';
  let isTab = false;
  let timer;
  let since = 0;
  function show(next) {
    clearTimeout(timer);
    if (next === phase) return;
    phase = next;
    since = Date.now();
    if (phase) {
      bar.classList.toggle('is-done', phase === 'done');
      bar.replaceChildren(icon(phase === 'done' ? 'check' : 'sync'), phase === 'done' ? 'Synced with Google' : 'Syncing with Google');
    }
    if (phase === 'done') timer = setTimeout(() => show(''), DONE_MS);
    place();
  }
  const place = () => { slot.classList.toggle('is-open', Boolean(phase) && isTab); };
  return {
    el: slot,
    setTab(value) { isTab = value; place(); },
    update() {
      const { state } = app.journal.connection;
      if (state === 'syncing') show('syncing');
      else if (state !== 'ok') show('');
      else if (phase === 'syncing') {
        clearTimeout(timer);
        timer = setTimeout(() => show('done'), Math.max(0, SYNC_MS - (Date.now() - since)));
      }
    },
  };
}

export function createShell(app) {
  const connection = connectionLine(app);
  const tab = (view, name, label, className = '') => el('button', {
    type: 'button', class: `tab ${className}`, 'data-view': view, onclick: (event) => !event.currentTarget.ariaCurrent && app.go({ view }),
  }, icon(name), label);
  const tabs = [...TABS.map((item) => tab(...item)), tab('settings', 'settings', 'Settings', 'only-wide')];
  const banner = syncBanner(app);
  const content = el('div', { class: 'screen' });
  const nav = el('nav', { 'aria-label': 'Main' },
    el('p', { class: 'brand only-wide' }, el('img', { src: 'icons/icon.svg', alt: '', width: 32, height: 32 }), 'My Diary'),
    el('button', { type: 'button', class: 'write', title: 'New entry', 'aria-label': 'New entry', onclick: () => app.go({ view: 'editor', date: today() }) }, icon('plus'), el('span', { class: 'only-wide' }, 'New entry')),
    ...tabs, connection.el);
  return {
    el: el('div', { class: 'shell' }, nav, el('div', { class: 'stage' }, banner.el, content)),
    show(view, route) {
      content.replaceChildren(view.el);
      const current = PARENT[route.view] ?? route.view;
      tabs.forEach((button) => { button.ariaCurrent = button.dataset.view === current ? 'page' : null; });
      // Phones hide the tab bar while reading, writing, searching or changing settings.
      nav.classList.toggle('is-tucked', Boolean(route.search) || !TABS.some(([name]) => name === route.view));
      nav.classList.toggle('no-write', route.view === 'stats');
      banner.setTab(route.view === 'settings' || TABS.some(([name]) => name === route.view));
    },
    update() {
      connection.update();
      banner.update();
    },
    // How far the banner pushes the page down, so a remembered place can be found again without it.
    get offset() { return banner.el.offsetHeight; },
  };
}

export const pageHead = (app, title, connection, extra) => el('header', { class: 'page-head' },
  el('h1', {}, title), extra, el('button', { type: 'button', class: 'icon-button only-narrow', title: 'Settings', 'aria-label': 'Settings', onclick: () => app.go({ view: 'settings' }) }, icon('settings')), connection.el);
