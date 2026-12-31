import { ask, connectionLine, count, el, icon, iconButton, number } from './ui.js';
import { fullDate } from './dates.js';
import { getTextSize, getTheme, setTextSize, setTheme, TEXT_SIZE, THEMES } from './theme.js';
import { checkNewPin, pinInput } from './view-lock.js';

const size = (bytes) => (bytes < 1e5 ? 'under 0.1 MB' : bytes < 1e9 ? `${(bytes / 1e6).toFixed(1)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);

const rowText = (title, note) => el('span', {}, title, note && el('span', { class: 'hint' }, note));
// A line that opens in place, and one that acts at once.
const fold = (title, note, ...children) => el('details', { class: 'row' }, el('summary', {}, rowText(title, note), icon('next')), el('div', { class: 'row-body' }, ...children));
const rowButton = (title, note, onclick, { kind = '', hasArrow = false } = {}) => el('button', { type: 'button', class: `row ${kind}`, onclick }, rowText(title, note), hasArrow && icon('next'));

// Download everything as one zip.
function exportSection(app) {
  const { exporter } = app;
  const bar = el('progress', { max: 1, value: 0, 'aria-label': 'Export progress' });
  const text = el('p', { role: 'status' });
  const message = el('p', { class: 'message warning', role: 'alert' });
  const button = (label, onclick, kind = 'quiet') => el('button', { type: 'button', class: kind, onclick }, label);
  const withPhotos = button('Export with photos', () => exporter.start());
  const textOnly = button('Export text only', () => exporter.start({ withPhotos: false }));
  const save = button('Save the zip', () => {
    const { blob, name } = exporter.state.result;
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, '');
  const resume = button('Continue', async () => {
    if (exporter.state.reason === 'signed_out') await app.connect(); // must follow the tap directly
    exporter.resume();
  }, '');
  const cancel = button('Stop', exporter.cancel);
  const row = fold('Export', 'One zip, with or without photos',
      el('p', { class: 'hint' }, 'Download your whole diary as one zip, with JSON, CSV and photos. The zip is not encrypted, so keep it somewhere private.'),
      bar, text, message, el('div', { class: 'choices' }, withPhotos, textOnly, save, resume, cancel));
  let wasIdle = true;
  return {
    el: row,
    update() {
      const { status, done, total, message: note, reason, result } = exporter.state;
      const isActive = status === 'running' || status === 'paused';
      // An export that is running or ready shows itself, but can still be folded away.
      if (wasIdle && status !== 'idle') row.open = true;
      wasIdle = status === 'idle';
      bar.hidden = !isActive;
      bar.max = total || 1;
      bar.value = done;
      text.hidden = status === 'idle';
      text.textContent = isActive ? (total ? `${status === 'paused' ? 'Paused. ' : ''}Added ${number(done)} of ${count(total, 'photo')}. Keep the app open.` : 'Getting your diary ready…')
        : result ? `Ready: ${count(result.entries, 'entry', 'entries')} and ${count(result.gratitudes, 'gratitude day')}, ${size(result.blob.size)}.${result.missing.length ? ` ${count(result.missing.length, 'photo is', 'photos are')} missing from Drive: ${[...new Set(result.missing)].map(fullDate).join('; ')}.` : ''}` : '';
      message.textContent = reason === 'signed_out' ? 'Your Google sign-in has expired.' : note;
      withPhotos.hidden = textOnly.hidden = isActive || Boolean(result);
      save.hidden = !result;
      resume.hidden = status !== 'paused';
      resume.textContent = reason === 'signed_out' ? 'Reconnect and continue' : 'Continue';
      cancel.hidden = !isActive && !result;
      cancel.textContent = result ? 'Close' : 'Stop';
    },
  };
}

function themeSection() {
  const buttons = THEMES.map(([id, label]) => el('button', { type: 'button', onclick: () => { setTheme(id); mark(); } }, label));
  function mark() { buttons.forEach((button, i) => { button.ariaPressed = String(THEMES[i][0] === getTheme()); }); }
  mark();
  return el('div', { class: 'setting' }, el('h3', {}, 'Theme'), el('div', { class: 'segments', role: 'group', 'aria-label': 'Theme' }, buttons));
}

// The sample follows the slider. The whole app follows when you let go, so the slider stays put under your finger.
function textSizeSection() {
  const sample = el('p', { class: 'text' }, 'A quiet walk, then tea by the window.');
  const value = el('output', {});
  const slider = el('input', {
    type: 'range', min: TEXT_SIZE.min, max: TEXT_SIZE.max, step: TEXT_SIZE.step, 'aria-label': 'Text size',
    oninput: () => preview(Number(slider.value)),
    onchange: () => choose(Number(slider.value)),
  });
  const reset = el('button', { type: 'button', class: 'link', onclick: () => choose(TEXT_SIZE.normal) }, 'Back to normal');
  function preview(size) {
    value.textContent = `${size}%`;
    slider.ariaValueText = `${size} percent`;
    sample.style.fontSize = `${(1.125 * size) / getTextSize()}rem`;
  }
  function choose(size) {
    const { top } = slider.getBoundingClientRect();
    setTextSize(size);
    slider.value = size;
    preview(size);
    reset.hidden = size === TEXT_SIZE.normal;
    if (slider.isConnected) window.scrollBy({ top: slider.getBoundingClientRect().top - top, behavior: 'instant' });
  }
  slider.value = getTextSize();
  preview(getTextSize());
  reset.hidden = getTextSize() === TEXT_SIZE.normal;
  return el('div', { class: 'setting' }, el('h3', {}, 'Text size'),
    el('div', { class: 'text-size' }, el('span', { class: 'small-a', 'aria-hidden': 'true' }, 'A'), slider, el('span', { class: 'big-a', 'aria-hidden': 'true' }, 'A'), value),
    el('div', { class: 'text-sample' }, sample), reset);
}

export function settingsView(app) {
  const exporting = exportSection(app);
  const connection = connectionLine(app);
  const links = el('p', { class: 'links' });
  const noLinks = el('p', { class: 'hint' }, 'The links appear once you\'re connected to Google.');

  const old = pinInput('Current PIN');
  const first = pinInput('New PIN');
  const second = pinInput('New PIN again');
  const message = el('p', { class: 'message', role: 'alert' });
  const form = el('form', {
    noValidate: true,
    async onsubmit(event) {
      event.preventDefault();
      message.textContent = checkNewPin(first.input.value, second.input.value);
      if (message.textContent) return;
      const changed = await app.vault.changePin(old.input.value, first.input.value);
      message.textContent = changed ? 'PIN changed on this device.' : 'The current PIN is wrong.';
      if (changed) form.reset();
    },
  }, old.field, first.field, second.field, el('button', { type: 'submit', class: 'quiet' }, 'Change PIN'));

  async function signOut() {
    await app.journal.flush();
    const unsynced = await app.vault.countUnsynced();
    const sure = await ask({
      title: 'Sign out of this device?',
      body: [
        unsynced > 0 && el('p', { class: 'warning' }, `${unsynced} ${unsynced === 1 ? 'day has' : 'days have'} not synced and will be permanently lost.`),
        'This removes your PIN and the saved copy of your diary from this device. Your diary in Google Drive is not touched.',
      ],
      actions: [{ label: 'Cancel' }, { label: 'Sign out', value: true, kind: 'danger' }],
    });
    if (sure) app.signOut();
  }

  function update() {
    connection.update();
    exporting.update();
    const { places } = app;
    noLinks.hidden = Boolean(places);
    if (!places || links.childElementCount) return;
    const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
    links.append(
      link(`https://docs.google.com/spreadsheets/d/${places.sheet}`, 'Open my diary Sheet'),
      link(`https://drive.google.com/drive/folders/${places.folder}`, 'Open my Drive folder'),
    );
  }

  update();
  return {
    el: el('div', { class: 'page' },
      el('header', { class: 'page-head with-back' }, iconButton('back', 'Back', app.back, { class: 'icon-button only-narrow' }), el('h1', {}, 'Settings'), connection.el),
      el('main', { class: 'settings' },
        el('section', {}, el('h2', {}, 'Look'),
          themeSection(), textSizeSection(), el('p', { class: 'hint' }, 'These two only change this device.')),
        el('section', {}, el('h2', {}, 'Your diary'), el('div', { class: 'rows' },
          exporting.el,
          fold('Open in Google Drive', 'Your diary Sheet and photo folder', links, noLinks),
          !app.isDemo && fold('Old diary', 'Import it and review the entries',
            el('p', { class: 'hint' }, 'Bring in the backups from your old diary and gratitude apps. Use a PC for this.'),
            el('button', { type: 'button', class: 'quiet', onclick: () => app.go({ view: 'import' }) }, 'Import old diary'),
            el('button', { type: 'button', class: 'quiet', onclick: () => app.go({ view: 'review' }) }, 'Review imported entries')))),
        el('section', {}, el('h2', {}, 'Privacy'), el('div', { class: 'rows' },
          fold('Change PIN', 'Only for this device', form, message),
          rowButton('Lock now', 'Asks for your PIN again', () => app.lock()),
          rowButton('Sign out', app.email && `Signed in as ${app.email}`, signOut, { kind: 'danger-text' }))),
      )),
    update,
  };
}
