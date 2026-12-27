// Writing one day: date, mood, title, text, photos and gratitude list.
import { addDays, longDate, shortDate, today } from './dates.js';
import { isEmpty, parseMoods } from './journal.js';
import { preparePhoto } from './photos.js';
import { ask, connectionLine, el, icon, iconButton, photoImage, statusText } from './ui.js';

const FIRST_ROWS = 3;
const canGrow = CSS.supports('field-sizing', 'content');

function growing(textarea) {
  if (canGrow) return textarea;
  const fit = () => { textarea.style.height = 'auto'; textarea.style.height = `${textarea.scrollHeight}px`; };
  textarea.addEventListener('input', fit);
  requestAnimationFrame(fit);
  return textarea;
}

// A numbered list: Enter adds a row, the grip reorders, × deletes.
function gratitudeList(items, onChange) {
  const list = el('ol', { class: 'gratitude' });
  const boxes = () => [...list.querySelectorAll('textarea')];
  const changed = () => onChange(boxes().map((box) => box.value));

  function addRow(text = '', before = null) {
    const box = growing(el('textarea', {
      rows: 1, value: text, enterKeyHint: 'next', 'aria-label': 'Something I\'m grateful for',
      onbeforeinput(event) {
        if (event.inputType !== 'insertLineBreak' && event.inputType !== 'insertParagraph') return;
        event.preventDefault();
        const next = row.nextSibling?.querySelector('textarea');
        (next && !next.value ? next : addRow('', row.nextSibling)).focus();
      },
      oninput() {
        // Pasted text with several lines becomes several rows.
        const [first, ...rest] = box.value.split(/\r?\n/);
        if (rest.length) {
          box.value = first;
          const next = row.nextSibling;
          rest.filter((line) => line.trim()).forEach((line) => addRow(line, next));
        }
        changed();
      },
      onkeydown(event) {
        if (event.key !== 'Backspace' || box.value || list.children.length === 1) return;
        event.preventDefault();
        const neighbour = row.previousElementSibling ?? row.nextElementSibling;
        row.remove();
        neighbour.querySelector('textarea').focus();
        changed();
      },
    }));
    const grip = iconButton('grip', 'Drag to reorder, or use the arrow keys', null, {
      onpointerdown(event) {
        event.preventDefault();
        grip.setPointerCapture(event.pointerId);
        row.classList.add('dragging');
      },
      onpointermove(event) {
        if (!row.classList.contains('dragging')) return;
        const middle = (other) => { const { top, height } = other.getBoundingClientRect(); return top + height / 2; };
        // Move the neighbours, not this row: taking it out of the page would end the drag.
        while (row.previousElementSibling && event.clientY < middle(row.previousElementSibling)) row.after(row.previousElementSibling);
        while (row.nextElementSibling && event.clientY > middle(row.nextElementSibling)) row.before(row.nextElementSibling);
      },
      onlostpointercapture() { row.classList.remove('dragging'); changed(); },
      onkeydown(event) {
        const other = { ArrowUp: row.previousElementSibling, ArrowDown: row.nextElementSibling }[event.key];
        if (!other) return;
        event.preventDefault();
        if (event.key === 'ArrowUp') other.before(row); else other.after(row);
        grip.focus();
        changed();
      },
    });
    grip.classList.add('grip');
    const row = el('li', {}, box, grip, iconButton('close', 'Delete this row', () => {
      row.remove();
      if (!list.children.length) addRow();
      changed();
    }));
    list.insertBefore(row, before);
    return box;
  }

  items.forEach((text) => addRow(text));
  while (!items.length && list.children.length < FIRST_ROWS) addRow();
  return el('div', {}, list, el('button', { type: 'button', class: 'link', onclick: () => addRow().focus() }, icon('plus'), 'Add another'));
}

