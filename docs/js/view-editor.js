// Writing one day: date, mood, title, text, photos and gratitude list.
import { addDays, format, fullDate, longDate, shortDate, today } from './dates.js';
import { isEmpty, parseFirsts, parseMoods } from './journal.js';
import { MOOD_GROUPS } from './moods.js';
import { preparePhoto } from './photos.js';
import { ask, connectionLine, el, firstLine, firstMark, icon, iconButton, photoImage, starButton, statusText } from './ui.js';
import { viewPhotos } from './view-photo.js';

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
function lineList(items, onChange, { label, hints: [firstHint, nextHint], rows = FIRST_ROWS, className = '' }) {
  const list = el('ol', { class: `gratitude ${className}` });
  const boxes = () => [...list.querySelectorAll('textarea')];
  const hint = () => boxes().forEach((box, i) => { box.placeholder = i ? nextHint : firstHint; });
  const changed = () => { hint(); onChange(boxes().map((box) => box.value)); };

  function addRow(text = '', before = null) {
    const box = growing(el('textarea', {
      rows: 1, value: text, enterKeyHint: 'next', 'aria-label': label,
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
    hint();
    return box;
  }

  items.forEach((text) => addRow(text));
  while (!items.length && list.children.length < rows) addRow();
  return {
    el: el('div', {}, list, el('button', { type: 'button', class: 'link', onclick: () => addRow().focus() }, icon('plus'), 'Add another')),
    focusEmpty: () => (boxes().find((box) => !box.value.trim()) ?? addRow()).focus(),
  };
}

export function editorView(app, route) {
  const { journal } = app;
  const doc = journal.open(route.date, route.entryId);
  const connection = connectionLine(app);
  const status = el('span', { class: 'status', role: 'status' });
  const saveButton = el('button', { type: 'button', class: 'save', onclick: () => app.save(doc) }, 'Save');
  const star = starButton(() => journal.edit(doc, { starred: !doc.starred }));
  const problem = el('p', { class: 'warning', role: 'alert' });
  // Pressing the empty space around the text starts typing.
  const body = el('main', { class: 'editor', onclick: (event) => (event.target === body || event.target.matches('.writing')) && content?.focus() });
  const dateSlot = el('div', { class: 'date-pick' });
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

  function showDate() {
    const now = today();
    const yesterday = addDays(now, -1);
    const picker = el('input', { type: 'date', value: doc.date, max: now, tabIndex: -1, 'aria-hidden': 'true', onchange: () => chooseDate(picker.value) });
    const isRecent = doc.date >= yesterday || !journal.hasBase(doc);
    async function pick() {
      if (!isRecent) return picker.showPicker();
      const yesterdayMissing = doc.date === now && !journal.hasDiaryOn(yesterday);
      const choice = await ask({
        title: 'Which day?', className: 'menu',
        actions: [
          { label: 'Today', value: now }, { label: yesterdayMissing ? 'Yesterday (empty)' : 'Yesterday', value: yesterday },
          { label: 'Another date', value: 'other' }, { label: 'Close' },
        ].filter((action) => action.value !== doc.date),
      });
      if (choice === 'other') return picker.showPicker();
      return chooseDate(choice);
    }
    const near = { [now]: 'Today', [yesterday]: 'Yesterday' }[doc.date];
    const name = near ? `${near}, ${format(doc.date, { day: 'numeric', month: 'short' })}` : doc.date.slice(0, 4) === now.slice(0, 4) ? shortDate(doc.date) : fullDate(doc.date);
    dateSlot.replaceChildren(
      el('button', { type: 'button', class: 'date-button', title: 'Change the date', 'aria-label': `${longDate(doc.date)}. Change the date`, disabled: Object.keys(doc.conflict).length > 0, onclick: pick },
        el('span', { class: 'only-narrow' }, name), el('span', { class: 'only-wide' }, longDate(doc.date)), icon('down')), picker);
  }

  // ---- mood ----

  // The moods that were picked, shown above the title on a phone.
  const pickedMoods = el('div', { class: 'chips only-narrow' });
  function showMoods() {
    const picked = app.moodsOf(doc);
    pickedMoods.replaceChildren(...picked.map((mood) => el('button', { type: 'button', class: 'chip', onclick: openMoods }, `${mood.emoji} ${mood.label}`.trim())));
    pickedMoods.hidden = !picked.length;
  }

  // Every mood, in the calendar's colour groups. Calm and Neutral have one mood each, so they share a row.
  function moodPicker() {
    const choices = app.moods();
    // An old mood that is hidden or not mapped yet still shows on entries that use it.
    choices.push(...app.moodsOf(doc).filter((mood) => !choices.some((other) => other.mood_id === mood.mood_id)));
    const rows = [['good'], ['calm', 'neutral'], ['low'], ['hard']].map((ids) => MOOD_GROUPS.filter((group) => ids.includes(group.id)));
    const button = (mood) => el('button', {
      type: 'button', class: 'mood', 'aria-pressed': String(doc.moods.includes(mood.mood_id)),
      onclick(event) {
        const id = mood.mood_id;
        const isOn = !doc.moods.includes(id);
        journal.edit(doc, { moods: isOn ? [...doc.moods, id] : doc.moods.filter((other) => other !== id) });
        event.currentTarget.setAttribute('aria-pressed', String(isOn));
        showMoods();
      },
    }, el('span', { class: 'emoji' }, mood.emoji || '•'), mood.label);
    const row = (groups, label, moods) => moods.length > 0 && el('div', { class: 'mood-row', role: 'group', 'aria-label': label },
      el('p', { class: 'mood-label' }, groups.map((group) => el('i', { class: `swatch ${group.id}` })), el('span', {}, label)),
      el('div', { class: 'moods' }, moods.map(button)));
    const known = MOOD_GROUPS.flatMap((group) => group.moods);
    return el('div', { class: 'mood-rows' }, [
      ...rows.map((groups) => row(groups, groups.map((group, i) => (i ? group.label.toLowerCase() : group.label)).join(' and '),
        groups.flatMap((group) => choices.filter((mood) => group.moods.includes(mood.mood_id))))),
      row([], 'Other', choices.filter((mood) => !known.includes(mood.mood_id))),
    ].filter(Boolean));
  }

  function openMoods() {
    const close = () => { if (dialog.isConnected) { dialog.close(); dialog.remove(); } };
    // "close" also covers the Escape key and the phone's Back button. A tap outside closes it too.
    const dialog = el('dialog', { class: 'sheet', 'aria-label': 'Moods', onclose: close, onclick: (event) => event.target === dialog && close() },
      el('div', { class: 'sheet-body' },
        el('header', {}, el('h2', {}, doc.date === today() ? 'How was today?' : 'How was this day?'), el('button', { type: 'button', class: 'small', onclick: close }, 'Done')),
        moodPicker()));
    document.body.append(dialog);
    dialog.showModal();
  }

  // ---- photos ----

  const photoStrip = el('div', { class: 'photos' });
  let addPhotos = () => {};

  async function openPhoto(start) {
    const photos = [...doc.photos];
    const answer = await viewPhotos(app, photos, start, (i) => [
      i > 0 && { label: 'Move earlier', value: -1 },
      i < photos.length - 1 && { label: 'Move later', value: 1 },
      { label: 'Remove', value: 'remove' },
    ].filter(Boolean));
    if (!answer) return;
    const photo = photos[answer.index];
    if (answer.value === 'remove') {
      const sure = await ask({
        title: 'Remove this photo?', body: 'After you save, it goes to Google Drive\'s trash, where you can restore it for 30 days.',
        actions: [{ label: 'Cancel' }, { label: 'Remove', value: true, kind: 'danger' }],
      });
      if (sure) journal.removePhoto(doc, photo);
    } else {
      const others = doc.photos.filter((other) => other !== photo);
      others.splice(answer.index + answer.value, 0, photo);
      journal.edit(doc, { photos: others });
    }
    showPhotos();
  }

  function showPhotos() {
    const chooser = el('input', {
      type: 'file', accept: 'image/*', multiple: true, hidden: true,
      async onchange() {
        const files = [...chooser.files];
        const failed = [];
        photoStrip.parentElement?.classList.remove('is-empty'); // shows the progress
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
      ...doc.photos.map((photo, i) => el('button', { type: 'button', class: 'photo', 'aria-label': `Open photo ${i + 1}`, onclick: () => openPhoto(i) }, photoImage(app, photo, 'thumb', ''))),
      add, chooser,
    );
    addPhotos = () => { if (!add.disabled) chooser.click(); };
    photoStrip.parentElement?.classList.toggle('is-empty', !doc.photos.length);
  }

  // ---- changed on two devices ----

  function version(part, row) {
    if (!row) return el('p', {}, 'Deleted');
    if (part === 'gratitude') return el('ol', {}, JSON.parse(row.items || '[]').map((item) => el('li', {}, item)));
    const moods = parseMoods(row.mood_id).map((id) => { const mood = app.mood(id); return `${mood.emoji} ${mood.label}`.trim(); }).join(', ');
    const photos = JSON.parse(row.photo_ids || '[]').length;
    return el('div', {},
      el('p', { class: 'hint' }, [longDate(row.date), moods, photos && `${photos} photo${photos > 1 ? 's' : ''}`].filter(Boolean).join(' · ')),
      row.title && el('h3', {}, row.title), el('p', { class: 'text' }, row.content),
      parseFirsts(row).map((text) => firstLine(text)), row.starred === 'yes' && el('p', { class: 'hint' }, 'Favourite'));
  }

  function conflictSections() {
    return Object.entries(doc.conflict).map(([part, { remote }]) => {
      const mine = doc.deleting ? null : part === 'gratitude'
        ? { items: JSON.stringify(doc.items.filter((item) => item.trim())) }
        : { date: doc.date, mood_id: doc.moods.join(','), title: doc.title, content: doc.content, photo_ids: JSON.stringify(doc.photos), starred: doc.starred ? 'yes' : '', first_times: JSON.stringify(doc.firsts.filter((text) => text.trim())) };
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

  // A bar for the phone, above the keyboard. Pressing it must not take the cursor out
  // of the text, or the keyboard would close and move the bar away from the finger.
  const tools = el('div', { class: 'tools only-narrow', role: 'toolbar', 'aria-label': 'Add to this day', onmousedown: (event) => event.preventDefault() });
  let title = null;
  let content = null;

  function build() {
    shown = signature();
    showDate();
    const hasConflict = Object.keys(doc.conflict).length > 0;
    tools.hidden = hasConflict;
    body.classList.toggle('choosing', hasConflict);
    content = null;
    if (hasConflict) return body.replaceChildren(...conflictSections());

    content = growing(el('textarea', { class: 'content', placeholder: 'What happened?', 'aria-label': 'Diary', value: doc.content, rows: 4, oninput: (event) => journal.edit(doc, { content: event.target.value }) }));
    const thanks = lineList(doc.items, (items) => journal.edit(doc, { items }), { label: 'Something I\'m grateful for', hints: ['Something good', 'Something else'] });
    const firsts = lineList(doc.firsts, (items) => journal.edit(doc, { firsts: items }), { label: 'Something I did for the first time', hints: ['What did you do?', 'Something else'], rows: 1, className: 'firsts' });
    // Parts that are still empty stay out of the way on a phone until the bar opens them.
    // Moods are picked beside the text on a PC. A phone has the panel, and shows the picked ones above the title.
    const moodPart = el('section', { class: 'is-empty' }, el('h2', {}, 'Mood'), moodPicker());
    const photoPart = el('section', {}, el('h2', { class: 'only-wide' }, 'Photos'), photoStrip);
    const thanksPart = el('section', { class: doc.items.some((item) => item.trim()) ? '' : 'is-empty' }, el('h2', {}, 'Grateful for'), thanks.el);
    const firstPart = el('section', { class: doc.firsts.some((item) => item.trim()) ? '' : 'is-empty' }, el('h2', {}, 'First time'), firsts.el);
    const tool = (mark, label, onclick) => el('button', { type: 'button', onclick }, mark, label);
    const opens = (part, lines) => () => { part.classList.remove('is-empty'); lines.focusEmpty(); };
    tools.replaceChildren(
      tool(icon('mood'), 'Mood', openMoods), tool(icon('photo'), 'Photos', () => addPhotos()),
      tool(icon('list'), 'Grateful', opens(thanksPart, thanks)), tool(firstMark(), 'First time', opens(firstPart, firsts)));
    body.replaceChildren(
      el('div', { class: 'writing' }, problem, pickedMoods,
        title = el('input', {
          type: 'text', class: 'title', placeholder: 'Title', 'aria-label': 'Title', value: doc.title, autocomplete: 'off', enterKeyHint: 'next',
          oninput: (event) => journal.edit(doc, { title: event.target.value }),
          onkeydown(event) {
            if (event.key !== 'Enter' || event.isComposing) return;
            event.preventDefault();
            content.focus();
          },
        }), content),
      el('div', { class: 'extras' }, moodPart, firstPart, photoPart, thanksPart));
    showMoods();
    showPhotos();
  }

  function update() {
    connection.update();
    if (shown !== signature()) build();
    const state = journal.statusOf(doc);
    status.textContent = statusText(state);
    status.className = `status ${state}`;
    status.hidden = !status.textContent;
    problem.textContent = doc.problem;
    problem.hidden = !doc.problem;
    star.update(doc.starred);
    star.el.hidden = saveButton.hidden = state === 'conflict';
    saveButton.disabled = ['new', 'saved', 'saving'].includes(state) || (isEmpty(doc) && !journal.hasBase(doc));
  }

  build();
  update();
  return {
    el: el('div', { class: 'page editing write-page' },
      el('header', { class: 'editor-head' }, iconButton('back', 'Back to entries', app.back),
        el('div', { class: 'head-text' }, dateSlot, status), star.el, iconButton('more', 'More', openMenu), saveButton),
      connection.el, body, tools),
    update,
    // A new entry is ready to type, title first. One that has words opens without the keyboard.
    ready: () => { if (content && !doc.title && !doc.content) title.focus({ preventScroll: true }); },
    destroy: () => journal.close(doc),
  };
}
