// The list of past entries, and the button to write a new one.
import { addDays, format, monthName, shortDate, today } from './dates.js';
import { hasDiary } from './journal.js';
import { connectionLine, el, icon, onceVisible, photoImage, statusText } from './ui.js';

const PAGE = 40;
let loaded = PAGE; // remembered so going back returns to the same place in a long list

export function navBar(app, current) {
  const tab = (view, name, label) => el('button', {
    type: 'button', class: 'tab', 'aria-current': current === view ? 'page' : null, onclick: () => current !== view && app.go({ view }),
  }, icon(name), label);
  return el('nav', { 'aria-label': 'Main' },
    tab('home', 'entries', 'Entries'),
    el('button', { type: 'button', class: 'write', 'aria-label': 'New entry', title: 'New entry', onclick: () => app.go({ view: 'editor', date: today() }) }, icon('plus')),
    tab('settings', 'settings', 'Settings'),
  );
}

export function homeView(app) {
  const { journal } = app;
  const connection = connectionLine(app);
  const reminder = el('div', { class: 'reminder' });
  const list = el('div', { class: 'days' });
  let shown = '';

  function dayCard(day) {
    const mood = app.mood(day.mood_id);
    const firstLine = day.content.trim().split('\n')[0];
    const title = day.title || firstLine || (day.items.length ? 'Gratitude' : day.photos.length ? 'Photos' : 'No text');
    const rest = day.title ? day.content.trim() : day.content.trim().slice(firstLine.length).trim();
    const snippet = (rest || day.items.join(' · ')).slice(0, 240);
    const facts = [
      mood && mood.label,
      day.items.length && `${day.items.length} ${day.items.length === 1 ? 'gratitude' : 'gratitudes'}`,
      day.photos.length > 1 && `${day.photos.length} photos`,
    ].filter(Boolean).join(' · ');
    return el('button', { type: 'button', class: 'day', onclick: () => app.go({ view: 'editor', date: day.date, entryId: day.entryId }) },
      el('span', { class: 'day-date' }, el('b', {}, format(day.date, { day: 'numeric' })), format(day.date, { weekday: 'short' })),
      el('span', { class: 'day-text' },
        el('span', { class: 'day-title' }, mood?.emoji ? `${mood.emoji} ` : '', title),
        snippet && el('span', { class: 'day-snippet' }, snippet),
        el('span', { class: 'day-facts' },
          day.status !== 'saved' && el('span', { class: `status ${day.status}` }, statusText(day.status)), facts),
      ),
      day.photos.length > 0 && photoImage(app, day.photos[0], 'thumb', ''),
    );
  }

  function showDays(days, start, end, lastMonth) {
    let month = lastMonth;
    for (const day of days.slice(start, end)) {
      if (day.date.slice(0, 7) !== month) {
        month = day.date.slice(0, 7);
        list.append(el('h2', {}, monthName(day.date)));
      }
      list.append(dayCard(day));
    }
    loaded = Math.max(end, PAGE);
    if (end < days.length) {
      const more = el('div', { class: 'more' });
      list.append(more);
      onceVisible(more, () => { more.remove(); showDays(days, end, end + PAGE, month); });
    }
  }

  function update() {
    connection.update();
    const days = journal.listDays();
    const state = JSON.stringify([today(), journal.isLoaded, journal.unreadable, journal.moods, days]);
    if (state === shown) return;
    shown = state;

    const yesterday = addDays(today(), -1);
    const isMissing = days.length > 0 && !days.some((day) => day.date === yesterday && hasDiary(day));
    reminder.hidden = !isMissing;
    reminder.replaceChildren(
      el('span', {}, `Nothing written for yesterday, ${shortDate(yesterday)}.`),
      el('button', { type: 'button', class: 'small', onclick: () => app.go({ view: 'editor', date: yesterday }) }, 'Write it'),
    );

    list.replaceChildren();
    if (journal.unreadable) {
      list.append(el('p', { class: 'warning' }, `${journal.unreadable} rows in your Sheet can't be shown because their date or id is not readable. They have not been changed.`));
    }
    if (!days.length) {
      list.append(el('p', { class: 'empty' }, journal.isLoaded
        ? 'No entries yet. Tap + to write your first one.'
        : 'Your entries will appear here once you\'re connected to Google.'));
    }
    showDays(days, 0, loaded, '');
  }

  update();
  return {
    el: el('div', { class: 'page' }, el('header', { class: 'page-head' }, el('h1', {}, 'My Diary'), connection.el), el('main', {}, reminder, list), navBar(app, 'home')),
    update,
  };
}
