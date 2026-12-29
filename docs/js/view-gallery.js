// All photos by month, newest first. Tapping one opens its day.
import { format, longDate, monthName } from './dates.js';
import { photosByMonth } from './search.js';
import { el, onceVisible, photoImage } from './ui.js';

const PHOTOS_AT_ONCE = 60;
let loaded = { from: '', months: 0 }; // remembered, so going back returns to the same place

// `month` is the newest month to show. Earlier months follow below it.
export function gallery(app, days, month) {
  const months = photosByMonth(days, month);
  if (loaded.from !== month) loaded = { from: month, months: 0 };
  const node = el('div', { class: 'gallery' });

  const tile = ({ photo, day }) => el('button', {
    type: 'button', class: 'photo tile', 'aria-label': `Open ${longDate(day.date)}`, title: day.title || longDate(day.date), onclick: () => app.openDay(day),
  }, photoImage(app, photo, 'thumb', ''), el('span', { 'aria-hidden': 'true' }, format(day.date, { day: 'numeric' })));

  function add(start, atLeast) {
    let end = start;
    for (let total = 0; end < months.length && (end < atLeast || total < PHOTOS_AT_ONCE); end++) {
      const { month: name, photos } = months[end];
      total += photos.length;
      // The chosen month's name is already in the bar above.
      node.append(el('section', {}, name !== month && el('h2', {}, monthName(`${name}-01`)), el('div', { class: 'tiles' }, photos.map(tile))));
    }
    loaded.months = Math.max(loaded.months, end);
    if (end === months.length) return;
    const more = el('div', { class: 'more' });
    node.append(more);
    onceVisible(more, () => { more.remove(); add(end, 0); });
  }

  if (months[0]?.month !== month) node.append(el('p', { class: 'empty' }, months.length ? 'No photos in this month.' : 'No photos in this month or before it.'));
  add(0, loaded.months);
  return node;
}
