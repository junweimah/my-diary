import { ask, connectionLine, el, iconButton } from './ui.js';
import { checkNewPin, pinInput } from './view-lock.js';

export function settingsView(app) {
  const connection = connectionLine(app);
  const links = el('p', { class: 'links' });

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
    const { places } = app;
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
      el('header', { class: 'page-head with-back' }, iconButton('back', 'Back', app.back), el('h1', {}, 'Settings'), connection.el),
      el('main', { class: 'settings' },
        el('section', {}, el('h2', {}, 'Google account'), el('p', {}, app.email), links),
        el('section', {}, el('h2', {}, 'Old diary'),
          el('p', { class: 'hint' }, 'Bring in the backups from your old diary and gratitude apps. Use a PC for this.'),
          el('button', { type: 'button', class: 'quiet', onclick: () => app.go({ view: 'import' }) }, 'Import old diary'),
          el('button', { type: 'button', class: 'quiet', onclick: () => app.go({ view: 'review' }) }, 'Review imported entries')),
        el('section', {}, el('h2', {}, 'PIN'), form, message),
        el('section', {}, el('h2', {}, 'This device'),
          el('button', { type: 'button', class: 'quiet', onclick: () => app.lock() }, 'Lock now'),
          el('button', { type: 'button', class: 'quiet danger-text', onclick: signOut }, 'Sign out')),
      )),
    update,
  };
}
