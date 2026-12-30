// First-time setup, the PIN screen, and "Forgot PIN".
import { el, icon } from './ui.js';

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
      el('p', {}, `Choose a PIN for this device, at least ${MIN_PIN} digits. You'll enter it each time you open the app, and it unlocks on the last digit.`),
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

// The PIN is checked as soon as its last digit is in. The number pad is part of
// the page because browsers only allow Google's window right after a tap on the
// page itself; taps on the phone's own keyboard may not count.
export async function lockView(app) {
  const { line, show } = messageLine();
  const length = await app.vault.pinLength();
  const dots = el('div', { class: 'pin-dots', role: 'img' });
  let pin = '';
  let isChecking = false;
  let isWaiting = false;
  let timer;

  function setPin(value) {
    pin = value;
    dots.setAttribute('aria-label', `${pin.length} digits entered`);
    dots.replaceChildren(...Array.from({ length: Math.max(length || MIN_PIN, pin.length) }, (_, i) => el('span', { class: i < pin.length ? 'filled' : '' })));
    done.disabled = pin.length < MIN_PIN;
  }

  function wait(ms) {
    clearInterval(timer);
    isWaiting = true;
    const until = Date.now() + ms;
    const tick = () => {
      const seconds = Math.ceil((until - Date.now()) / 1000);
      isWaiting = seconds > 0;
      pad.classList.toggle('waiting', isWaiting);
      if (isWaiting) return show(`Too many wrong PINs. Try again in ${seconds > 90 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`}.`);
      clearInterval(timer);
      show('');
    };
    tick();
    if (isWaiting) timer = setInterval(tick, 1000);
  }

  async function check() {
    if (isChecking || isWaiting) return;
    const attempt = pin;
    isChecking = true;
    show('');
    const result = await app.unlock(attempt);
    isChecking = false;
    if (result.ok) return;
    if (result.waitMs) {
      setPin('');
      return wait(result.waitMs);
    }
    if (!length && attempt.length === MIN_PIN) return show('Wrong PIN. If yours is longer, keep typing, then tap OK.');
    setPin('');
    show('Wrong PIN. Try again.');
  }

  function press(digit) {
    if (isWaiting || pin.length >= (length || 32)) return;
    if (!pin) show('');
    setPin(pin + digit);
    if (pin.length === (length || MIN_PIN)) check();
  }
  function erase() {
    if (!isChecking) setPin(pin.slice(0, -1));
  }

  const key = (label, onclick, props = {}) => el('button', { type: 'button', class: 'key', onclick, ...props }, label);
  const done = key('OK', check, { class: `key small-key${length ? ' unused' : ''}` });
  const pad = el('div', { class: 'pin-pad' },
    ...'123456789'.split('').map((digit) => key(digit, () => press(digit))),
    done, key('0', () => press('0')), key(icon('erase'), erase, { 'aria-label': 'Delete the last digit' }));

  const onKey = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) press(event.key);
    else if (event.key === 'Backspace') erase();
    else if (event.key === 'Enter' && !length && pin.length >= MIN_PIN && event.target === document.body) check();
  };
  document.addEventListener('keydown', onKey);
  setPin('');
  const view = screen(el('p', { class: 'pin-prompt' }, 'Enter your PIN'), dots, line, pad, el('button', { type: 'button', class: 'link', onclick: app.forgotPin }, 'Forgot PIN?'));
  view.classList.add('locked');
  const ms = await app.vault.waitMs();
  if (ms) wait(ms);
  return {
    el: view,
    destroy() {
      clearInterval(timer);
      document.removeEventListener('keydown', onKey);
    },
  };
}
