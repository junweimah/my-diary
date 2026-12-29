// One month at a time: mood, mood colour and photo marker for each day, with gaps visible.
// The same page can show the photos instead.
import { format, longDate, monthName, today } from './dates.js';
import { hasDiary } from './journal.js';
import { groupBackground, groupsOf, MOOD_GROUPS } from './moods.js';
import { addMonths, monthGrid } from './search.js';
import { connectionLine, el, icon, iconButton } from './ui.js';
import { pageHead } from './shell.js';
import { gallery } from './view-gallery.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// Remembered, so going back returns to the same month and view.
let month = null;
let isGallery = false;

export function calendarView(app) {
  const { journal } = app;
  const connection = connectionLine(app);
  const heading = el('h2', { class: 'month-name', 'aria-live': 'polite' });
  const grid = el('div', { class: 'calendar' });
  const summary = el('p', { class: 'hint' });
  const key = el('ul', { class: 'mood-key', 'aria-label': 'What the colours mean' });
  const uncoloured = el('p', { class: 'hint' }, 'Old moods get a colour once they have a name.');
  const picker = el('input', { type: 'month', tabIndex: -1, 'aria-hidden': 'true', onchange: () => picker.value && showMonth(picker.value) });
  const next = iconButton('next', 'Next month', () => showMonth(addMonths(month, 1)));
  const thisMonth = el('button', { type: 'button', class: 'chip', onclick: () => showMonth(today().slice(0, 7)) }, 'This month');
  const photos = el('div');
  const monthView = el('div', {}, grid, summary, key, uncoloured, thisMonth);
  const views = [[false, 'Days'], [true, 'Photos']].map(([value, label]) => el('button', {
    type: 'button', onclick() { isGallery = value; update(); window.scrollTo(0, 0); },
  }, label));
  let shown = '';

  month ??= today().slice(0, 7);
  function showMonth(value) {
    month = value > today().slice(0, 7) ? today().slice(0, 7) : value;
    update();
    if (isGallery) window.scrollTo(0, 0);
  }

  function cell(date, items, firstDate) {
    const now = today();
    const number = format(date, { day: 'numeric' });
    if (date > now) return el('span', { class: 'cell future' }, number);
    const [first] = items;
    if (!first) {
      const isGap = firstDate && date > firstDate && date < now;
      return el('button', {
        type: 'button', class: `cell ${isGap ? 'gap' : 'blank'}`, 'aria-current': date === now ? 'date' : null,
        'aria-label': `${longDate(date)}, nothing written. Write an entry`, onclick: () => app.go({ view: 'editor', date }),
      }, number);
    }
    const moods = [...new Set(items.flatMap((item) => item.moods))].map(app.mood);
    const extra = moods.length > 2 && `+${moods.length - 2}`;
    const hasPhotos = items.some((item) => item.photos.length);
    const about = [longDate(date), ...moods.map((mood) => mood.label), hasPhotos && 'has photos', items.length > 1 && `${items.length} entries`, first.title].filter(Boolean);
    const groups = groupsOf(moods.map((mood) => mood.mood_id));
    const node = el('button', {
      type: 'button', class: `cell written${groups.length ? ' coloured' : ''}`, 'aria-current': date === now ? 'date' : null, 'aria-label': about.join(', '), title: first.title, onclick: () => app.openDay(first),
    }, number, el('span', { class: `emoji${moods.length > 1 ? ' pair' : ''}`, 'aria-hidden': 'true' }, moods.slice(0, 2).map((mood) => el('span', {}, mood.emoji || '•'))),
    el('span', { class: 'marks', 'aria-hidden': 'true' }, extra, hasPhotos && icon('photo'), items.length > 1 && `×${items.length}`),
    el('span', { class: 'cell-title', 'aria-hidden': 'true' }, first.title || first.content.trim().split('\n')[0] || first.items[0]));
    node.style.setProperty('background-image', groupBackground(groups));
    return node;
  }

  function drawKey(byDate) {
    const dayMoods = [...byDate.values()].map((items) => items.flatMap((item) => item.moods));
    key.replaceChildren(...MOOD_GROUPS.map((group) => {
      const swatch = el('i', { 'aria-hidden': 'true' });
      swatch.style.setProperty('background-image', groupBackground([group.id]));
      const count = dayMoods.filter((moods) => groupsOf(moods).includes(group.id)).length;
      const names = app.moods().filter((mood) => group.moods.includes(mood.mood_id)).map((mood) => mood.label);
      return el('li', {}, swatch, el('b', {}, group.label), el('span', { class: 'key-count' }, `${count} ${count === 1 ? 'day' : 'days'}`), el('span', { class: 'key-moods' }, names.join(', ')));
    }));
    uncoloured.hidden = !dayMoods.some((moods) => moods.length && !groupsOf(moods).length);
  }

  function update() {
    connection.update();
    const all = journal.listDays();
    const days = isGallery ? all : all.filter((day) => day.date.startsWith(month));
    const firstDate = all.at(-1)?.date;
    const state = JSON.stringify([isGallery, month, today(), firstDate, days, journal.moods]);
    if (state === shown) return;
    shown = state;

    heading.textContent = monthName(`${month}-01`);
    picker.value = month;
    picker.max = today().slice(0, 7);
    next.disabled = month >= today().slice(0, 7);
    thisMonth.hidden = next.disabled;
    views.forEach((button, i) => { button.ariaPressed = String(Boolean(i) === isGallery); });
    monthView.hidden = isGallery;
    photos.hidden = !isGallery;
    photos.replaceChildren(...(isGallery ? [gallery(app, days, month)] : []));
    if (isGallery) return;
    const byDate = Map.groupBy(days, (day) => day.date);
    const dates = monthGrid(month);
    grid.replaceChildren(
      ...WEEKDAYS.map((name) => el('span', { class: 'weekday', 'aria-hidden': 'true' }, name)),
      ...dates.map((date) => (date ? cell(date, byDate.get(date) ?? [], firstDate) : el('span'))),
    );
    drawKey(byDate);
    const written = new Set(days.filter(hasDiary).map((day) => day.date)).size;
    const gaps = grid.querySelectorAll('.gap').length;
    summary.textContent = [`${written} ${written === 1 ? 'day' : 'days'} written`, gaps && `${gaps} empty. Tap an empty day to write it.`].filter(Boolean).join(' · ');
  }

  update();
  return {
    el: el('div', { class: 'page calendar-page' },
      pageHead(app, 'Calendar', connection),
      el('main', {},
        el('div', { class: 'segments small-segments', role: 'group', 'aria-label': 'Show' }, views),
        el('div', { class: 'month-bar' },
          iconButton('back', 'Previous month', () => showMonth(addMonths(month, -1))),
          el('div', { class: 'date-pick' }, el('button', { type: 'button', class: 'month-button', title: 'Choose a month', onclick: () => picker.showPicker() }, heading), picker),
          next),
        monthView, photos)),
    update,
  };
}
