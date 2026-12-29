// Imported entries that need a decision, one at a time.
import { ask, connectionLine, count, el, iconButton, number, photoImage } from './ui.js';
import { format, fullDate, isRealDate, shortDate, today } from './dates.js';
import { AuthError } from './google-auth.js';
import { DECIDE, LOOK, kindTitle, parseNote } from './import-rows.js';
import { parseMoods } from './journal.js';

const ORDER = [...DECIDE, ...LOOK].map(([kind]) => kind);
const ABOUT_DATES = new Set(['shifted', 'doubled', 'dates_differ', 'in_app', 'overseas', 'late']);
const list = (text) => JSON.parse(text || '[]');
const nameOf = (row) => (row.title || row.content || 'Photos only').replace(/\s+/g, ' ').slice(0, 60);

export function reviewView(app) {
  const { journal, review } = app;
  const connection = connectionLine(app);
  const reasons = el('select', { 'aria-label': 'Reason', onchange() { reason = reasons.value; currentId = null; update(); } });
  const filters = el('div', { class: 'filters' }, reasons);
  const body = el('div', { class: 'review' });
  const undoBar = el('div', { class: 'reminder', role: 'status' });
  const message = el('p', { class: 'message warning', role: 'alert' });
  let reason = '';
  let currentId = null;
  let isBusy = false;
  let shown = '';

  async function act(action, nextId) {
    if (isBusy) return;
    isBusy = true;
    body.inert = true;
    message.textContent = '';
    try {
      await action();
      if (nextId !== undefined) currentId = nextId;
    } catch (error) {
      message.textContent = app.describe(error);
      if (error instanceof AuthError) journal.setSignedOut();
    }
    isBusy = false;
    body.inert = false;
    shown = '';
    update();
    if (nextId !== undefined && !message.textContent) window.scrollTo(0, 0);
  }

  const button = (text, onclick, kind = 'quiet') => el('button', { type: 'button', class: kind, onclick }, text);

  function entryCard(row, label, extra) {
    const photos = list(row.photo_ids);
    const moods = parseMoods(row.mood_id).map(app.mood).map((mood) => `${mood.emoji} ${mood.label}`.trim()).join(', ');
    const { written } = parseNote(row);
    return el('article', { class: 'review-entry' },
      el('p', { class: 'hint' }, [label, fullDate(row.date), written ? `written ${written.slice(11)}` : 'written in this app', moods].filter(Boolean).join(' · ')),
      row.title && el('h3', {}, row.title), row.content && el('p', { class: 'text' }, row.content),
      photos.length > 0 && el('div', { class: 'reading-photos' }, photos.map((photo, i) => el('span', { class: 'photo' }, photoImage(app, photo, 'thumb', `Photo ${i + 1}`)))),
      extra);
  }
  const listCard = (row, label) => el('article', { class: 'review-entry' },
    el('p', { class: 'hint' }, `${label} · ${fullDate(row.date)}`), el('ol', {}, list(row.items).map((item) => el('li', {}, item))));

  const strip = (date, suggestions) => el('ol', { class: 'strip', 'aria-label': 'The days around it' }, review.around(date).map((day) => el('li', {
    class: [day.date === date && 'here', suggestions.has(day.date) && 'suggested', !day.entries.length && 'nothing'].filter(Boolean).join(' '),
  }, el('b', {}, format(day.date, { weekday: 'short', day: 'numeric', month: 'short' })),
  day.entries.length ? day.entries.map((row) => el('span', {}, nameOf(row))) : el('span', {}, day.date > today() ? 'Not yet' : 'Empty'))));

  async function moveTo(item, date, next) {
    const others = review.entriesOn(date).filter((row) => row.id !== item.id);
    let choice = 'move';
    if (others.length) {
      choice = await ask({
        title: `${shortDate(date)} already has ${others.length === 1 ? 'an entry' : `${others.length} entries`}`, className: 'wide-dialog',
        body: [...others.map((row) => entryCard(row, 'Already there')), entryCard(item.row, 'The one you are moving')],
        actions: [{ label: 'Cancel' }, others.length === 1 && { label: 'Merge into one', value: 'merge' }, { label: 'Keep both on this date', value: 'move' }].filter(Boolean),
      });
    }
    if (choice) act(() => (choice === 'merge' ? review.merge(item, others[0]) : review.move(item, date)), next);
  }
  async function pickDate(item, next) {
    const input = el('input', { type: 'date', value: item.row.date, max: today() });
    const date = await ask({
      title: 'Move to another date', body: el('label', { class: 'field' }, 'New date', input),
      actions: [{ label: 'Cancel' }, { label: 'Move', value: () => input.value, kind: 'main' }],
    });
    if (!date || date === item.row.date) return;
    if (!isRealDate(date) || date > today()) { message.textContent = 'Choose a date that is not in the future.'; return; }
    moveTo(item, date, next);
  }

  // Moving a run one by one would keep bumping into the next entry, so it goes as a whole.
  async function moveRun(items) {
    const sure = await ask({
      title: `Move ${count(items.length, 'entry', 'entries')} back one day?`, className: 'wide-dialog',
      body: [el('ul', { class: 'findings' }, items.map(({ row, flags }) => el('li', {},
        el('b', {}, `${shortDate(row.date)} to ${shortDate(flags.find((flag) => flag.kind === 'shifted').suggest)}`), ` ${nameOf(row)}`))),
      'You can undo this.'],
      actions: [{ label: 'Cancel' }, { label: 'Move all', value: true, kind: 'main' }],
    });
    if (sure) act(() => review.moveAll(items), null);
  }

  function entryItem(item, next) {
    const { row, flags } = item;
    const run = flags.some(({ kind }) => kind === 'shifted') ? review.items().filter((other) => other.flags.some(({ kind }) => kind === 'shifted')) : [];
    const isEmpty = (date) => !review.entriesOn(date).length;
    const suggestions = new Set(flags.map((flag) => flag.suggest).filter((date) => date && date !== row.date).sort((a, b) => isEmpty(b) - isEmpty(a)));
    const others = review.entriesOn(row.date).filter((other) => other.id !== row.id);
    const isAboutDate = flags.some(({ kind }) => ABOUT_DATES.has(kind));
    return [
      strip(row.date, suggestions),
      entryCard(row, others.length ? 'This entry' : ''),
      ...others.map((other) => entryCard(other, 'Also on this date', button('Merge the two into one', async () => {
        const sure = await ask({
          title: 'Merge these two entries?', body: 'The earlier text comes first, followed by the later text. Moods and photos from both are kept. You can undo this.',
          actions: [{ label: 'Cancel' }, { label: 'Merge', value: true, kind: 'main' }],
        });
        if (sure) act(() => review.merge(item, other), next);
      }))),
      el('div', { class: 'review-actions' },
        run.length > 1 && button(`Move all ${number(run.length)} back one day`, () => moveRun(run), ''),
        ...[...suggestions].map((date, i) => button(`Move ${run.length > 1 ? 'only this ' : ''}to ${shortDate(date)}`, () => moveTo(item, date, next), i || run.length > 1 || !isEmpty(date) ? 'quiet' : '')),
        button(isAboutDate ? 'Keep this date' : 'Keep as it is', () => act(() => review.keep(item), next), [...suggestions].some(isEmpty) ? 'quiet' : ''),
        button('Pick another date', () => pickDate(item, next)),
        button('Edit', () => app.go({ view: 'editor', date: row.date, entryId: row.id }))),
    ];
  }

  function gratitudeItem(item, next) {
    const { row } = item;
    if (row.review_status !== 'held') {
      return [listCard(row, 'Grateful for'), el('div', { class: 'review-actions' },
        button('Keep as it is', () => act(() => review.keep(item), next), ''), button('Edit', () => app.go({ view: 'editor', date: row.date })))];
    }
    const mine = review.mineFor(row);
    return [mine && listCard(mine, 'Your list in this app'), listCard(row, 'From the old app'), el('div', { class: 'review-actions' },
      mine && button('Join both lists', () => act(() => review.joinLists(item), next), ''),
      mine && button('Keep only mine', () => act(() => review.keepMine(item), next)),
      button('Use the old one', () => act(() => review.useOld(item), next), mine ? 'quiet' : ''))];
  }

  function update() {
    connection.update();
    const all = review.items();
    const state = JSON.stringify([all.map(({ row }) => [row.id, row.updated_at]), reason, currentId, review.lastDecision, journal.rows.entries.length, journal.moods]);
    if (isBusy || state === shown) return;
    shown = state;

    undoBar.hidden = !review.lastDecision;
    undoBar.replaceChildren(el('span', {}, `${review.lastDecision}.`), button('Undo', () => act(review.undo, null), 'small'));

    const kinds = ORDER.map((kind) => [kind, all.filter(({ flags }) => flags.some((flag) => flag.kind === kind)).length]).filter(([, total]) => total);
    if (!kinds.some(([kind]) => kind === reason)) reason = '';
    filters.hidden = kinds.length < 2;
    reasons.replaceChildren(...[['', all.length], ...kinds].map(([kind, total]) => el('option', { value: kind }, `${kind ? kindTitle(kind) : 'All reasons'} (${number(total)})`)));
    reasons.value = reason;

    const items = reason ? all.filter(({ flags }) => flags.some((flag) => flag.kind === reason)) : all;
    if (!items.length) {
      body.replaceChildren(el('p', { class: 'empty' }, 'Nothing to review. All imported entries are settled.'));
      return;
    }
    const at = Math.max(0, items.findIndex(({ id }) => id === currentId));
    const item = items[at];
    currentId = item.id;
    const next = items[at + 1]?.id ?? null; // null starts again from the first one left
    body.replaceChildren(
      el('div', { class: 'review-head' },
        el('span', { class: 'hint' }, `${number(at + 1)} of ${number(items.length)}`),
        items.length > 1 && button('Decide later', () => { currentId = next; update(); window.scrollTo(0, 0); }, 'link')),
      el('div', {}, ...item.flags.map((flag) => el('div', { class: 'reason' }, el('h2', {}, kindTitle(flag.kind)),
        el('p', { class: 'hint' }, [flag.text, flag.otherDate && `Other date: ${fullDate(flag.otherDate)}.`].filter(Boolean).join(' '))))),
      ...(item.tab === 'Entries' ? entryItem(item, next) : gratitudeItem(item, next)).filter(Boolean),
      ...(reason && items.length > 1 && reason !== 'gratitude_in_app' ? [button(`Keep all ${number(items.length)} as they are`, async () => {
        const sure = await ask({
          title: `Keep all ${number(items.length)}?`, body: `${count(items.length, 'item')} under "${kindTitle(reason)}" will stay exactly as imported. Those with another reason still wait for you under that one. You can undo this.`,
          actions: [{ label: 'Cancel' }, { label: 'Keep all', value: true, kind: 'main' }],
        });
        if (sure) act(() => review.keepAll(items, reason), null);
      })] : []),
    );
  }

  update();
  return {
    el: el('div', { class: 'page' },
      el('header', { class: 'page-head with-back' }, iconButton('back', 'Back', app.back), el('h1', {}, 'Review'), connection.el),
      el('main', { class: 'reviewing' }, undoBar, filters, message, body)),
    update,
  };
}
