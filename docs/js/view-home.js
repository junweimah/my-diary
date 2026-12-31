// The list of past entries, with search, filters and "On this day".
import { addDays, format, monthName, shortDate, today } from './dates.js';
import { hasDiary } from './journal.js';
import { excerpt, isFiltering, markWords, matches, onThisDay, wordsIn } from './search.js';
import { connectionLine, el, icon, iconButton, onceVisible, photoImage, statusText } from './ui.js';
import { pageHead } from './shell.js';
import { dayView } from './view-day.js';
import { showRecapCard } from './view-recap.js';

const PAGE = 40;
const DAY_PHOTOS = 5;
const NO_FILTER = { text: '', mood: '', year: '', photos: false };
// Remembered while the app is open, so going back returns to the same place.
const loaded = { home: PAGE, search: PAGE };
let filter = { ...NO_FILTER };
let selected = null; // the entry open beside the list on a wide screen
const wide = matchMedia('(min-width: 75rem)');
// A phone has a separate search screen. A PC has room to keep the search box above the list.
const narrow = matchMedia('(max-width: 63.99rem)');

// Opens the list with a filter already set, for example from the Stats screen.
export function showEntries(app, changes) {
  filter = { ...NO_FILTER, ...changes };
  loaded.search = PAGE;
  app.go({ view: 'home', search: true });
  window.scrollTo(0, 0);
}

