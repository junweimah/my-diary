// Favourite days and first times: the Highlights tab, and the timeline of the same days in Calendar.
import { format } from './dates.js';
import { highlightsOf, highlightYears, KINDS } from './highlights.js';
import { connectionLine, count, el, firstLine, icon, iconButton, photoImage, sharpPhoto, starIcon, statusText } from './ui.js';
import { pageHead } from './shell.js';
import { sideReader } from './side-reader.js';

// Remembered while the app is open, so going back returns to the same list and day.
let kind = 'all';
const memory = { day: null };

const EXCERPT = 320;
const EMPTY = {
  all: 'Nothing here yet. Star a day you want to find again, or write down something you did for the first time.',
  first: 'No first times yet. When you write or edit a day, First time adds one.',
  star: 'No favourites yet. Tap the star at the top of a day to keep it here.',
};
const emptyText = (name) => el('p', { class: 'empty' }, EMPTY[name]);
const dateText = (day) => el('span', { class: 'day-date' }, el('b', {}, format(day.date, { day: 'numeric', month: 'short' })), ` ${format(day.date, { weekday: 'short' })}`);
const wordsOf = (day) => (day.content.trim() || day.items.join(' · ')).slice(0, EXCERPT);
const countText = ({ firsts, favourites }, name) => [name !== 'star' && firsts > 0 && count(firsts, 'first time'), name !== 'first' && favourites > 0 && count(favourites, 'favourite')].filter(Boolean).join(', ');
const finderLink = (app) => el('button', { type: 'button', class: 'missed finder-link', onclick: () => app.go({ view: 'finder' }) },
  el('span', {}, el('b', {}, 'Look through old entries'), el('span', { class: 'hint' }, 'Find first times you already wrote about')), icon('next'));

export function highlightsView(app) {
  const { journal } = app;
  const connection = connectionLine(app);
  const list = el('div', { class: 'days' });
  const reader = sideReader(app, { memory, list, among: () => kind });
  const random = iconButton('random', 'Open a random highlight', () => app.openRandomDay({ among: kind }), { class: 'icon-button random' });
  const tabs = KINDS.map(([id, label]) => el('button', {
    type: 'button',
    onclick() {
      if (kind === id) return;
      kind = id;
      reader.restart(highlightsOf(journal.listDays(), kind));
      update();
      window.scrollTo(0, 0);
    },
  }, label));
  const finder = finderLink(app);
  let shown = '';

  // The first time leads, with the day's own entry under it.
  function card(day) {
    const words = wordsOf(day);
    const hasFirst = day.firsts.length > 0;
    return el('button', { type: 'button', class: 'day highlight', 'data-date': day.date, 'data-entry': day.entryId, onclick: () => reader.open(day) },
      el('span', { class: 'day-head' }, dateText(day), el('span', { class: 'day-moods' }, app.moodsOf(day).map((mood) => mood.emoji).join('')),
        day.status !== 'saved' && el('span', { class: `status ${day.status}` }, statusText(day.status)), day.starred && starIcon()),
      day.firsts.map((text) => firstLine(text)),
      el('span', { class: 'highlight-entry' },
        el('span', {}, day.title && el('span', { class: `day-title${hasFirst ? ' is-second' : ''}` }, day.title), words && el('span', { class: 'day-snippet' }, words)),
        day.photos.length > 0 && photoImage(app, day.photos[0], 'thumb', '')));
  }

  function update() {
    connection.update();
    const all = journal.listDays();
    const state = JSON.stringify([kind, journal.isLoaded, journal.moods, all]);
    if (state === shown) return reader.update();
    shown = state;
    const days = highlightsOf(all, kind);
    tabs.forEach((button, i) => { button.ariaPressed = String(KINDS[i][0] === kind); });
    random.hidden = !days.some((day) => day.status === 'saved');
    finder.hidden = kind === 'star' || !all.length;
    list.replaceChildren(...(days.length ? highlightYears(days).flatMap((year) => [
      el('div', { class: 'year-line' }, el('h2', {}, year.year), el('span', { class: 'hint' }, countText(year, kind))), ...year.days.map(card),
    ]) : [journal.isLoaded || all.length ? emptyText(kind) : el('p', { class: 'empty' }, 'Your highlights will appear here once you\'re connected to Google.')]));
    reader.show(days, all);
  }

  update();
  return {
    el: el('div', { class: 'split' },
      el('div', { class: 'page entries' }, pageHead(app, 'Highlights', connection, [random]),
        el('main', {}, el('div', { class: 'segments highlight-kinds', role: 'group', 'aria-label': 'Show' }, tabs), list, finder)), reader.el),
    update,
    destroy: reader.destroy,
  };
}

// The same days as one line through the years. A star gives a day a big photo.
export function timeline(app, days) {
  const own = highlightsOf(days);
  if (!own.length) return el('div', {}, emptyText('all'), days.length > 0 && finderLink(app));
  const moment = (day) => {
    const [photo] = day.starred ? day.photos : [];
    const words = day.starred && wordsOf(day);
    return el('li', { class: day.starred ? 'is-big' : '' },
      el('span', { class: 'knot' }, day.starred ? starIcon() : el('i')),
      el('button', { type: 'button', class: 'moment', onclick: () => app.openDay(day, { among: 'all' }) },
        dateText(day), photo && sharpPhoto(app, photo),
        el('span', { class: 'moment-text' }, day.firsts.map((text) => firstLine(text)),
          day.title && el('span', { class: `day-title${day.firsts.length ? ' is-second' : ''}` }, day.title),
          words && el('span', { class: 'day-snippet' }, words))));
  };
  return el('div', { class: 'timelines' }, highlightYears(own).map((year) => el('section', {},
    el('div', { class: 'timeline-year' }, el('h2', {}, year.year), el('span', { class: 'hint' }, countText(year))),
    el('ol', { class: 'timeline' }, year.days.map(moment)))));
}
