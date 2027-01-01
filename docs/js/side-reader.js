// An entry open beside a list on a wide screen. Used by Entries and Highlights.
import { el } from './ui.js';
import { dayView } from './view-day.js';

const wide = matchMedia('(min-width: 75rem)');

// `memory.day` is the day that was open. The caller keeps it, so going back returns to the same one.
// `among` says which highlights the arrows move through, if not every day.
export function sideReader(app, { memory, list, among = () => undefined }) {
  const pane = el('div', { class: 'pane' });
  let reader = null;
  let latest = [];
  let all = [];

  const isOpen = ({ date, entryId }) => Boolean(memory.day) && (memory.day.entryId ? entryId === memory.day.entryId : date === memory.day.date);
  function mark() {
    for (const card of list.querySelectorAll('.day')) card.ariaCurrent = wide.matches && isOpen({ date: card.dataset.date, entryId: card.dataset.entry }) ? 'true' : null;
  }
  function clear() {
    reader?.destroy();
    reader = null;
    pane.replaceChildren();
  }
  function select(day, { isMoving = false } = {}) {
    memory.day = { date: day.date, entryId: day.entryId };
    reader?.destroy();
    reader = dayView(app, { ...memory.day, among: among() }, { onMove: (other) => select(other, { isMoving: true }), onGone: () => { memory.day = null; } });
    pane.replaceChildren(reader.el);
    pane.scrollTop = 0;
    mark();
    if (isMoving) list.querySelector('.day[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
  // Opens the day that was open, or else the first in the list. A day in `others` stays open
  // although it has left the list, for example when its star was just taken away.
  function show(days = latest, others = days) {
    latest = days;
    all = others;
    if (!wide.matches) clear();
    else {
      const day = all.find(isOpen) ?? days[0];
      if (!day) clear();
      else if (reader && isOpen(day)) reader.update();
      else select(day);
    }
    mark();
  }
  const onWidth = () => show(latest, all);
  wide.addEventListener('change', onWidth);

  return {
    el: pane, show, mark,
    update: () => reader?.update(),
    open: (day) => (wide.matches && day.status === 'saved' ? select(day) : app.openDay(day, { among: among() })),
    // For a list that now holds something else.
    restart(days) {
      if (!days.some(isOpen)) memory.day = null;
      clear();
    },
    destroy() {
      reader?.destroy();
      wide.removeEventListener('change', onWidth);
    },
  };
}
