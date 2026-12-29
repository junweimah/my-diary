// The list of photos in Drive that no entry uses, with a button to throw them away.
import { fullDate, today } from './dates.js';
import { ask, count, el, photoImage } from './ui.js';
import { viewPhotos } from './view-photo.js';

// `attempt` runs an action from a button and shows what went wrong, if anything.
export function unusedPhotosPanel(app, attempt) {
  const result = el('div', { class: 'report' });

  function show({ photos, waiting }, note = '') {
    // Ticked from the start only when the very same photo is safe in an entry.
    const chosen = new Set(photos.filter((photo) => photo.copyOn));
    const go = el('button', { type: 'button', class: 'quiet danger-text', onclick: attempt(throwAway) });
    const label = () => {
      go.textContent = chosen.size ? `Move ${count(chosen.size, 'photo')} to trash` : 'Tick the photos to remove';
      go.disabled = !chosen.size;
    };
    async function throwAway() {
      const others = [...chosen].filter((photo) => !photo.copyOn).length;
      const sure = await ask({
        title: `Move ${count(chosen.size, 'photo')} to trash?`,
        body: [
          others > 0 && el('p', { class: 'warning' }, `${count(others, 'photo has', 'photos have')} no copy in your diary.`),
          'They go to Google Drive\'s trash, where you can restore them for 30 days. Your entries are not changed.',
          'If another device still shows an entry as not synced, let it sync first.',
        ],
        actions: [{ label: 'Cancel' }, { label: 'Move to trash', value: true, kind: 'danger' }],
      });
      if (!sure) return;
      const wanted = chosen.size;
      const moved = await app.unusedPhotos.trash([...chosen]);
      show(await app.unusedPhotos.find(), `${count(moved, 'photo')} moved to Google Drive's trash.${moved < wanted ? ` ${count(wanted - moved, 'photo was', 'photos were')} left, because something may be using ${wanted - moved === 1 ? 'it' : 'them'} now.` : ''}`);
    }
    const line = (photo, i) => {
      const name = photo.date ? fullDate(photo.date) : 'Unknown date';
      return el('li', {},
        el('button', { type: 'button', class: 'photo', 'aria-label': `Open the photo from ${name}`, onclick: () => viewPhotos(app, photos, i) }, photoImage(app, photo, 'thumb', '')),
        el('label', {},
          el('input', { type: 'checkbox', checked: chosen.has(photo), onchange(event) { chosen[event.target.checked ? 'add' : 'delete'](photo); label(); } }),
          el('span', {}, el('b', {}, name),
            el('span', { class: 'hint' }, photo.copyOn ? `The same photo is in your entry on ${fullDate(photo.copyOn)}.` : 'No entry has exactly this photo. Look at it before you remove it.'),
            el('span', { class: 'hint' }, `Uploaded ${fullDate(today(new Date(photo.uploaded)))}.`))));
    };
    label();
    result.replaceChildren(...[
      note && el('p', { class: 'good', role: 'status' }, note),
      photos.length ? el('p', {}, `${count(photos.length, 'photo is', 'photos are')} in your Drive but not in any entry.`)
        : !note && el('p', { role: 'status' }, 'Every photo in your Drive is used by an entry.'),
      waiting > 0 && el('p', { class: 'hint' }, `${count(waiting, 'more photo is', 'more photos are')} left out for now: uploaded in the last hour, or part of a draft or unfinished import.`),
      photos.length > 0 && el('ul', { class: 'findings picks with-photos' }, photos.map(line)),
      photos.length > 0 && go,
    ].filter(Boolean));
  }

  return el('section', { class: 'report' }, el('h2', {}, 'Unused photos'),
    el('p', {}, 'Looks for photos in your Drive that no entry uses. Nothing is removed until you say so.'),
    el('button', {
      type: 'button', class: 'quiet',
      onclick: attempt(async () => {
        result.replaceChildren(el('p', { role: 'status' }, 'Looking…'));
        try {
          show(await app.unusedPhotos.find());
        } catch (error) {
          result.replaceChildren();
          throw error;
        }
      }),
    }, 'Look for unused photos'), result);
}
