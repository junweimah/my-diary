// The frame around every screen: a tab bar on phones, a side menu on a PC.
import { today } from './dates.js';
import { connectionLine, el, icon } from './ui.js';

const TABS = [['home', 'entries', 'Entries'], ['calendar', 'calendar', 'Calendar'], ['stats', 'stats', 'Stats']];
const PARENT = { import: 'settings', review: 'settings' };

export function createShell(app) {
  const connection = connectionLine(app);
  const tab = (view, name, label, className = '') => el('button', {
    type: 'button', class: `tab ${className}`, 'data-view': view, onclick: (event) => !event.currentTarget.ariaCurrent && app.go({ view }),
  }, icon(name), label);
  const tabs = [...TABS.map((item) => tab(...item)), tab('settings', 'settings', 'Settings', 'only-wide')];
  const content = el('div', { class: 'stage' });
  const nav = el('nav', { 'aria-label': 'Main' },
    el('p', { class: 'brand only-wide' }, el('img', { src: 'icons/icon.svg', alt: '', width: 32, height: 32 }), 'My Diary'),
    el('button', { type: 'button', class: 'write', title: 'New entry', 'aria-label': 'New entry', onclick: () => app.go({ view: 'editor', date: today() }) }, icon('plus'), el('span', { class: 'only-wide' }, 'New entry')),
    ...tabs, connection.el);
  return {
    el: el('div', { class: 'shell' }, nav, content),
    show(view, route) {
      content.replaceChildren(view.el);
      const current = PARENT[route.view] ?? route.view;
      tabs.forEach((button) => { button.ariaCurrent = button.dataset.view === current ? 'page' : null; });
      // Phones hide the tab bar while reading, writing, searching or changing settings.
      nav.classList.toggle('is-tucked', Boolean(route.search) || !TABS.some(([name]) => name === route.view));
      nav.classList.toggle('no-write', route.view === 'stats');
    },
    update: connection.update,
  };
}

export const pageHead = (app, title, connection, extra) => el('header', { class: 'page-head' },
  el('h1', {}, title), extra, el('button', { type: 'button', class: 'icon-button only-narrow', title: 'Settings', 'aria-label': 'Settings', onclick: () => app.go({ view: 'settings' }) }, icon('settings')), connection.el);