export function editorView(app, route) {
  const { journal } = app;
  const doc = journal.open(route.date, route.entryId);
  const connection = connectionLine(app);
  const status = el('span', { class: 'status', role: 'status' });
  const saveButton = el('button', { type: 'button', class: 'save', onclick: () => app.save(doc) }, 'Save');
  const problem = el('p', { class: 'warning', role: 'alert' });
  const body = el('main', { class: 'editor' });
  let shown = '';

  const leaveTo = (date) => app.go({ view: 'editor', date }, { replace: true });

  // ---- date ----

  async function chooseDate(date) {
    if (!date || date === doc.date) return;
    // New, unsaved writing follows you to the date you pick. Otherwise just open that day.
    if (!journal.canCarry(doc)) return leaveTo(date);
    if (journal.moveTo(doc, date)) return build();
    const answer = await ask({
      title: `${shortDate(date)} already has an entry`,
      body: `What you've written here stays as a draft for ${shortDate(doc.date)}.`,
      actions: [{ label: 'Stay here' }, { label: `Open ${shortDate(date)}`, value: true, kind: 'main' }],
    });
    if (answer) leaveTo(date);
  }

  function dateSection() {
    const now = today();
    const yesterday = addDays(now, -1);
    const picker = el('input', { type: 'date', value: doc.date, max: now, tabIndex: -1, 'aria-hidden': 'true', onchange: () => chooseDate(picker.value) });
    const chip = (date, label) => el('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(doc.date === date), onclick: () => chooseDate(date),
    }, label);
    const isRecent = doc.date >= yesterday || !journal.hasBase(doc);
    const yesterdayMissing = doc.date === now && !journal.hasDiaryOn(yesterday);
    return el('section', { class: 'date' },
      el('div', { class: 'date-pick' },
        el('button', { type: 'button', class: 'date-button', onclick: () => picker.showPicker() }, icon('calendar'), longDate(doc.date)), picker),
      isRecent && el('div', { class: 'chips' }, chip(now, 'Today'), chip(yesterday, yesterdayMissing ? 'Yesterday (empty)' : 'Yesterday')),
    );
  }

  // ---- mood ----

  function moodSection() {
    const choices = app.moods();
    // An old mood that is hidden or not mapped yet still shows on entries that use it.
    choices.push(...app.moodsOf(doc).filter((mood) => !choices.some((other) => other.mood_id === mood.mood_id)));
    const buttons = choices.map((mood) => el('button', {
      type: 'button', class: 'mood', 'aria-pressed': String(doc.moods.includes(mood.mood_id)),
      onclick(event) {
        const id = mood.mood_id;
        const isOn = !doc.moods.includes(id);
        journal.edit(doc, { moods: isOn ? [...doc.moods, id] : doc.moods.filter((other) => other !== id) });
        event.currentTarget.setAttribute('aria-pressed', String(isOn));
      },
    }, el('span', { class: 'emoji' }, mood.emoji || '•'), mood.label));
    return el('section', {}, el('h2', {}, 'Moods'), el('div', { class: 'moods' }, buttons));
  }

  // ---- photos ----

  const photoStrip = el('div', { class: 'photos' });

  async function openPhoto(photo) {
    const position = doc.photos.indexOf(photo);
    const move = (step) => () => {
      const photos = [...doc.photos];
      photos.splice(position, 1);
      photos.splice(position + step, 0, photo);
      return { photos };
    };
    const answer = await ask({
      title: `Photo ${position + 1} of ${doc.photos.length}`, className: 'photo-dialog',
      body: photoImage(app, photo, 'full', `Photo ${position + 1}`),
      actions: [
        position > 0 && { label: 'Move earlier', value: move(-1) },
        position < doc.photos.length - 1 && { label: 'Move later', value: move(1) },
        { label: 'Remove', value: 'remove', kind: 'quiet danger-text' }, { label: 'Close', kind: 'main' },
      ].filter(Boolean),
    });
    if (answer === 'remove') {
      const sure = await ask({
        title: 'Remove this photo?', body: 'After you save, it goes to Google Drive\'s trash, where you can restore it for 30 days.',
        actions: [{ label: 'Cancel' }, { label: 'Remove', value: true, kind: 'danger' }],
      });
      if (sure) journal.removePhoto(doc, photo);
    } else if (answer) journal.edit(doc, answer);
    if (answer) showPhotos();
  }

  function showPhotos() {
    const chooser = el('input', {
      type: 'file', accept: 'image/*', multiple: true, hidden: true,
      async onchange() {
        const files = [...chooser.files];
        const failed = [];
        for (const [i, file] of files.entries()) {
          add.disabled = true;
          add.lastChild.textContent = files.length > 1 ? `Adding ${i + 1} of ${files.length}…` : 'Adding…';
          try {
            await journal.addPhoto(doc, await preparePhoto(file));
          } catch (error) {
            failed.push(error.name === 'QuotaExceededError' ? 'This device is out of storage space.' : error.message);
          }
        }
        showPhotos();
        if (failed.length) ask({ title: 'Some photos were not added', body: failed, actions: [{ label: 'OK', kind: 'main' }] });
      },
    });
    const add = el('button', { type: 'button', class: 'add-photo', onclick: () => chooser.click() }, icon('photo'), el('span', {}, 'Add photos'));
    photoStrip.replaceChildren(
      ...doc.photos.map((photo, i) => el('button', { type: 'button', class: 'photo', 'aria-label': `Open photo ${i + 1}`, onclick: () => openPhoto(photo) }, photoImage(app, photo, 'thumb', ''))),
      add, chooser,
    );
  }

  // ---- changed on two devices ----

  function version(part, row) {
    if (!row) return el('p', {}, 'Deleted');
    if (part === 'gratitude') return el('ol', {}, JSON.parse(row.items || '[]').map((item) => el('li', {}, item)));
    const moods = parseMoods(row.mood_id).map((id) => { const mood = app.mood(id); return `${mood.emoji} ${mood.label}`.trim(); }).join(', ');
    const photos = JSON.parse(row.photo_ids || '[]').length;
    return el('div', {},
      el('p', { class: 'hint' }, [longDate(row.date), moods, photos && `${photos} photo${photos > 1 ? 's' : ''}`].filter(Boolean).join(' · ')),
      row.title && el('h3', {}, row.title), el('p', { class: 'text' }, row.content));
  }

  function conflictSections() {
    return Object.entries(doc.conflict).map(([part, { remote }]) => {
      const mine = doc.deleting ? null : part === 'gratitude'
        ? { items: JSON.stringify(doc.items.filter((item) => item.trim())) }
        : { date: doc.date, mood_id: doc.moods.join(','), title: doc.title, content: doc.content, photo_ids: JSON.stringify(doc.photos) };
      const choice = (title, row, keep, label) => el('section', { class: 'version' }, el('h2', {}, title), version(part, row),
        el('button', { type: 'button', class: 'quiet', onclick: () => journal.resolve(doc, part, keep) }, label));
      return el('div', { class: 'versions' },
        el('p', { class: 'warning' }, `This ${part === 'gratitude' ? 'gratitude list' : 'diary entry'} was changed on another device too. Choose which version to keep.`),
        choice('This device', mine, 'mine', doc.deleting ? 'Delete anyway' : 'Keep this version'),
        choice('Other device', remote, 'theirs', remote ? 'Keep the other version' : 'Leave it deleted'));
    });
  }

  // ---- the ⋯ menu ----

  async function moveDay() {
    const input = el('input', { type: 'date', value: doc.date, max: today() });
    const date = await ask({
      title: 'Move this day', body: el('label', { class: 'field' }, 'New date', input),
      actions: [{ label: 'Cancel' }, { label: 'Move', value: () => input.value, kind: 'main' }],
    });
    if (!date || date === doc.date) return;
    if (journal.moveTo(doc, date)) {
      build();
      return app.save(doc);
    }
    ask({ title: `${shortDate(date)} already has an entry`, body: 'Nothing was moved. Choose a date that is empty.', actions: [{ label: 'OK', kind: 'main' }] });
  }

  async function openMenu() {
    const inSheet = journal.hasBase(doc);
    const isChanged = ['draft', 'problem', 'not_synced'].includes(journal.statusOf(doc));
    const choice = await ask({
      title: longDate(doc.date), className: 'menu',
      actions: [
        inSheet && { label: 'Move to another date', value: 'move' },
        inSheet && isChanged && { label: 'Undo unsaved changes', value: 'discard' },
        { label: inSheet ? 'Delete this day' : 'Delete this draft', value: 'delete', kind: 'quiet danger-text' }, { label: 'Close' },
      ].filter(Boolean),
    });
    if (choice === 'move') return moveDay();
    if (!choice) return;
    const isDelete = choice === 'delete';
    const sure = await ask({
      title: isDelete ? `Delete ${shortDate(doc.date)}?` : 'Undo unsaved changes?',
      body: !isDelete ? 'This goes back to the version in Google Drive. The changes you made here will be lost.'
        : inSheet ? 'This deletes the diary entry, gratitude list and photos for this day on all your devices. Photos go to Google Drive\'s trash. The text can\'t be brought back in this app.'
          : 'This draft is only on this device, so it can\'t be brought back.',
      actions: [{ label: 'Cancel' }, { label: isDelete ? 'Delete' : 'Undo changes', value: true, kind: 'danger' }],
    });
    if (!sure) return;
    if (isDelete) app.remove(doc); else await journal.discard(doc);
    app.back();
  }

  // ---- putting it together ----

  const signature = () => JSON.stringify([doc.refreshed, Object.keys(doc.conflict), doc.deleting]);

  function build() {
    shown = signature();
    if (Object.keys(doc.conflict).length) return body.replaceChildren(...conflictSections());
    showPhotos();
    body.replaceChildren(
      dateSection(), problem, moodSection(),
      el('section', { class: 'writing' },
        el('input', { type: 'text', class: 'title', placeholder: 'Title', 'aria-label': 'Title', value: doc.title, autocomplete: 'off', oninput: (event) => journal.edit(doc, { title: event.target.value }) }),
        growing(el('textarea', { class: 'content', placeholder: 'What happened?', 'aria-label': 'Diary', value: doc.content, rows: 7, oninput: (event) => journal.edit(doc, { content: event.target.value }) })),
        photoStrip),
      el('section', {}, el('h2', {}, 'Grateful for'), gratitudeList(doc.items, (items) => journal.edit(doc, { items }))),
    );
  }

  function update() {
    connection.update();
    if (shown !== signature()) build();
    const state = journal.statusOf(doc);
    status.textContent = statusText(state);
    status.className = `status ${state}`;
    problem.textContent = doc.problem;
    problem.hidden = !doc.problem;
    saveButton.hidden = state === 'conflict';
    saveButton.disabled = ['new', 'saved', 'saving'].includes(state) || (isEmpty(doc) && !journal.hasBase(doc));
  }

  build();
  update();
  return {
    el: el('div', { class: 'page editing' },
      el('header', { class: 'editor-head' }, iconButton('back', 'Back to entries', app.back), status, iconButton('more', 'More', openMenu), saveButton),
      connection.el, body),
    update,
    destroy: () => journal.close(doc),
  };
}
