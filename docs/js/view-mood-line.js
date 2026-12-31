// The mood line in Stats. A week or month shows each day's moods. A year or longer counts days in each mood colour.
import { format, fullDate, shortDate, today } from './dates.js';
import { MOOD_GROUPS, groupsOf } from './moods.js';
import { groupLines, isWeekend, monthSentence, moodRows, peakSentence, ticksFor, weekSentence } from './mood-line.js';
import { partsOf } from './stats.js';
import { el, svg } from './ui.js';

const ROW = 32; // the height of one mood, before the text size is applied
const TOP = 8;
const FOOT = 26;
const WIDE = 512; // from here there is room for the moods' names
const GROUP_PLOT = 208;

let lit = null; // the colour whose line stands out, remembered while the app is open

export function moodLinePanel(app, stats, dates, period) {
  const isByDay = period === 'week' || period === 'month';
  return isByDay ? dayPanel(app, stats, dates, period) : groupPanel(stats, dates, period);
}

// Draws again when the width changes. The height is known from the start, so nothing below it moves.
function plot(height, label, draw, choose) {
  const unit = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
  const node = svg('svg', { 'aria-hidden': 'true' });
  const box = el('div', { class: 'mood-plot', tabIndex: 0, role: 'group', 'aria-label': label }, node);
  box.style.height = `${height * unit}px`;
  let steps = null; // where each column sits: { at(i), count }
  let current = null;
  let cross = null;

  function pick(i) {
    if (!steps || i < 0 || i >= steps.count) return;
    current = i;
    mark();
    choose(i);
  }
  function mark() {
    if (current === null) return;
    cross.setAttribute('x1', steps.at(current));
    cross.setAttribute('x2', steps.at(current));
    cross.removeAttribute('visibility');
  }
  function redraw(width) {
    node.setAttribute('width', width);
    node.setAttribute('height', height * unit);
    cross = svg('line', { class: 'plot-cross', y1: TOP * unit, y2: (height - FOOT) * unit, visibility: 'hidden' });
    node.replaceChildren();
    steps = draw(node, { width, unit, cross });
    mark();
  }
  new ResizeObserver(([{ contentRect }]) => { if (contentRect.width) redraw(contentRect.width); }).observe(box);

  const nearest = (event) => {
    const x = event.clientX - box.getBoundingClientRect().x;
    let best = 0;
    for (let i = 1; i < steps.count; i++) if (Math.abs(steps.at(i) - x) < Math.abs(steps.at(best) - x)) best = i;
    pick(best);
  };
  box.addEventListener('click', nearest);
  box.addEventListener('pointermove', (event) => { if (steps && (event.pointerType === 'mouse' || event.buttons)) nearest(event); });
  box.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    pick(current === null ? (step > 0 ? 0 : steps.count - 1) : current + step);
  });
  return box;
}

const text = (content, attributes) => {
  const node = svg('text', attributes);
  node.textContent = content;
  return node;
};

// ---- a week or a month ----

