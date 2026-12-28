// The list of past entries, with search, filters and "On this day".
import { addDays, format, monthName, shortDate, today } from './dates.js';
import { hasDiary } from './journal.js';
import { excerpt, isFiltering, markWords, matches, onThisDay, wordsIn } from './search.js';
import { connectionLine, el, icon, iconButton, onceVisible, photoImage, statusText } from './ui.js';

const PAGE = 40;
const MEMORY_PHOTOS = 4;
const NO_FILTER = { text: '', mood: '', year: '', photos: false };
// Remembered while the app is open, so going back returns to the same place.
let loaded = PAGE;
let filter = { ...NO_FILTER };

export function navBar(app, current) {
  const tab = (view, name, label) => el('button', {
    type: 'button', class: 'tab', 'aria-current': current === view ? 'page' : null, onclick: () => current !== view && app.go({ view }),
  }, icon(name), label);
  return el('nav', { 'aria-label': 'Main' },
    tab('home', 'entries', 'Entries'),
    el('button', { type: 'button', class: 'write', 'aria-label': 'New entry', title: 'New entry', onclick: () => app.go({ view: 'editor', date: today() }) }, icon('plus')),
    tab('calendar', 'calendar', 'Calendar'),
  );
}

export const pageHead = (app, title, connection) => el('header', { class: 'page-head' },
  el('h1', {}, title), iconButton('settings', 'Settings', () => app.go({ view: 'settings' })), connection.el);

