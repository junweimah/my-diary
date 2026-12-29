// One photo at a time, filling the whole screen. Swipe, use the arrows or the arrow keys.
import { el, iconButton } from './ui.js';
import { blackBar } from './theme.js';

const scrolling = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');

// `actionsFor(index)` gives extra buttons as [{ label, value, kind }].
// Resolves to { index, value } when one is chosen, or null when closed.
export function viewPhotos(app, photos, start = 0, actionsFor = () => []) {
  return new Promise((resolve) => {
    let index = start;
    let target = start; // where the strip is heading, so quick presses each count
    const loaded = new Set();
    const slides = photos.map((photo, i) => el('div', { class: 'slide' }, el('img', { alt: `Photo ${i + 1} of ${photos.length}`, hidden: true }), el('p', { role: 'status' }, 'Loading…')));
    const strip = el('div', { class: 'strip-of-photos', tabIndex: -1, onscroll: onScroll, onscrollend: () => { target = index; }, onclick: () => dialog.classList.toggle('bare') }, slides);
    const position = el('span', { class: 'viewer-count', role: 'status' });
    const previous = iconButton('back', 'Previous photo', () => go(target - 1), { class: 'icon-button viewer-previous' });
    const next = iconButton('next', 'Next photo', () => go(target + 1), { class: 'icon-button viewer-next' });
    const actions = el('div', { class: 'viewer-actions' });

    // The small version shows at once, then the full one takes its place.
    async function load(i) {
      if (!photos[i] || loaded.has(i)) return;
      loaded.add(i);
      const [image, note] = slides[i].children;
      let hasFull = false;
      const show = (url) => { image.src = url; image.hidden = false; note.hidden = true; };
      app.photoUrl(photos[i], 'thumb').then((url) => { if (!hasFull) show(url); }).catch(() => {});
      try {
        const url = await app.photoUrl(photos[i], 'full');
        hasFull = true;
        show(url);
      } catch {
        loaded.delete(i);
        note.textContent = 'The full photo will load when you are connected to Google.';
        note.hidden = false;
      }
    }

    function show(i) {
      index = i;
      position.textContent = photos.length > 1 ? `${i + 1} of ${photos.length}` : '';
      previous.hidden = i === 0;
      next.hidden = i === photos.length - 1;
      actions.replaceChildren(...actionsFor(i).map(({ label, value, kind = '' }) => el('button', { type: 'button', class: kind, onclick: () => finish({ index, value }) }, label)));
      [i, i + 1, i - 1].forEach(load);
    }
    function onScroll() {
      const i = Math.round(strip.scrollLeft / strip.clientWidth);
      if (i !== index && photos[i]) show(i);
    }
    function go(i) {
      if (!photos[i]) return;
      target = i;
      strip.scrollTo({ left: i * strip.clientWidth, behavior: scrolling() });
    }
    function finish(answer) {
      if (!dialog.isConnected) return;
      dialog.close();
      dialog.remove();
      blackBar(false);
      resolve(answer);
    }

    // "close" also covers the Escape key and the phone's Back button.
    const dialog = el('dialog', {
      class: 'viewer', 'aria-label': 'Photo', onclose: () => finish(null),
      onkeydown(event) {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        go(target + step);
      },
    }, strip, el('div', { class: 'viewer-head' }, position, iconButton('close', 'Close', () => finish(null))), previous, next, actions);
    document.body.append(dialog);
    blackBar(true);
    dialog.showModal();
    strip.scrollTo({ left: start * strip.clientWidth, behavior: 'instant' });
    show(start);
  });
}