function dayPanel(app, stats, dates, period) {
  const days = partsOf(period, stats.range, { isFine: true }).map((part) => ({ date: part.from, label: part.label, moods: dates.get(part.from)?.moods ?? [] }));
  const rows = moodRows(days.map((day) => day.moods));
  if (!rows.length) return null;
  const isWeek = period === 'week';
  const now = today();
  const nameOf = (id) => app.mood(id).label;
  const line = el('p', { class: 'readout', 'aria-live': 'polite' }, 'Pick a day to see it here.');
  const open = el('button', { type: 'button', class: 'link', hidden: true }, 'Open');

  function choose(i) {
    const { date, moods } = days[i];
    const named = moods.map((id) => `${app.mood(id).emoji} ${nameOf(id)}`.trim()).join(', ');
    line.textContent = `${shortDate(date)}: ${named || (date > now ? 'still to come' : dates.has(date) ? 'no mood' : 'nothing written')}`;
    open.hidden = date > now;
    open.textContent = dates.has(date) ? 'Open' : 'Write it';
    open.setAttribute('aria-label', `${open.textContent}, ${fullDate(date)}`);
    open.onclick = () => (dates.has(date) ? app.openDay(app.journal.listDays().find((day) => day.date === date)) : app.go({ view: 'editor', date }));
  }

  function draw(node, { width, unit, cross }) {
    const isWide = width >= WIDE * unit;
    const left = (isWide ? 116 : 34) * unit;
    const bottom = (TOP + rows.length * ROW) * unit;
    const column = (width - left - 4) / days.length;
    const x = (i) => left + column * (i + 0.5);
    const y = (id) => (TOP + ROW * (rows.indexOf(id) + 0.5)) * unit;
    days.forEach((day, i) => {
      if (isWeekend(day.date)) node.append(svg('rect', { class: 'plot-weekend', x: x(i) - column / 2, y: TOP * unit, width: column, height: bottom - TOP * unit }));
    });
    for (const id of rows) {
      const mood = app.mood(id);
      node.append(svg('line', { class: 'plot-grid', x1: left, x2: width, y1: y(id), y2: y(id) }));
      // Old moods have no emoji, so the start of their name stands in.
      if (mood.emoji || isWide) node.append(text(mood.emoji || '•', { class: 'plot-emoji', x: 13 * unit, y: y(id) + 6 * unit, 'text-anchor': 'middle' }));
      if (isWide || !mood.emoji) node.append(text(isWide ? mood.label.slice(0, 11) : mood.label.replace(/^Old mood /, '').slice(0, 4), { class: 'plot-name', x: (isWide ? 32 : 0) * unit, y: y(id) + 5 * unit }));
    }
    node.append(cross);
    // The line follows the first mood of each day and stops at days without one.
    let run = [];
    const finish = () => {
      if (run.length > 1) node.append(svg('polyline', { class: 'plot-line', points: run.join(' ') }));
      run = [];
    };
    days.forEach((day, i) => (day.moods.length ? run.push(`${x(i)},${y(day.moods[0])}`) : finish()));
    finish();
    const size = (isWeek ? 7 : isWide ? 6 : 4.5) * Math.min(unit, isWeek || isWide ? 1.3 : 1);
    days.forEach((day, i) => {
      if (day.moods.length > 1) {
        const heights = day.moods.map(y);
        node.append(svg('line', { class: 'plot-join', x1: x(i), x2: x(i), y1: Math.min(...heights), y2: Math.max(...heights) }));
      }
      day.moods.forEach((id, n) => node.append(svg('circle', { class: `plot-dot ${groupsOf([id])[0] ?? ''}`, cx: x(i), cy: y(id), r: n ? size - 1 : size })));
      const number = Number(day.date.slice(8));
      const every = column > 20 * unit ? 1 : column * 5 > 24 * unit ? 5 : 10;
      const isLabelled = isWeek || number === 1 || number % every === 0;
      if (isLabelled) node.append(text(isWeek && isWide ? `${day.label} ${number}` : day.label, { class: `plot-label${isWeekend(day.date) ? ' is-weekend' : ''}`, x: x(i), y: bottom + 17 * unit, 'text-anchor': 'middle' }));
    });
    return { count: days.length, at: x };
  }

  const lead = isWeek ? weekSentence(days) : monthSentence(days, nameOf);
  return el('section', { class: 'panel line-panel' }, el('h2', {}, 'Your moods, day by day'), lead && el('p', { class: 'hint' }, lead),
    plot(TOP + rows.length * ROW + FOOT, 'Moods day by day. Use the arrow keys to move.', draw, choose),
    el('div', { class: 'readout-row' }, line, open),
    el('p', { class: 'hint note' }, 'The line follows the first mood you picked each day. Smaller dots are your other moods that day. Shaded days are weekends.'));
}

