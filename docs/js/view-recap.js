// The monthly recap, the list of every recap, and the card that announces a new one.
import { format, longDate, monthName, shortDate, today } from './dates.js';
import { hasDiary } from './journal.js';
import { headline, longMonth, monthToAnnounce, recapMonths, recapOf } from './recap.js';
import { count, el, firstLine, icon, iconButton, number, photoImage, starIcon } from './ui.js';

const HIDDEN_KEY = 'mydiary-recap-hidden'; // only the month, so nothing private leaves the encrypted copy
let year = null; // remembered while the app is open, so going back returns to the same year

const emojiOf = (app, day) => app.moodsOf(day).map((mood) => mood.emoji).join('');
const describe = (item) => (item.written ? `${count(item.written, 'day')}, ${count(item.words, 'word')}` : count(item.gratitudes, 'gratitude'));

// ---- the card at the top of Entries ----

function hiddenMonth() {
  try { return localStorage.getItem(HIDDEN_KEY); } catch { return null; }
}

// Fills the box, or hides it when there is nothing to announce.
export function showRecapCard(app, box, days, now) {
  const month = monthToAnnounce(now, hiddenMonth());
  const item = month && recapMonths(days.filter((day) => day.date.startsWith(month)))[0];
  box.hidden = !item;
  if (!item) return box.replaceChildren();
  const top = item.groups.find((group) => group.count * 2 > item.withMood);
  box.replaceChildren(
    el('button', { type: 'button', class: 'recap-open', onclick: () => app.go({ view: 'recap', month }) },
      el('span', { class: 'recap-kicker' }, 'Your month in review'), el('b', {}, monthName(`${month}-01`)),
      el('span', { class: 'hint' }, `${describe(item)}${top ? `, mostly ${top.label.toLowerCase()} days` : ''}`)),
    iconButton('close', `Hide the ${longMonth(month)} recap`, () => {
      try { localStorage.setItem(HIDDEN_KEY, month); } catch { /* storage is blocked: it comes back next time */ }
      box.hidden = true;
    }));
}

// ---- every recap ----

export function recapsView(app) {
  const { journal } = app;
  const heading = el('h2', { class: 'month-name', 'aria-live': 'polite' });
  const previous = iconButton('back', 'Previous year', () => move(-1));
  const next = iconButton('next', 'Next year', () => move(1));
  const list = el('ul');
  const empty = el('p', { class: 'empty' });
  let shown = '';
  function move(step) {
    year = String(Number(year) + step);
    update();
    window.scrollTo(0, 0);
  }

  function row(item) {
    const mood = app.mood(item.mood);
    const isOpen = today().startsWith(item.month);
    return el('li', {}, el('button', { type: 'button', class: 'recap-row', onclick: () => app.go({ view: 'recap', month: item.month, fromList: true }) },
      el('b', {}, longMonth(item.month), isOpen && el('span', { class: 'hint' }, ' so far')),
      mood && el('span', { class: 'recap-mood', title: `Most often: ${mood.label}` }, mood.emoji || ''),
      item.groups.length > 0 && el('span', { class: 'recap-mix', role: 'img', 'aria-label': item.groups.map((group) => `${group.label}: ${count(group.count, 'day')}`).join(', ') }, item.groups.map((group) => {
        const part = el('i', { class: group.id });
        part.style.flexGrow = String(group.count);
        return part;
      })),
      el('span', { class: 'hint' }, describe(item))));
  }

  function update() {
    const days = journal.listDays();
    const state = JSON.stringify([today(), year, journal.isLoaded, journal.moods, days]);
    if (state === shown) return;
    const months = recapMonths(days);
    const years = months.map((item) => item.month.slice(0, 4));
    year ??= years[0] ?? today().slice(0, 4);
    shown = JSON.stringify([today(), year, journal.isLoaded, journal.moods, days]);
    heading.textContent = year;
    previous.disabled = !years.length || year <= years.at(-1);
    next.disabled = !years.length || year >= years[0];
    const own = months.filter((item) => item.month.startsWith(year));
    list.replaceChildren(...own.map(row));
    empty.hidden = own.length > 0;
    empty.textContent = !journal.isLoaded ? 'Your recaps will appear here once you\'re connected to Google.' : months.length ? `Nothing written in ${year}.` : 'Your recaps will appear here once you have written an entry.';
  }

  update();
  return {
    el: el('div', { class: 'page editing recap-page' },
      el('header', { class: 'editor-head' }, iconButton('close', 'Close', app.back)),
      el('main', { class: 'recap-list' }, el('h1', {}, 'Monthly recaps'), el('div', { class: 'month-bar' }, previous, heading, next), empty, list)),
    update,
  };
}

// ---- one month ----

