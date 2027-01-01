// Finds first times in entries written before there was a place for them. It only suggests: nothing
// is added until you tap Add. It looks for words, on this device.
import { longDate, shortDate } from './dates.js';
import { FINDER_WORDS, findFirstTimes } from './highlights.js';
import { excerpt, markWords } from './search.js';
import { ask, connectionLine, count, el, firstLine, iconButton, onceVisible } from './ui.js';

const PAGE = 15;

export function finderView(app) {
  const { journal, vault } = app;
  const connection = connectionLine(app);
  const chips = el('div', { class: 'chips' });
  const summary = el('p', { class: 'hint', role: 'status' });
  const list = el('div', { class: 'finder-list' });
  let choices = [...FINDER_WORDS];
  let chosen = new Set(FINDER_WORDS);
  let skipped = new Set();
  let isReady = false; // the words and what was skipped have been read
  let isListed = false;

  const remember = () => vault.saveFinder({ words: [...chosen], skipped: [...skipped] });

  function showWords() {
    chips.replaceChildren(
      ...choices.map((words) => el('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(chosen.has(words)),
        onclick() {
          if (!chosen.delete(words)) chosen.add(words);
          remember();
          showWords();
          search();
        },
      }, words)),
      el('button', { type: 'button', class: 'chip', onclick: addWords }, '+ Your own words'));
  }

  async function addWords() {
    const input = el('input', { type: 'text', autocomplete: 'off', maxLength: 60 });
    const answer = await ask({
      title: 'Words to look for', body: el('label', { class: 'field' }, 'For example: tried, new to me', input),
      actions: [{ label: 'Cancel' }, { label: 'Look', value: () => input.value, kind: 'main' }],
    });
    const words = [...new Set((answer ?? '').split(',').map((text) => text.trim().toLocaleLowerCase()).filter(Boolean))];
    if (!words.length) return;
    choices = [...new Set([...choices, ...words])];
    words.forEach((text) => chosen.add(text));
    remember();
    showWords();
    search();
  }

  // One suggestion. Once decided it becomes a single line that can be undone.
  function card({ day, key, found, note }) {
    const box = el('div', { class: 'finder-card' });
    const words = [found.toLocaleLowerCase()];
    const marked = (text) => markWords(text, words).map((part) => (part.found ? el('mark', {}, part.text) : part.text));
    const input = el('input', { type: 'text', value: note, placeholder: 'What did you do?', autocomplete: 'off', oninput: () => { add.disabled = !input.value.trim(); } });
    const add = el('button', {
      type: 'button', disabled: !note,
      onclick() {
        const text = input.value.trim();
        journal.mark(day, { firsts: [text] });
        decided(firstLine(text), () => journal.mark(day, { firsts: [] }));
      },
    }, 'Add');
    const skip = el('button', {
      type: 'button', class: 'quiet',
      onclick() {
        skipped.add(key);
        remember();
        decided('Skipped', () => { skipped.delete(key); remember(); });
      },
    }, 'Skip');
    function decided(what, undo) {
      const back = el('button', { type: 'button', class: 'link', onclick: () => { undo(); open(); } }, 'Undo');
      box.classList.add('is-decided');
      box.replaceChildren(el('span', {}, el('span', { class: 'hint' }, `${shortDate(day.date)} ${day.date.slice(0, 4)}`), what), back);
      back.focus({ preventScroll: true });
    }
    function open() {
      box.classList.remove('is-decided');
      box.replaceChildren(
        el('p', { class: 'hint' }, longDate(day.date)),
        day.title && el('h2', {}, marked(day.title)),
        day.content.trim() && el('p', { class: 'text' }, marked(excerpt(day.content.trim(), words))),
        el('label', { class: 'field' }, 'First time', input),
        el('div', { class: 'choices' }, add, skip, el('button', { type: 'button', class: 'link', onclick: () => app.openDay(day) }, 'Open the day')));
    }
    open();
    return box;
  }

  function search() {
    isListed = true;
    const found = findFirstTimes(journal.listDays().filter((day) => day.status === 'saved'), [...chosen], [...skipped]);
    summary.textContent = found.length ? `${count(found.length, 'entry', 'entries')} may be about a first time. Nothing is added until you tap Add.`
      : chosen.size ? 'Nothing found. You can add words of your own.' : 'Choose some words to look for.';
    list.replaceChildren();
    const show = (start) => {
      list.append(...found.slice(start, start + PAGE).map(card));
      if (start + PAGE >= found.length) return;
      const more = el('div', { class: 'more' });
      list.append(more);
      onceVisible(more, () => { more.remove(); show(start + PAGE); });
    };
    show(0);
  }

  // The list is made once and then left alone, so syncing never takes away what is being typed.
  function update() {
    connection.update();
    if (!isReady || isListed) return;
    if (journal.isLoaded) search();
    else summary.textContent = 'This works once you\'re connected to Google.';
  }

  vault.loadFinder().catch(() => null).then((saved) => {
    chosen = new Set(saved?.words ?? FINDER_WORDS);
    choices = [...new Set([...FINDER_WORDS, ...chosen])];
    skipped = new Set(saved?.skipped);
    isReady = true;
    showWords();
    update();
  });

  return {
    el: el('div', { class: 'page editing' },
      el('header', { class: 'editor-head' }, iconButton('close', 'Close', app.back)), connection.el,
      el('main', { class: 'finder' }, el('h1', {}, 'First times in old entries'), chips, summary, list)),
    update,
  };
}
