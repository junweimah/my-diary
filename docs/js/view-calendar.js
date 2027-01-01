// One month at a time: mood, mood colour and photo marker for each day, with gaps visible.
// The same page can show a whole year in mood colours, the photos, or the highlights as a timeline.
import { format, longDate, monthName, today } from './dates.js';
import { hasDiary } from './journal.js';
import { groupBackground, groupsOf, MOOD_GROUPS } from './moods.js';
import { addMonths, monthGrid } from './search.js';
import { isHighlight } from './highlights.js';
import { connectionLine, count, el, icon, iconButton, starIcon } from './ui.js';
import { pageHead } from './shell.js';
import { gallery } from './view-gallery.js';
import { timeline } from './view-highlights.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// Remembered, so going back returns to the same month and view.
let month = null;
let mode = 'days';
let onlyHighlights = false; // in the year, every other day is faded

export function calendarView(app) {
  const { journal } = app;
  const connection = connectionLine(app);
  const heading = el('h2', { class: 'month-name', 'aria-live': 'polite' });
  const grid = el('div', { class: 'calendar' });
  const yearGrid = el('div', { class: 'year-grid' });
  const summary = el('p', { class: 'hint' });
  const key = el('ul', { class: 'mood-key', 'aria-label': 'What the colours mean' });
  const uncoloured = el('p', { class: 'hint' }, 'Old moods get a colour once they have a name.');
  const picker = el('input', { type: 'month', tabIndex: -1, 'aria-hidden': 'true', onchange: () => picker.value && showMonth(picker.value) });
  const yearPicker = el('select', { class: 'year-pick', 'aria-label': 'Year', onchange: () => showMonth(`${yearPicker.value}${month.slice(4)}`) });
  const monthPick = el('div', { class: 'date-pick' }, el('button', { type: 'button', class: 'month-button', title: 'Choose a month', onclick: () => picker.showPicker() }, heading), picker);
  const move = (step) => showMonth(addMonths(month, mode === 'year' ? step * 12 : step));
  const previous = iconButton('back', 'Previous month', () => move(-1));
  const next = iconButton('next', 'Next month', () => move(1));
  const thisMonth = el('button', { type: 'button', class: 'chip', onclick: () => showMonth(today().slice(0, 7)) }, 'This month');
  const photos = el('div');
  const marksHint = el('p', { class: 'hint' }, 'A star is a favourite. 1st is a first time.');
  const highlightsOnly = el('button', { type: 'button', class: 'chip highlights-only', onclick: () => { onlyHighlights = !onlyHighlights; update(); } }, 'Only highlights');
  const moments = el('div');
  const monthView = el('div', {}, highlightsOnly, grid, yearGrid, summary, marksHint, key, uncoloured, thisMonth);
  const VIEWS = [['days', 'Days'], ['year', 'Year'], ['photos', 'Photos'], ['moments', 'Moments']];
  const views = VIEWS.map(([id, label]) => el('button', { type: 'button', onclick: () => showView(id) }, label));
  function showView(id) {
    mode = id;
    update();
    window.scrollTo(0, 0);
  }
  const monthBar = el('div', { class: 'month-bar' }, previous, monthPick, yearPicker, next);
  let shown = '';

  month ??= today().slice(0, 7);
  function showMonth(value) {
    month = value > today().slice(0, 7) ? today().slice(0, 7) : value;
    update();
    if (mode === 'photos') window.scrollTo(0, 0);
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
    const isStarred = items.some((item) => item.starred);
    const firsts = items.flatMap((item) => item.firsts);
    const about = [longDate(date), isStarred && 'favourite', ...firsts.map((text) => `first time: ${text}`), ...moods.map((mood) => mood.label), hasPhotos && 'has photos', items.length > 1 && `${items.length} entries`, first.title].filter(Boolean);
    const groups = groupsOf(moods.map((mood) => mood.mood_id));
    const node = el('button', {
      type: 'button', class: `cell written${groups.length ? ' coloured' : ''}`, 'aria-current': date === now ? 'date' : null, 'aria-label': about.join(', '), title: first.title, onclick: () => app.openDay(first),
    }, number, el('span', { class: `emoji${moods.length > 1 ? ' pair' : ''}`, 'aria-hidden': 'true' }, moods.slice(0, 2).map((mood) => el('span', {}, mood.emoji || '•'))),
    isStarred && starIcon(),
    el('span', { class: 'marks', 'aria-hidden': 'true' }, extra, firsts.length > 0 && el('b', {}, '1st'), hasPhotos && icon('photo'), items.length > 1 && `×${items.length}`),
    el('span', { class: 'cell-title', 'aria-hidden': 'true' }, first.title || first.content.trim().split('\n')[0] || first.firsts[0] || first.items[0]));
    node.style.setProperty('background-image', groupBackground(groups));
    return node;
  }

  // Twelve small months. Each day is a square in its mood colour, and each month opens.
  function drawYear(byDate, firstDate) {
    const now = today();
    yearGrid.replaceChildren(...Array.from({ length: 12 }, (_, i) => {
      const own = `${month.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`;
      let written = 0;
      const squares = monthGrid(own).map((date) => {
        if (!date) return el('i', { class: 'none' });
        const items = byDate.get(date) ?? [];
        if (items.some(hasDiary)) written += 1;
        const groups = groupsOf(items.flatMap((item) => item.moods));
        const isGap = !items.length && firstDate && date > firstDate && date < now;
        const node = el('i', { class: [date > now ? 'future' : groups.length ? 'coloured' : items.length ? 'written' : isGap ? 'gap' : '', date === now && 'now', items.some(isHighlight) && 'is-highlight'].filter(Boolean).join(' ') });
        node.style.setProperty('background-image', groupBackground(groups));
        return node;
      });
      return el('button', {
        type: 'button', class: 'small-month', disabled: own > now.slice(0, 7), 'aria-current': own === now.slice(0, 7) ? 'date' : null,
        'aria-label': `${monthName(`${own}-01`)}, ${written} ${written === 1 ? 'day' : 'days'} written`,
        onclick() { month = own; showView('days'); },
      }, el('b', {}, format(`${own}-01`, { month: 'long' })), el('span', { class: 'squares', 'aria-hidden': 'true' }, squares));
    }));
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
    const isGallery = mode === 'photos';
    const isTimeline = mode === 'moments';
    const isYear = mode === 'year';
    const year = month.slice(0, 4);
    const days = isGallery || isTimeline ? all : all.filter((day) => day.date.startsWith(isYear ? year : month));
    const firstDate = all.at(-1)?.date;
    const state = JSON.stringify([mode, month, onlyHighlights, today(), firstDate, days, journal.moods]);
    if (state === shown) return;
    shown = state;

    heading.textContent = monthName(`${month}-01`);
    picker.value = month;
    picker.max = today().slice(0, 7);
    const thisYear = today().slice(0, 4);
    const firstYear = (firstDate ?? today()).slice(0, 4);
    next.disabled = isYear ? year >= thisYear : month >= today().slice(0, 7);
    previous.disabled = isYear && year <= firstYear;
    [[previous, 'Previous'], [next, 'Next']].forEach(([button, word]) => { button.title = button.ariaLabel = `${word} ${isYear ? 'year' : 'month'}`; });
    thisMonth.hidden = isYear || next.disabled;
    monthPick.hidden = isYear;
    yearPicker.hidden = !isYear;
    const years = Array.from({ length: Math.max(1, thisYear - Math.min(firstYear, year) + 1) }, (_, i) => String(thisYear - i));
    yearPicker.replaceChildren(...years.map((value) => el('option', { value }, value)));
    yearPicker.value = year;
    grid.hidden = isYear;
    yearGrid.hidden = !isYear;
    views.forEach((button, i) => { button.ariaPressed = String(VIEWS[i][0] === mode); });
    monthView.hidden = isGallery || isTimeline;
    monthBar.hidden = isTimeline;
    moments.hidden = !isTimeline;
    moments.replaceChildren(...(isTimeline ? [timeline(app, days)] : []));
    photos.hidden = !isGallery;
    photos.replaceChildren(...(isGallery ? [gallery(app, days, month)] : []));
    if (isGallery || isTimeline) return;
    const highlights = days.filter(isHighlight).length;
    highlightsOnly.hidden = !isYear || !highlights;
    highlightsOnly.ariaPressed = String(onlyHighlights);
    yearGrid.classList.toggle('only-highlights', isYear && onlyHighlights && highlights > 0);
    marksHint.hidden = isYear || !highlights;
    const byDate = Map.groupBy(days, (day) => day.date);
    drawKey(byDate);
    const written = new Set(days.filter(hasDiary).map((day) => day.date)).size;
    const writtenText = `${written} ${written === 1 ? 'day' : 'days'} written`;
    if (isYear) {
      drawYear(byDate, firstDate);
      const empty = yearGrid.querySelectorAll('.gap').length;
      summary.textContent = [writtenText, empty && `${empty} empty`, highlights && count(highlights, 'highlight')].filter(Boolean).join(' · ') + `. ${yearGrid.querySelector('.written') ? 'Grey days have no mood. ' : ''}Tap a month to open it.`;
      return;
    }
    const dates = monthGrid(month);
    grid.replaceChildren(
      ...WEEKDAYS.map((name) => el('span', { class: 'weekday', 'aria-hidden': 'true' }, name)),
      ...dates.map((date) => (date ? cell(date, byDate.get(date) ?? [], firstDate) : el('span'))),
    );
    const gaps = grid.querySelectorAll('.gap').length;
    summary.textContent = [writtenText, gaps && `${gaps} empty. Tap an empty day to write it.`].filter(Boolean).join(' · ');
  }

  update();
  return {
    el: el('div', { class: 'page calendar-page' },
      pageHead(app, 'Calendar', connection),
      el('main', {},
        el('div', { class: 'segments small-segments', role: 'group', 'aria-label': 'Show' }, views),
        monthBar, monthView, photos, moments)),
    update,
  };
}
