// Reading one day: diary, photos and gratitudes together.
import { longDate, shortDate } from './dates.js';
import { highlightsOf } from './highlights.js';
import { connectionLine, el, firstLine, iconButton, photoImage, starButton, statusText } from './ui.js';
import { viewPhotos } from './view-photo.js';

// `onMove` and `onGone` are given when it is shown beside the list instead of on its own.
// `route.among` keeps the arrows and the random button to highlights of that kind.
export function dayView(app, route, { onMove, onGone } = {}) {
  const { journal } = app;
  const connection = connectionLine(app);
  const status = el('span', { class: 'status', role: 'status' });
  const body = el(onMove ? 'article' : 'main', { class: 'reading' });
  let day = null;
  let older = null;
  let newer = null;
  let shown = '';

  let showsOriginal = false;

  // Imported gratitudes keep the text as it was typed in the old app.
  function gratitudes() {
    const canSwitch = day.original && day.original.trim() !== day.items.join('\n');
    const isOriginal = canSwitch && showsOriginal;
    return el('section', {}, el('h2', {}, 'Grateful for'),
      isOriginal ? el('p', { class: 'text' }, day.original) : el('ol', {}, day.items.map((item) => el('li', {}, item))),
      canSwitch && el('button', { type: 'button', class: 'link', onclick() { showsOriginal = !showsOriginal; build(); } }, isOriginal ? 'Show as a list' : 'Show original text'));
  }

  const openDay = (other) => other && (onMove ? onMove(other) : app.go({ view: 'day', date: other.date, entryId: other.entryId, random: route.random, among: route.among }, { replace: true }));
  const olderButton = iconButton('back', 'Older entry', () => openDay(older));
  const newerButton = iconButton('next', 'Newer entry', () => openDay(newer));
  // Only when the day was opened at random.
  const randomButton = route.random && iconButton('random', 'Another random day', () => app.openRandomDay({ current: day, among: route.among }), { class: 'icon-button random' });
  const star = starButton(() => journal.mark(day, { starred: !day.starred }));
  const onKey = (event) => {
    if (document.querySelector('dialog') || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, select, textarea')) return;
    if (event.key === 'ArrowLeft') openDay(older);
    if (event.key === 'ArrowRight') openDay(newer);
  };

  function build() {
    const moods = app.moodsOf(day);
    body.replaceChildren(...[
      el('header', {},
        el('p', { class: 'reading-date' }, longDate(day.date)),
        day.title && el('h1', {}, day.title),
        moods.length > 0 && el('ul', { class: 'reading-moods', 'aria-label': 'Moods' }, moods.map((mood) => el('li', {}, mood.emoji && el('span', { class: 'emoji' }, mood.emoji), mood.label))),
        day.firsts.length > 0 && el('div', { class: 'first-lines' }, day.firsts.map((text) => firstLine(text)))),
      day.content.trim() && el('p', { class: 'text' }, day.content),
      day.photos.length > 0 && el('div', { class: `reading-photos${day.photos.length === 1 ? ' single' : ''}` },
        day.photos.map((photo, i) => el('button', { type: 'button', class: 'photo', 'aria-label': `Open photo ${i + 1}`, onclick: () => viewPhotos(app, day.photos, i) },
          photoImage(app, photo, day.photos.length === 1 ? 'full' : 'thumb', '')))),
      day.items.length > 0 && gratitudes(),
    ].filter(Boolean));
  }

  // Returns false when the day no longer exists, for example after deleting it.
  function update() {
    connection.update();
    const days = journal.listDays();
    let index = route.entryId ? days.findIndex((item) => item.entryId === route.entryId) : -1;
    if (index < 0) index = days.findIndex((item) => item.date === route.date);
    if (index < 0) return false;
    day = days[index];
    const choice = route.among ? new Set(highlightsOf(days, route.among)) : null;
    const isChoice = (other) => !choice || choice.has(other);
    older = days.slice(index + 1).find(isChoice) ?? null;
    newer = days.slice(0, index).findLast(isChoice) ?? null;
    for (const [button, other, name] of [[olderButton, older, 'Older'], [newerButton, newer, 'Newer']]) {
      button.disabled = !other;
      button.title = other ? `${name}: ${shortDate(other.date)}` : `No ${name.toLowerCase()} entry`;
    }
    status.textContent = day.status === 'saved' ? '' : statusText(day.status);
    status.className = `status ${day.status}`;
    star.update(day.starred);
    star.el.disabled = day.status === 'conflict';
    const { status: ignored, starred, entryId, ...content } = day; // none of these show in the text
    const state = JSON.stringify([content, journal.moods]);
    if (state !== shown) {
      shown = state;
      build();
    }
    return true;
  }

  const exists = update();
  let isLeaving = !exists;
  document.addEventListener('keydown', onKey);
  return {
    exists,
    el: el('div', { class: 'page editing' },
      el('header', { class: 'editor-head' },
        !onMove && iconButton('close', 'Close', app.back), status, randomButton, star.el, olderButton, newerButton,
        el('button', { type: 'button', class: 'save', onclick: () => app.go({ view: 'editor', date: day.date, entryId: day.entryId }) }, 'Edit')),
      !onMove && connection.el, body),
    update() {
      if (isLeaving || update()) return;
      if (onGone) return onGone();
      isLeaving = true; // several updates can arrive before the page changes; go back only once
      app.back();
    },
    destroy: () => document.removeEventListener('keydown', onKey),
  };
}