// ---- a year or longer ----

function groupPanel(stats, dates, period) {
  const now = today();
  const lines = groupLines([...dates.values()], partsOf(period, stats.range), now);
  if (!lines.length) return null;
  const used = MOOD_GROUPS.filter(({ id }) => lines.some((line) => line.counts[id]));
  const unit = period === 'year' ? 'month' : 'year';
  const ticks = ticksFor(Math.max(...lines.flatMap((line) => Object.values(line.counts))));
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' }, `Pick a ${unit} to see its numbers.`);
  const series = new Map();
  if (!used.some(({ id }) => id === lit)) lit = null;

  const keys = used.map(({ id, label }) => el('button', { type: 'button', class: 'chip', onclick() { lit = lit === id ? null : id; light(); } }, el('i', { class: `line-swatch line-${id}`, 'aria-hidden': 'true' }), label));
  function light() {
    keys.forEach((button, i) => button.setAttribute('aria-pressed', String(used[i].id === lit)));
    for (const [id, node] of series) {
      node.classList.toggle('faded', Boolean(lit) && id !== lit);
      if (id === lit) node.parentNode.append(node); // on top of the others
    }
  }

  function draw(node, { width, unit: size, cross }) {
    const left = (String(ticks.at(-1)).length * 8 + 8) * size;
    const bottom = (TOP + GROUP_PLOT) * size;
    const y = (value) => bottom - (value / ticks.at(-1)) * GROUP_PLOT * size;
    const edge = (unit === 'year' ? 18 : 12) * size; // half of the widest label
    const from = left + edge;
    const gap = lines.length > 1 ? (width - from - edge) / (lines.length - 1) : 0;
    const x = (i) => (lines.length > 1 ? from + gap * i : (left + width) / 2);
    for (const value of ticks) node.append(svg('line', { class: 'plot-grid', x1: left, x2: width, y1: y(value), y2: y(value) }), text(value, { class: 'plot-label', x: left - 6 * size, y: y(value) + 4 * size, 'text-anchor': 'end' }));
    lines.forEach((line, i) => node.append(text(gap && gap < 30 * size && line.short ? line.short : line.label, { class: 'plot-label', x: x(i), y: bottom + 19 * size, 'text-anchor': 'middle' })));
    node.append(cross);
    for (const { id } of used) {
      const group = svg('g', { class: `plot-series line-${id}` });
      const points = lines.map((line, i) => [x(i), y(line.counts[id])]);
      group.append(svg('polyline', { points: points.map((point) => point.join(',')).join(' ') }), svg('circle', { cx: points.at(-1)[0], cy: points.at(-1)[1], r: 4 * size }));
      series.set(id, group);
      node.append(group);
    }
    light();
    return { count: lines.length, at: x };
  }

  const isOpen = lines.at(-1).to > now;
  light();
  return el('section', { class: 'panel line-panel' }, el('h2', {}, `Your moods, ${unit} by ${unit}`), peakSentence(isOpen ? lines.slice(0, -1) : lines) && el('p', { class: 'hint' }, peakSentence(isOpen ? lines.slice(0, -1) : lines)),
    el('div', { class: 'line-key', role: 'group', 'aria-label': 'Mood colours' }, keys),
    plot(TOP + GROUP_PLOT + FOOT, `Days in each mood colour, ${unit} by ${unit}. Use the arrow keys to move.`, draw, (i) => {
      readout.textContent = `${lines[i].name}: ${used.map(({ id, label }) => `${label} ${lines[i].counts[id]}`).join(', ')}`;
    }),
    el('div', { class: 'readout-row' }, readout),
    el('p', { class: 'hint note' }, `Number of days in each mood colour. Pick a colour to make its line stand out.${isOpen ? ` ${period === 'year' ? format(lines.at(-1).from, { month: 'long' }) : lines.at(-1).label} is not over yet.` : ''}`));
}