export function homeView(app, { search: isSearch = false } = {}) {
  const { journal } = app;
  const place = isSearch ? 'search' : 'home';
  if (!isSearch && narrow.matches) filter = { ...NO_FILTER };
  const connection = connectionLine(app);
  const missed = el('button', { type: 'button', class: 'missed', onclick: () => app.go({ view: 'editor', date: addDays(today(), -1) }) });
  const notice = el('div', { class: 'reminder' });
  const recap = el('div', { class: 'recap-card' });
  const memories = el('section', { class: 'memories' });
  const list = el('div', { class: 'days' });
  const pane = el('div', { class: 'pane' });
  let reader = null;
  const count = el('p', { class: 'hint', role: 'status' });
  const results = el('div', { class: 'results' }, count);
  let shown = '';
  let typing;

  // ---- search and filters ----

  function setFilter(changes) {
    filter = { ...filter, ...changes };
    loaded[place] = PAGE;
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
  const openSearch = iconButton('search', 'Search', () => {
    loaded.search = PAGE;
    app.go({ view: 'home', search: true });
    window.scrollTo(0, 0);
  }, { class: 'icon-button find only-narrow' });
  const openRandom = iconButton('random', 'Open a random day', () => app.openRandomDay(), { class: 'icon-button random' });
  const filters = el('div', { class: 'filters', role: 'search' },
    iconButton('back', 'Close search', app.back, { class: 'icon-button only-narrow' }),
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
    filters.hidden = !days.length && !isSearch;
    openSearch.hidden = !days.length;
    openRandom.hidden = !days.some((day) => day.status === 'saved');
  }

  // ---- reading beside the list ----

  const isSelected = (day) => selected && (day.entryId ? day.entryId === selected.entryId : day.date === selected.date && !selected.entryId);
  function markSelected() {
    for (const card of list.querySelectorAll('.day')) card.ariaCurrent = wide.matches && isSelected({ date: card.dataset.date, entryId: card.dataset.entry }) ? 'true' : null;
  }
  function select(day, { isMoving = false } = {}) {
    selected = { date: day.date, entryId: day.entryId };
    reader?.destroy();
    reader = dayView(app, selected, { onMove: (other) => select(other, { isMoving: true }), onGone: () => { selected = null; } });
    pane.replaceChildren(reader.el);
    pane.scrollTop = 0;
    markSelected();
    if (isMoving) list.querySelector('.day[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
  let found = []; // what the list holds now, after search and filters
  function showPane() {
    if (!wide.matches) {
      reader?.destroy();
      reader = null;
      pane.replaceChildren();
      return;
    }
    const day = found.find(isSelected) ?? found[0];
    if (reader && day && isSelected(day)) return reader.update();
    if (day) return select(day);
    reader?.destroy();
    reader = null;
    pane.replaceChildren();
  }
  const open = (day) => (wide.matches && day.status === 'saved' ? select(day) : app.openDay(day));
  const onWidth = () => { showPane(); markSelected(); };
  wide.addEventListener('change', onWidth);

  // ---- the list ----

  const marked = (text, words) => markWords(text, words).map((part) => (part.found ? el('mark', {}, part.text) : part.text));

  // The date, moods and status share one short line, so the words get the full width.
  function dayCard(day, words) {
    const emoji = app.moodsOf(day).map((mood) => mood.emoji).join('');
    const content = day.content.trim();
    const items = day.items.join(' · ');
    const isIn = (text) => words.some((word) => text.toLocaleLowerCase().includes(word));
    const lead = content || (items ? 'Gratitude' : day.photos.length ? 'Photos' : 'No text');
    // Only a real title is bold. Without one, the entry's own words come first, as ordinary text.
    // While searching, show the text that contains the match.
    const rest = day.title ? content : '';
    const needsItems = day.title ? !rest || (!isIn(rest) && isIn(items)) : !content || (!isIn(content) && isIn(items));
    const snippet = excerpt(needsItems ? items : rest, words);
    return el('button', { type: 'button', class: 'day', 'data-date': day.date, 'data-entry': day.entryId, onclick: () => open(day) },
      el('span', { class: 'day-head' },
        el('span', { class: 'day-date' }, el('b', {}, format(day.date, { day: 'numeric' })), ` ${format(day.date, { weekday: 'short' })}`),
        emoji && el('span', { class: 'day-moods' }, emoji),
        day.status !== 'saved' && el('span', { class: `status ${day.status}` }, statusText(day.status))),
      day.title ? el('span', { class: 'day-title' }, marked(day.title, words)) : el('span', { class: 'day-lead' }, marked(excerpt(lead, words), words)),
      snippet && el('span', { class: 'day-snippet' }, marked(snippet, words)),
      day.photos.length > 0 && el('span', { class: 'day-photos' }, day.photos.slice(0, DAY_PHOTOS).map((photo) => photoImage(app, photo, 'thumb', ''))),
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
    loaded[place] = Math.max(end, PAGE);
    if (end < days.length) {
      const more = el('div', { class: 'more' });
      list.append(more);
      onceVisible(more, () => { more.remove(); showDays(days, end, end + PAGE, month, words); markSelected(); });
    }
  }

  // The small photo shows at once. The full one replaces it when the card is on screen.
  function memoryPhoto(photo) {
    const image = photoImage(app, photo, 'thumb', '');
    return onceVisible(image, () => app.photoUrl(photo, 'full').then((url) => {
      image.src = url;
      image.classList.remove('loading', 'missing');
    }).catch(() => {}));
  }

  // One card for each past year, to swipe through.
  function showMemories(days, now) {
    const found = onThisDay(days, now);
    memories.hidden = !found.length;
    memories.replaceChildren(el('h2', {}, 'On this day'), el('div', { class: 'memory-row' }, found.map(({ day, years }) => {
      const [photo] = day.photos;
      const words = day.content.trim() || day.items.join(' · ');
      return el('button', { type: 'button', class: `memory${photo ? ' has-photo' : ''}`, onclick: () => open(day) },
        photo && memoryPhoto(photo),
        day.photos.length > 1 && el('span', { class: 'memory-more' }, icon('photo'), String(day.photos.length)),
        el('span', { class: 'memory-text' },
          el('span', { class: 'memory-years' }, `${years === 1 ? '1 year ago' : `${years} years ago`} ${app.moodsOf(day).map((mood) => mood.emoji).join('')}`.trim()),
          day.title && el('span', { class: 'memory-title' }, day.title),
          (!photo || !day.title) && words && el('span', { class: 'memory-words' }, words.slice(0, 200))));
    })));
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
    if (state === shown) return reader?.update();
    shown = state;
    updateFilters(days);

    const isSearching = isFiltering(filter);
    const yesterday = addDays(now, -1);
    const isMissing = days.length > 0 && !days.some((day) => day.date === yesterday && hasDiary(day));
    missed.replaceChildren(
      el('span', {}, el('b', {}, 'Yesterday'), ` ${shortDate(yesterday)}`, el('span', { class: 'hint' }, 'Nothing written yet. Tap to write.')), icon('next'));
    showMemories(days, now);
    missed.hidden = isSearch || isSearching || !isMissing;
    showRecapCard(app, recap, days, now);
    if (isSearch || isSearching) memories.hidden = recap.hidden = true;

    found = isSearching ? days.filter((day) => matches(day, filter)) : days;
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
    showDays(found, 0, loaded[place], '', isSearching ? wordsIn(filter.text) : []);
    showPane();
    markSelected();
  }

  update();
  return {
    el: el('div', { class: 'split' },
      el('div', { class: `page entries${isSearch ? ' searching' : ''}` }, pageHead(app, 'Entries', connection, [openRandom, openSearch]), el('main', {}, notice, filters, recap, missed, memories, results, list)), pane),
    update,
    ready: () => { if (isSearch && narrow.matches && !isFiltering(filter)) searchBox.focus({ preventScroll: true }); },
    destroy() {
      clearTimeout(typing);
      reader?.destroy();
      wide.removeEventListener('change', onWidth);
    },
  };
}