export function recapView(app, { month, fromList = false }) {
  const { journal } = app;
  const body = el('main', { class: 'recap' });
  let earlier = null;
  let later = null;
  let shown = '';
  const open = (other) => other && app.go({ view: 'recap', month: other, fromList }, { replace: true });
  const previous = iconButton('back', 'Earlier month', () => open(earlier));
  const next = iconButton('next', 'Later month', () => open(later));
  const section = (title, ...children) => el('section', {}, el('h2', {}, title), ...children);

  // `why` is left out for favourites: the star says it.
  function standOut({ why, day }) {
    const [photo] = day.photos;
    return el('button', { type: 'button', class: `memory${photo ? ' has-photo' : ''}`, onclick: () => app.openDay(day) },
      photo && photoImage(app, photo, 'full', ''),
      el('span', { class: 'memory-text' }, el('span', { class: 'memory-years' }, why ? `${why} · ` : starIcon(), `${format(day.date, { weekday: 'short', day: 'numeric' })} ${emojiOf(app, day)}`.trim()),
        el('span', { class: 'memory-title' }, headline(day)), !photo && day.title && day.content.trim() && el('span', { class: 'memory-words' }, day.content.trim().slice(0, 200))));
  }

  function mix(groups) {
    return [
      el('div', { class: 'mix', role: 'img', 'aria-label': groups.map((group) => `${group.label}: ${count(group.count, 'day')}`).join(', ') }, groups.map((group) => {
        const part = el('span', { class: `mix-part ${group.id}` }, number(group.count));
        part.style.flexGrow = String(group.count);
        return part;
      })),
      el('ul', { class: 'mix-key' }, groups.map((group) => el('li', {}, el('i', { class: `swatch ${group.id}`, 'aria-hidden': 'true' }), group.label))),
    ];
  }

  function build(days) {
    const recap = recapOf(days, month, { today: today(), nameOf: (id) => app.mood(id).label });
    const parts = recap.weeks.length ? [
      recap.groups.length > 0 && section('How it felt', ...mix(recap.groups)),
      recap.firsts.length > 0 && section('First times', el('ul', { class: 'recap-firsts' }, recap.firsts.map(({ day, text }) => el('li', {}, el('button', { type: 'button', onclick: () => app.openDay(day) },
        el('span', { class: 'recap-date' }, format(day.date, { weekday: 'short', day: 'numeric' })), firstLine(text)))))),
      recap.favourites.length > 0 && section('Your favourite days', el('div', { class: 'memory-row' }, recap.favourites.map((day) => standOut({ day })))),
      recap.standOuts.length > 0 && section('Days that stood out', el('div', { class: 'memory-row' }, recap.standOuts.map(standOut))),
      section(recap.hasEntries ? 'What happened' : 'Grateful for', recap.weeks.map((week) => el('div', { class: 'recap-week' },
        el('h3', {}, week.from === week.to ? format(week.from, { day: 'numeric', month: 'long' }) : `${Number(week.from.slice(8))} to ${format(week.to, { day: 'numeric', month: 'long' })}`),
        el('ul', {}, week.days.map((day) => el('li', {}, el('button', { type: 'button', onclick: () => app.openDay(day) },
          el('span', { class: 'recap-date' }, format(day.date, { weekday: 'short', day: 'numeric' })),
          el('span', { class: `recap-title${hasDiary(day) || !recap.hasEntries ? '' : ' is-quiet'}` }, headline(day)), el('span', {}, emojiOf(app, day))))))))),
      recap.photos.length > 0 && section('Photos', el('div', { class: 'reading-photos recap-photos' }, recap.photos.map(({ photo, day }) => el('button', { type: 'button', class: 'photo', 'aria-label': `Open ${longDate(day.date)}`, title: day.title || shortDate(day.date), onclick: () => app.openDay(day) }, photoImage(app, photo, 'thumb', ''))))),
      recap.topics.length > 0 && section('Most grateful for', el('p', { class: 'text' }, recap.topics.map((topic) => `${topic.id} (${count(topic.count, 'day')})`).join(', '))),
      recap.compared && section(`Compared with ${longMonth(recap.compared.month)}`, el('dl', { class: 'recap-figures' }, recap.compared.rows.map(([label, value, before]) => el('div', { class: 'figure' }, el('dt', {}, label), el('dd', {}, el('b', {}, number(value)), el('span', {}, `${number(before)} in ${longMonth(recap.compared.month)}`)))))),
      el('p', { class: 'hint' }, 'Worked out on this device from your own entries. Nothing is sent anywhere.'),
    ] : [el('p', { class: 'empty' }, journal.isLoaded ? 'Nothing written in this month.' : 'This recap will appear once you\'re connected to Google.')];
    body.replaceChildren(el('header', {}, el('p', { class: 'reading-date' }, recap.isOpen ? 'Your month so far' : 'Your month in review'), el('h1', {}, monthName(`${month}-01`)), recap.lead && el('p', { class: 'text' }, recap.lead)), ...parts.filter(Boolean));
  }

  function update() {
    const days = journal.listDays();
    const state = JSON.stringify([today(), journal.isLoaded, journal.moods, days]);
    if (state === shown) return;
    shown = state;
    const months = [...new Set(days.map((day) => day.date.slice(0, 7)))]; // newest first
    earlier = months.find((other) => other < month) ?? null;
    later = months.findLast((other) => other > month) ?? null;
    for (const [button, other, name] of [[previous, earlier, 'Earlier'], [next, later, 'Later']]) {
      button.disabled = !other;
      button.title = other ? `${name}: ${monthName(`${other}-01`)}` : `No ${name.toLowerCase()} month`;
    }
    build(days);
  }

  update();
  return {
    el: el('div', { class: 'page editing recap-page' },
      el('header', { class: 'editor-head' }, iconButton('close', 'Close', app.back), el('span', { class: 'status' }),
        !fromList && el('button', { type: 'button', class: 'link all-months', onclick: () => app.go({ view: 'recaps' }) }, 'All months'), previous, next),
      body),
    update,
  };
}

// The line in Stats that leads to every recap.
export const recapsLink = (app, days) => el('button', { type: 'button', class: 'missed recap-link', onclick: () => app.go({ view: 'recaps' }) },
  el('span', {}, el('b', {}, 'Monthly recaps'), el('span', { class: 'hint' }, `Every month since ${monthName(days.at(-1).date)}`)), icon('next'));
