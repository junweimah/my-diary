// The Stats screen: moods, writing and gratitudes for a week, month, year or all time.
import { addDays, format, fullDate, monthName, today } from './dates.js';
import { connectionLine, count, el, iconButton, number } from './ui.js';
import { groupsOf } from './moods.js';
import { groupDays, partsOf, rangeName, rangeOf, statsFor, stepDate, streaks } from './stats.js';
import { pageHead } from './shell.js';
import { showEntries } from './view-home.js';
import { moodLinePanel } from './view-mood-line.js';
import { recapsLink } from './view-recap.js';

const PERIODS = [['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['all', 'All']];
const TOP_MOODS = 8;
const BRIGHTNESS = [60, 150, 300]; // words for each brighter step
const levelOf = (words) => 1 + BRIGHTNESS.filter((limit) => words >= limit).length;

// Remembered while the app is open, so going back returns to the same place.
let period = 'month';
let date = null;
let picked = null; // the mood whose days are lit
let matrixKind = 'time';
let showsAllMoods = false;

export function statsView(app) {
  const { journal } = app;
  const connection = connectionLine(app);
  const body = el('div', { class: 'stats' });
  const heading = el('h2', { class: 'period-name', 'aria-live': 'polite' });
  const before = iconButton('back', 'Earlier', () => move(-1));
  const after = iconButton('next', 'Later', () => move(1));
  const tabs = PERIODS.map(([id, label]) => el('button', { type: 'button', onclick: () => { period = id; update(); } }, label));
  let shown = '';
  let dates = new Map();
  let grouped = null;

  date ??= today();
  function move(step) {
    date = stepDate(period, date, step);
    if (date > today()) date = today();
    update();
  }

  function moodName(id) {
    const mood = app.mood(id);
    // Old moods have no emoji yet. Where there is no room for the name, their number stands in: "cute 010" is "c010".
    const code = !mood.emoji && el('span', { class: 'mood-code' }, mood.label.replace(/^Old mood /, '').replace(/^(\S)\S* (?=\d)/, '$1').slice(0, 5));
    return el('span', { class: 'mood-name' }, el('span', { class: `emoji${code ? ' no-emoji' : ''}`, 'aria-hidden': 'true' }, mood.emoji || '•'), code, el('span', { class: 'mood-label' }, mood.label));
  }
  const panel = (className, title, ...children) => el('section', { class: `panel ${className}` }, el('h2', {}, title), ...children);
  // On narrow screens months shrink to one letter.
  const labelOf = (part) => (part.short ? [el('span', { class: 'long' }, part.label), el('span', { class: 'short' }, part.short)] : part.label);
  // A line of text that says what the mark under your finger or mouse stands for.
  const readout = (text) => el('p', { class: 'readout', 'aria-live': 'polite' }, text);

  // ---- the mood colours ----

  function mixPanel(stats) {
    const groups = stats.groups.filter((group) => group.count);
    const most = Math.max(...groups.map((group) => group.count));
    const top = groups.filter((group) => group.count === most);
    const line = [stats.written ? `You wrote on ${number(stats.written)} of ${count(stats.possible, 'day')}.` : 'Nothing written in this period.',
      top.length && top.length < 3 && `${top.map((group) => group.label).join(' and ')} days came up most.`].filter(Boolean).join(' ');
    return el('section', { class: 'panel mix-panel' }, el('h2', {}, line),
      groups.length > 0 && el('div', { class: 'mix', role: 'img', 'aria-label': groups.map((group) => `${group.label}: ${count(group.count, 'day')}`).join(', ') }, groups.map((group) => {
        const part = el('span', { class: `mix-part ${group.id}`, title: `${group.label}: ${count(group.count, 'day')}` }, number(group.count));
        part.style.flexGrow = String(group.count);
        return part;
      })),
      groups.length > 0 && el('ul', { class: 'mix-key' }, groups.map((group) => el('li', {}, el('i', { class: `swatch ${group.id}`, 'aria-hidden': 'true' }), group.label))),
      stats.hasMixedDays && el('p', { class: 'hint' }, 'Number of days. A day with two kinds of mood counts in both.'));
  }

  // ---- key figures ----

  function figures(stats, streak) {
    const figure = (value, label, note) => el('div', { class: 'figure' }, el('dt', {}, label), el('dd', {}, el('b', {}, typeof value === 'number' ? number(value) : value), note && el('span', {}, note)));
    const average = stats.written ? Math.round(stats.words / stats.written) : 0;
    return el('dl', { class: 'panel figures' },
      figure(stats.written, 'Days written', `of ${number(stats.possible)}`),
      figure(stats.words, 'Words', average > 0 && `about ${number(average)} a day`),
      figure(stats.gratitudes, 'Gratitudes'),
      figure(stats.photos, 'Photos'),
      figure(streak.current, 'Current streak', streak.current === 1 ? 'day' : 'days'),
      figure(streak.longest.length, 'Longest streak', streak.longest.length > 1 ? `days, to ${format(streak.longest.to, { month: 'short', year: 'numeric' })}` : 'days'));
  }

  // ---- moods ----

  function moodPanel(stats) {
    if (!stats.moods.length) return panel('moods-panel', 'Moods', el('p', { class: 'hint' }, 'No moods in this period.'));
    const most = stats.moods[0].count;
    const list = showsAllMoods ? stats.moods : stats.moods.slice(0, TOP_MOODS);
    const previous = { week: 'Last week', month: 'Last month', year: 'Last year' }[period];
    const earlier = stats.isOpen ? `${previous}*` : { week: 'Week before', month: 'Month before', year: 'Year before' }[period];
    const rows = list.map((mood) => {
      const bar = el('span', { class: 'bar' });
      bar.style.setProperty('--size', mood.count / most);
      const [group] = groupsOf([mood.id]);
      if (group) bar.classList.add('coloured', group);
      return el('li', {}, el('button', {
        type: 'button', 'aria-pressed': String(picked === mood.id), 'aria-label': `${app.mood(mood.id).label}, ${count(mood.count, 'day')}`,
        onclick() { picked = picked === mood.id ? null : mood.id; update(); },
      }, moodName(mood.id), el('span', { class: 'track' }, bar), el('b', {}, number(mood.count)), stats.hasBefore && el('span', { class: 'before' }, number(mood.before))));
    });
    return panel('moods-panel', 'Moods',
      el('p', { class: 'hint' }, 'Days with each mood. Pick one to see when they were.'),
      stats.hasBefore && el('p', { class: 'bar-heads', 'aria-hidden': 'true' }, el('span', {}, 'Days'), el('span', {}, earlier)),
      el('ul', { class: `bars${stats.hasBefore ? ' with-before' : ''}` }, rows),
      stats.hasBefore && stats.isOpen && el('p', { class: 'hint' }, '* Up to the same day, so the two can be compared.'),
      el('div', { class: 'choices' },
        stats.moods.length > TOP_MOODS && el('button', { type: 'button', class: 'link', onclick() { showsAllMoods = !showsAllMoods; update(); } }, showsAllMoods ? 'Show fewer' : `Show all ${stats.moods.length}`),
        picked && el('button', { type: 'button', class: 'link', onclick: () => showEntries(app, { mood: picked, year: period === 'all' ? '' : stats.range.from.slice(0, 4) }) }, `See ${app.mood(picked).label} entries${period === 'all' ? '' : ` in ${stats.range.from.slice(0, 4)}`}`)));
  }

  function matrixPanel(stats) {
    if (!stats.moods.length) return null;
    const canSwitch = period !== 'week';
    const parts = canSwitch && matrixKind === 'weekday' ? stats.byWeekday : stats.overTime;
    const moods = stats.moods.slice(0, TOP_MOODS);
    const most = Math.max(...moods.flatMap(({ id }) => parts.map((part) => part.moods.get(id) ?? 0)));
    const unit = { week: 'day', month: 'week', year: 'month', all: 'year' }[period];
    const choice = (kind, label) => el('button', { type: 'button', 'aria-pressed': String(parts === (kind === 'time' ? stats.overTime : stats.byWeekday)), onclick() { matrixKind = kind; swap(); } }, label);
    // Only this table is drawn again. Rebuilding the whole page could move it under your finger.
    const swap = () => {
      const next = matrixPanel(stats);
      own.replaceWith(next);
      next.querySelector('.segments [aria-pressed="true"]').focus({ preventScroll: true });
    };
    const own = panel('matrix-panel', 'Moods over time',
      canSwitch && el('div', { class: 'segments small-segments', role: 'group', 'aria-label': 'Group by' }, choice('time', `By ${unit}`), choice('weekday', 'By weekday')),
      el('div', { class: 'matrix-scroll' }, el('table', { class: 'matrix' },
        el('thead', {}, el('tr', {}, el('td'), parts.map((part) => el('th', { scope: 'col', title: part.name }, labelOf(part))))),
        el('tbody', {}, moods.map(({ id }) => el('tr', { class: picked === id ? 'is-picked' : null },
          el('th', { scope: 'row', title: app.mood(id).label }, moodName(id)),
          parts.map((part) => {
            const value = part.moods.get(id) ?? 0;
            return el('td', { class: `lit-${value ? Math.ceil((value / most) * 4) : 0}`, title: `${app.mood(id).label}, ${part.name}: ${count(value, 'day')}` }, value || '');
          })))))),
      el('p', { class: 'hint' }, `Number of days with each mood${stats.moods.length > TOP_MOODS ? `, for your top ${TOP_MOODS}` : ''}.`));
    return own;
  }

  function pairPanel(stats) {
    if (!stats.pairs.length) return null;
    return panel('pairs-panel', 'Moods that go together',
      el('ul', { class: 'pairs' }, stats.pairs.map(({ ids, count: total }) => el('li', {}, el('span', {}, ids.map(moodName)), el('b', {}, count(total, 'day'))))));
  }

  // ---- the lit days ----

  function daysPanel(stats) {
    const isAll = period === 'all';
    const year = stats.range.from.slice(0, 4);
    const now = today();
    const rows = isAll ? stats.overTime.toReversed().map((part) => ({ label: part.label, cells: partsOf('year', rangeOf('year', part.from)) }))
      : partsOf('year', rangeOf('year', stats.range.from)).map((part) => ({ label: part.label, cells: partsOf('month', part, { isFine: true }) }));
    const describe = (cell) => {
      if (isAll) {
        const { written, withMood, possible } = cell;
        return [`${cell.name}: ${picked ? `${app.mood(picked).label} on ${count(withMood, 'day')}` : `${number(written)} of ${count(possible, 'day')} written`}`, ''];
      }
      const day = dates.get(cell.from);
      const moods = (day?.moods ?? []).map((id) => `${app.mood(id).emoji} ${app.mood(id).label}`.trim()).join(', ');
      return [`${fullDate(cell.from)}: ${day?.isWritten ? [moods, count(day.words, 'word')].filter(Boolean).join(', ') : day ? count(day.items.length, 'gratitude') : 'nothing written'}`, cell.from];
    };
    const start = isAll ? (picked ? `Months with more ${app.mood(picked).label} days stand out more.` : 'Months with more days written stand out more.') : 'Pick a day to see it here.';
    const line = readout(start);
    const open = el('button', { type: 'button', class: 'link', hidden: true }, 'Open');
    const cells = [];
    let current = null;

    function choose(cell) {
      current?.node.classList.remove('is-current');
      current = cell;
      cell.node.classList.add('is-current');
      const [text, day] = describe(cell);
      line.textContent = text;
      open.hidden = !day;
      open.textContent = dates.has(day) ? 'Open' : 'Write it';
      open.onclick = () => (dates.has(day) ? app.openDay(journal.listDays().find((item) => item.date === day)) : app.go({ view: 'editor', date: day }));
    }

    const all = [...dates.values()];
    const most = isAll && picked ? Math.max(1, ...rows.flatMap((row) => row.cells.map((cell) => all.filter((day) => day.date >= cell.from && day.date <= cell.to && day.moods.includes(picked)).length))) : 0;
    const grid = el('div', { class: `lights${isAll ? ' by-month' : ''}`, tabIndex: 0, role: 'group', 'aria-label': `${isAll ? 'Every month' : `Every day of ${year}`}. Use the arrow keys to move.` });
    rows.forEach((row, y) => {
      const isInRange = !isAll && row.cells.some((cell) => cell.to >= stats.range.from && cell.from <= stats.range.to);
      grid.append(el('span', { class: `lights-label${isInRange && period !== 'year' ? ' is-here' : ''}` }, row.label));
      row.cells.forEach((part, x) => {
        const cell = { ...part, x, y };
        let level = 0;
        let isDim = false;
        if (isAll) {
          const own = all.filter((day) => day.date >= part.from && day.date <= part.to);
          cell.written = own.filter((day) => day.isWritten).length;
          cell.withMood = own.filter((day) => day.moods.includes(picked)).length;
          cell.possible = partsOf('month', part, { isFine: true }).length;
          const share = picked ? cell.withMood / most : cell.written / cell.possible;
          level = Math.ceil(share * 4);
        } else {
          const day = dates.get(part.from);
          if (picked) {
            level = day?.moods.includes(picked) ? 4 : 0;
            isDim = !level && Boolean(day?.isWritten);
          } else level = day?.isWritten ? levelOf(day.words) : 0;
        }
        const isFuture = part.from > now;
        cell.node = el('i', { class: `lit-${isFuture ? 'none' : isDim ? 'dim' : level}` });
        cell.node.style.gridColumn = String(x + 2);
        if (!isFuture) cells.push(cell);
        grid.append(cell.node);
      });
    });
    const find = (node) => cells.find((cell) => cell.node === node);
    grid.addEventListener('pointerover', (event) => { const cell = event.pointerType === 'mouse' && find(event.target); if (cell) choose(cell); });
    grid.addEventListener('click', (event) => {
      // Cells are small on a phone, so the nearest one counts.
      const near = cells.map((cell) => { const box = cell.node.getBoundingClientRect(); return { cell, gap: Math.hypot(event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2) }; }).sort((a, b) => a.gap - b.gap)[0];
      if (near && near.gap < 40) choose(near.cell);
    });
    grid.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !open.hidden) return open.click();
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = current ? cells.find((cell) => cell.x === current.x + step[0] && cell.y === current.y + step[1]) : cells.at(-1);
      if (next) choose(next);
    });
    const scale = !picked && el('p', { class: 'scale hint' }, isAll ? 'Fewer days' : 'Fewer words', [0, 1, 2, 3, 4].map((level) => el('i', { class: `lit-${level}` })), isAll ? 'More days' : 'More words');
    const title = isAll ? 'Every month' : `Every day of ${year}`;
    return panel('days-panel', picked ? `${title}: ${app.mood(picked).emoji} ${app.mood(picked).label}` : title,
      grid, el('div', { class: 'readout-row' }, line, open),
      scale || el('button', { type: 'button', class: 'link', onclick() { picked = null; update(); } }, 'Show all days again'));
  }

  // ---- words ----

  function wordsPanel(stats) {
    const most = Math.max(...stats.writing.map((part) => part.words));
    if (!most) return null;
    const step = 10 ** Math.floor(Math.log10(most));
    const top = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((times) => times * step).find((value) => value >= most);
    const best = stats.writing.find((part) => part.words === most);
    const start = `Most: ${best.name}, ${count(best.words, 'word')}.`;
    const line = readout(start);
    const every = stats.writing.length > 12 ? 7 : 1;
    const columns = stats.writing.map((part, i) => {
      const bar = el('span', { class: 'column' });
      bar.style.setProperty('--size', part.words / top);
      const text = `${part.name}: ${count(part.words, 'word')}`;
      const tell = () => { line.textContent = text; };
      return el('li', {}, el('button', { type: 'button', 'aria-label': text, tabIndex: part.isFuture ? -1 : 0, onpointerenter: tell, onfocus: tell, onclick: tell, onpointerleave: () => { line.textContent = start; } }, bar),
        el('span', { class: 'column-label', 'aria-hidden': 'true' }, i % every ? '' : labelOf(part)));
    });
    const chart = el('ol', { class: `columns${stats.writing.length > 12 ? ' many' : ''}` }, columns);
    return panel('words-panel', 'Words written', line,
      el('div', { class: 'plot' }, el('div', { class: 'axis', 'aria-hidden': 'true' }, [top, top / 2, 0].map((value) => el('span', {}, number(value)))), chart));
  }

  // ---- gratitudes ----

  function topicPanel(stats) {
    if (!stats.topics.length) return null;
    const most = stats.topics[0].count;
    return panel('topics-panel', 'What you are grateful for',
      el('p', { class: 'hint' }, 'Words that come up on the most days. Pick one to find them.'),
      el('ul', { class: 'bars topics' }, stats.topics.map((topic) => {
        const bar = el('span', { class: 'bar' });
        bar.style.setProperty('--size', topic.count / most);
        return el('li', {}, el('button', {
          type: 'button', 'aria-label': `${topic.id}, ${count(topic.count, 'day')}. Search for it`, onclick: () => showEntries(app, { text: topic.id }),
        }, el('span', { class: 'topic' }, topic.id), el('span', { class: 'track' }, bar), el('b', {}, number(topic.count))));
      })));
  }

  function update() {
    connection.update();
    const days = journal.listDays();
    const now = today();
    const data = JSON.stringify([now, journal.moods, journal.isLoaded, days]);
    const state = data + JSON.stringify([period, date, picked, showsAllMoods]);
    if (state === shown) return;
    shown = state;
    if (grouped !== data) {
      grouped = data;
      dates = groupDays(days);
    }
    const stats = statsFor(dates, { period, date, today: now });
    const earliest = days.at(-1)?.date ?? now;
    heading.textContent = rangeName(period, stats.range);
    before.disabled = period === 'all' || stats.range.from <= earliest;
    after.disabled = period === 'all' || stats.range.to >= now;
    before.hidden = after.hidden = period === 'all';
    tabs.forEach((button, i) => button.setAttribute('aria-pressed', String(PERIODS[i][0] === period)));
    if (!days.length) {
      body.replaceChildren(el('p', { class: 'empty' }, journal.isLoaded ? 'Your statistics will appear here once you have written an entry.' : 'Your statistics will appear here once you\'re connected to Google.'));
      return;
    }
    body.replaceChildren(...[recapsLink(app, days), mixPanel(stats), figures(stats, streaks(dates, now)), daysPanel(stats), moodPanel(stats), moodLinePanel(app, stats, dates, period), matrixPanel(stats), wordsPanel(stats), pairPanel(stats), topicPanel(stats)].filter(Boolean));
  }

  update();
  return {
    el: el('div', { class: 'page wide-page' }, pageHead(app, 'Stats', connection),
      el('div', { class: 'period' }, el('div', { class: 'segments', role: 'group', 'aria-label': 'Period' }, tabs), el('div', { class: 'stepper' }, before, heading, after)),
      el('main', {}, body)),
    update,
  };
}