export function homeView(app) {
  const { journal } = app;
  const connection = connectionLine(app);
  const reminder = el('div', { class: 'reminder' });
  const notice = el('div', { class: 'reminder' });
  const memories = el('section', { class: 'memories' });
  const list = el('div', { class: 'days' });
  const count = el('p', { class: 'hint', role: 'status' });
  const results = el('div', { class: 'results' }, count);
  let shown = '';
  let typing;

  // ---- search and filters ----

  function setFilter(changes) {
    filter = { ...filter, ...changes };
    loaded = PAGE;
    update();
  }
  const searchBox = el('input', {
    type: 'search', placeholder: 'Search your diary', 'aria-label': 'Search your diary', value: filter.text, autocomplete: 'off', enterKeyHint: 'search',
    oninput() {
      clearTimeout(typing);
      typing = setTimeout(() => setFilter({ text: searchBox.value }), 150);
    },
    onkeydown: (event) => event.key === 'Enter' && searchBox.blur(), // closes the phone's keyboard
  });
  const moodSelect = el('select', { 'aria-label': 'Mood', onchange: () => setFilter({ mood: moodSelect.value }) });
  const yearSelect = el('select', { 'aria-label': 'Year', onchange: () => setFilter({ year: yearSelect.value }) });
  const photoToggle = el('button', { type: 'button', class: 'chip', onclick: () => setFilter({ photos: !filter.photos }) }, 'Has photos');
  const clear = el('button', {
    type: 'button', class: 'link',
    onclick() {
      clearTimeout(typing);
      searchBox.value = '';
      setFilter(NO_FILTER);
    },
  }, 'Clear');
  results.append(clear);
  const filters = el('div', { class: 'filters', role: 'search' },
    el('label', { class: 'search' }, icon('search'), searchBox),
    el('div', { class: 'chips' }, moodSelect, yearSelect, photoToggle));

  function updateFilters(days) {
    const used = new Set(days.flatMap((day) => day.moods));
    if (filter.mood) used.add(filter.mood);
    const order = app.moods().map((mood) => mood.mood_id);
    const moods = [...used].sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999)).map(app.mood);
    const years = [...new Set(days.map((day) => day.date.slice(0, 4)))].sort().reverse();
    if (filter.year && !years.includes(filter.year)) years.push(filter.year);
    const fill = (select, first, options, value) => {
      select.replaceChildren(el('option', { value: '' }, first), ...options.map(([id, label]) => el('option', { value: id }, label)));
      select.value = value;
      select.classList.toggle('on', Boolean(value));
    };
    fill(moodSelect, 'Any mood', moods.map((mood) => [mood.mood_id, `${mood.emoji} ${mood.label}`.trim()]), filter.mood);
    fill(yearSelect, 'Any year', years.map((year) => [year, year]), filter.year);
    photoToggle.setAttribute('aria-pressed', String(filter.photos));
    filters.hidden = !days.length;
  }

  // ---- the list ----

  const marked = (text, words) => markWords(text, words).map((part) => (part.found ? el('mark', {}, part.text) : part.text));

  function dayCard(day, words) {
    const moods = app.moodsOf(day);
    const emoji = moods.map((mood) => mood.emoji).join('');
    const firstLine = day.content.trim().split('\n')[0];
    const title = day.title || firstLine || (day.items.length ? 'Gratitude' : day.photos.length ? 'Photos' : 'No text');
    const rest = day.title ? day.content.trim() : day.content.trim().slice(firstLine.length).trim();
    const items = day.items.join(' · ');
    // While searching, show the text that contains the match.
    const isIn = (text) => words.some((word) => text.toLocaleLowerCase().includes(word));
    const snippet = excerpt(!rest || (!isIn(rest) && isIn(items)) ? items : rest, words);
    const facts = [
      moods.map((mood) => mood.label).join(', '),
      day.items.length && `${day.items.length} ${day.items.length === 1 ? 'gratitude' : 'gratitudes'}`,
      day.photos.length > 1 && `${day.photos.length} photos`,
    ].filter(Boolean).join(' · ');
    return el('button', { type: 'button', class: 'day', onclick: () => app.openDay(day) },
      el('span', { class: 'day-date' }, el('b', {}, format(day.date, { day: 'numeric' })), format(day.date, { weekday: 'short' })),
      el('span', { class: 'day-text' },
        el('span', { class: 'day-title' }, emoji && `${emoji} `, marked(day.title || !words.length ? title : excerpt(title, words, 10), words)),
        snippet && el('span', { class: 'day-snippet' }, marked(snippet, words)),
        el('span', { class: 'day-facts' },
          day.status !== 'saved' && el('span', { class: `status ${day.status}` }, statusText(day.status)), facts),
      ),
      day.photos.length > 0 && photoImage(app, day.photos[0], 'thumb', ''),
    );
  }

  function showDays(days, start, end, lastMonth, words) {
    let month = lastMonth;
    for (const day of days.slice(start, end)) {
      if (day.date.slice(0, 7) !== month) {
        month = day.date.slice(0, 7);
        list.append(el('h2', {}, monthName(day.date)));
      }
      list.append(dayCard(day, words));
    }
    loaded = Math.max(end, PAGE);
    if (end < days.length) {
      const more = el('div', { class: 'more' });
      list.append(more);
      onceVisible(more, () => { more.remove(); showDays(days, end, end + PAGE, month, words); });
    }
  }

  function showMemories(days, now) {
    const found = onThisDay(days, now);
    memories.hidden = !found.length;
    memories.replaceChildren(el('h2', {}, 'On this day'), ...found.map(({ day, years }) => {
      const text = day.title || day.content.trim().split('\n')[0] || day.items[0] || 'Photos';
      return el('button', { type: 'button', class: 'memory', onclick: () => app.openDay(day) },
        el('span', { class: 'memory-years' }, years === 1 ? '1 year ago' : `${years} years ago`),
        el('span', { class: 'memory-title' }, `${app.moodsOf(day).map((mood) => mood.emoji).join('')} ${text}`.trim()),
        day.photos.length > 0 && el('span', { class: 'memory-photos' },
          day.photos.slice(0, MEMORY_PHOTOS).map((photo, i) => el('span', { class: 'memory-photo' }, photoImage(app, photo, 'thumb', ''),
            i === MEMORY_PHOTOS - 1 && day.photos.length > MEMORY_PHOTOS && el('span', { class: 'memory-more' }, `+${day.photos.length - MEMORY_PHOTOS}`)))));
    }));
  }

  // Imported entries that need a decision, or an import that is under way.
  function showNotice(waiting) {
    const { status, done, total } = app.importer.state;
    const isImporting = status === 'running' || status === 'paused';
    notice.hidden = !isImporting && !waiting;
    const [text, label, view] = isImporting
      ? [`${status === 'paused' ? 'Import paused' : 'Importing'}: ${done.toLocaleString('en')} of ${total.toLocaleString('en')} saved.`, 'Open', 'import']
      : [`${waiting.toLocaleString('en')} imported ${waiting === 1 ? 'item needs' : 'items need'} your decision.`, 'Review', 'review'];
    notice.replaceChildren(el('span', {}, text), el('button', { type: 'button', class: 'small', onclick: () => app.go({ view }) }, label));
  }

  function update() {
    connection.update();
    showNotice(app.review.items().filter((item) => item.isUrgent).length);
    const days = journal.listDays();
    const now = today();
    const state = JSON.stringify([now, filter, journal.isLoaded, journal.unreadable, journal.moods, days]);
    if (state === shown) return;
    shown = state;
    updateFilters(days);

    const isSearching = isFiltering(filter);
    const yesterday = addDays(now, -1);
    const isMissing = days.length > 0 && !days.some((day) => day.date === yesterday && hasDiary(day));
    reminder.replaceChildren(
      el('span', {}, `Nothing written for yesterday, ${shortDate(yesterday)}.`),
      el('button', { type: 'button', class: 'small', onclick: () => app.go({ view: 'editor', date: yesterday }) }, 'Write it'),
    );
    showMemories(days, now);
    reminder.hidden = isSearching || !isMissing;
    if (isSearching) memories.hidden = true;

    const found = isSearching ? days.filter((day) => matches(day, filter)) : days;
    results.hidden = !isSearching;
    count.textContent = found.length ? `${found.length.toLocaleString('en')} ${found.length === 1 ? 'day' : 'days'} found` : 'Nothing found. Try fewer words or clear a filter.';

    list.replaceChildren();
    if (journal.unreadable) {
      list.append(el('p', { class: 'warning' }, `${journal.unreadable} rows in your Sheet can't be shown because their date or id is not readable. They have not been changed.`));
    }
    if (!days.length) {
      list.append(el('p', { class: 'empty' }, journal.isLoaded
        ? 'No entries yet. Tap + to write your first one.'
        : 'Your entries will appear here once you\'re connected to Google.'));
    }
    showDays(found, 0, loaded, '', isSearching ? wordsIn(filter.text) : []);
  }

  update();
  return {
    el: el('div', { class: 'page' }, pageHead(app, 'My Diary', connection),
      el('main', {}, notice, reminder, filters, memories, results, list), navBar(app, 'home')),
    update,
    destroy: () => clearTimeout(typing),
  };
}
