// First-time setup, the PIN screen, and "Forgot PIN".
import { el } from './ui.js';

const MIN_PIN = 6;

export const pinInput = (label, props = {}) => {
  const input = el('input', {
    type: 'password', inputMode: 'numeric', autocomplete: 'off', required: true, minLength: MIN_PIN, maxLength: 32, pattern: '[0-9]*', ...props,
  });
  return { input, field: el('label', { class: 'field' }, label, input) };
};

export function checkNewPin(pin, repeat) {
  if (!/^\d+$/.test(pin) || pin.length < MIN_PIN) return `Use at least ${MIN_PIN} digits.`;
  if (/^(\d)\1+$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin)) return 'That PIN is too easy to guess. Choose another.';
  if (pin !== repeat) return 'The two PINs don\'t match.';
  return '';
}

const screen = (...children) => el('main', { class: 'gate' },
  el('header', {}, el('img', { src: 'icons/icon.svg', alt: '', width: 56, height: 56 }), el('h1', {}, 'My Diary')), ...children);

function messageLine() {
  const line = el('p', { class: 'message', role: 'alert' });
  return { line, show: (text) => { line.textContent = text; } };
}

// Sign in with Google, then choose a PIN. `reset` is used for a forgotten PIN.
export function setupView(app, { reset = false, unsynced = 0 } = {}) {
  const { line, show } = messageLine();
  const lost = unsynced === 1 ? '1 day that has not synced' : `${unsynced} days that have not synced`;
  const intro = el('p', {}, reset
    ? 'To set a new PIN, sign in with the same Google account you use for this diary.'
    : 'Your private diary. Everything you write is kept in your own Google Drive.');
  const signIn = el('button', {
    type: 'button',
    async onclick() {
      show('');
      try {
        const account = await app.signInForSetup(reset);
        view.replaceChildren(...choosePin(account).children);
        view.querySelector('input').focus();
      } catch (error) {
        show(app.describe(error));
      }
    },
  }, 'Sign in with Google');

  function choosePin(account) {
    const first = pinInput('New PIN');
    const second = pinInput('Same PIN again');
    const button = el('button', { type: 'submit' }, 'Set PIN');
    return screen(
      el('p', {}, `Choose a PIN for this device, at least ${MIN_PIN} digits. You'll enter it each time you open the app.`),
      el('form', {
        noValidate: true,
        async onsubmit(event) {
          event.preventDefault();
          const problem = checkNewPin(first.input.value, second.input.value);
          show(problem);
          if (problem) return;
          button.disabled = true;
          await app.finishSetup(first.input.value, account);
        },
      }, first.field, second.field, button), line,
      el('p', { class: 'hint' }, 'If you forget it, you can set a new one by signing in to Google. Anything on this device that hasn\'t synced by then will be lost.'),
    );
  }

  const view = screen(
    intro,
    reset && unsynced > 0 && el('p', { class: 'warning' }, `Setting a new PIN will permanently delete ${lost} from this device. If you might remember your PIN, go back and try again first.`),
    signIn, reset && el('button', { type: 'button', class: 'quiet', onclick: () => location.reload() }, 'Go back'), line,
  );
  return { el: view };
}

export function lockView(app) {
  const { line, show } = messageLine();
  const { input, field } = pinInput('PIN');
  const button = el('button', { type: 'submit' }, 'Unlock');
  let timer;

  function wait(ms) {
    clearInterval(timer);
    const until = Date.now() + ms;
    const tick = () => {
      const seconds = Math.ceil((until - Date.now()) / 1000);
      button.disabled = seconds > 0;
      if (seconds > 0) {
        const left = seconds > 90 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`;
        return show(`Too many wrong PINs. Try again in ${left}.`);
      }
      clearInterval(timer);
      show('');
      input.focus();
    };
    tick();
    timer = setInterval(tick, 1000);
  }

  const view = screen(
    el('form', {
      noValidate: true,
      async onsubmit(event) {
        event.preventDefault();
        if (!input.value) return;
        button.disabled = true;
        show('');
        const result = await app.unlock(input.value);
        if (result.ok) return;
        input.value = '';
        button.disabled = false;
        if (result.waitMs) return wait(result.waitMs);
        show('Wrong PIN. Try again.');
        input.focus();
      },
    }, field, button), line,
    el('button', { type: 'button', class: 'link', onclick: app.forgotPin }, 'Forgot PIN?'),
  );
  app.vault.waitMs().then((ms) => (ms ? wait(ms) : input.focus()));
  return { el: view, destroy: () => clearInterval(timer) };
}
