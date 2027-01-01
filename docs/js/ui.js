// Small helpers for building screens. Text always goes in as plain text;
// nothing here (or anywhere in the app) turns diary text into HTML.

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (name in node && !name.includes('-') && name !== 'list') node[name] = value;
    else node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export const number = (n) => n.toLocaleString('en-GB');
export const count = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
export const table = (heads, rows) => el('div', { class: 'table' }, el('table', {},
  el('thead', {}, el('tr', {}, heads.map((head) => el('th', { scope: 'col' }, head)))),
  el('tbody', {}, rows.map((row) => el('tr', {}, row.map((cell) => el('td', {}, typeof cell === 'number' ? number(cell) : cell)))))));

const ICONS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  more: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
  grip: 'M5 9h14M5 15h14',
  entries: 'M6 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1ZM9 9h6M9 13h6',
  settings: 'M10.1 5.3L10.4 2.7L13.6 2.7L13.9 5.3L15.5 5.9L17.4 4.3L19.7 6.6L18.1 8.5L18.7 10.1L21.3 10.4L21.3 13.6L18.7 13.9L18.1 15.5L19.7 17.4L17.4 19.7L15.5 18.1L13.9 18.7L13.6 21.3L10.4 21.3L10.1 18.7L8.5 18.1L6.6 19.7L4.3 17.4L5.9 15.5L5.3 13.9L2.7 13.6L2.7 10.4L5.3 10.1L5.9 8.5L4.3 6.6L6.6 4.3L8.5 5.9ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  erase: 'M9 6h11v12H9l-6-6ZM12.5 9.5l5 5M17.5 9.5l-5 5',
  stats: 'M5 20v-7M12 20V4M19 20v-11',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4.5 4.5',
  mood: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM9 10v.01M15 10v.01M8.5 14a4.2 4.2 0 0 0 7 0',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6v.01M4.5 12v.01M4.5 18v.01',
  photo: 'M4 7h3.5l1.5-2h6l1.5 2H20v12H4ZM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
  calendar: 'M5 6h14v14H5ZM5 10.5h14M9 3.5V8M15 3.5V8',
  random: 'M3.5 7H7c4.8 0 5.2 10 10 10h3.2M3.5 17H7c1.7 0 2.8-1.3 3.7-3M13.3 10c.9-1.7 2-3 3.7-3h3.2M17.7 4.5L20.2 7l-2.5 2.5M17.7 14.5l2.5 2.5-2.5 2.5',
  star: 'M12 3.6l2.55 5.35 5.85.78-4.3 4.05 1.08 5.82L12 16.75 6.82 19.6l1.08-5.82-4.3-4.05 5.85-.78Z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  sync: 'M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6M18.5 3.5v4.3h-4.3M5.5 20.5v-4.3h4.3',
};

export function svg(tag, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  return node;
}

export function icon(name) {
  const node = svg('svg', { viewBox: '0 0 24 24', class: `icon icon-${name}`, 'aria-hidden': 'true' });
  node.append(svg('path', { d: ICONS[name] }));
  return node;
}

export const iconButton = (name, label, onclick, props = {}) => el('button', {
  type: 'button', class: 'icon-button', title: label, 'aria-label': label, onclick, ...props,
}, icon(name));

// A full star is a favourite. An empty one can become it.
export function starIcon(isOn = true) {
  const node = icon('star');
  node.classList.toggle('on', isOn);
  return node;
}
export function starButton(onclick) {
  const node = iconButton('star', '', onclick, { class: 'icon-button star-button' });
  return {
    el: node,
    update(isOn) {
      node.ariaPressed = String(isOn);
      node.title = node.ariaLabel = isOn ? 'Remove from favourites' : 'Add to favourites';
      node.firstChild.classList.toggle('on', isOn);
    },
  };
}
export const firstMark = () => el('span', { class: 'first-mark', title: 'First time' }, '1st');
// Something done for the first time, on a line of its own.
export const firstLine = (...text) => el('span', { class: 'first-line' }, firstMark(), el('span', {}, text));

// Shows a question and resolves to the chosen action's value, or null.
export function ask({ title, body, actions, className = '' }) {
  return new Promise((resolve) => {
    const finish = (answer) => {
      dialog.close();
      dialog.remove();
      resolve(answer);
    };
    // "close" also covers the Escape key and the phone's Back button.
    const dialog = el('dialog', { class: className, 'aria-label': title, onclose: () => finish(null) },
      el('h2', {}, title),
      ...[body].flat().filter(Boolean).map((part) => (typeof part === 'string' ? el('p', {}, part) : part)),
      el('div', { class: 'dialog-actions' }, actions.map(({ label, value = null, kind = 'quiet' }) => el('button', {
        type: 'button', class: kind, onclick: () => finish(typeof value === 'function' ? value() : value),
      }, label))),
    );
    document.body.append(dialog);
    dialog.showModal();
  });
}

const whenVisible = new IntersectionObserver((items) => {
  for (const { isIntersecting, target } of items) {
    if (!isIntersecting) continue;
    whenVisible.unobserve(target);
    target.dispatchEvent(new Event('visible'));
  }
}, { rootMargin: '400px' });

export function onceVisible(node, action) {
  node.addEventListener('visible', action, { once: true });
  whenVisible.observe(node);
  return node;
}

export function photoImage(app, photo, size, alt) {
  const image = el('img', { alt, width: photo.w || 4, height: photo.h || 3, class: 'loading' });
  return onceVisible(image, async () => {
    try {
      image.src = await app.photoUrl(photo, size);
      image.classList.remove('loading');
    } catch {
      image.alt = 'This photo will load when you are connected to Google.';
      image.classList.replace('loading', 'missing');
    }
  });
}

// The small photo shows at once. The full one replaces it when it is on screen.
export function sharpPhoto(app, photo) {
  const image = photoImage(app, photo, 'thumb', '');
  return onceVisible(image, () => app.photoUrl(photo, 'full').then((url) => {
    image.src = url;
    image.classList.remove('loading', 'missing');
  }).catch(() => {}));
}

const STATUS = {
  new: '', draft: 'Draft', saving: 'Saving…', saved: 'Saved', not_synced: 'Not synced', problem: 'Not synced', conflict: 'Needs your choice',
};
export const statusText = (status) => STATUS[status];

// Says when the diary is not connected to Google. While all is well it stays hidden,
// because the banner at the top already tells when the diary syncs (shell.js).
export function connectionLine(app) {
  const line = el('div', { class: 'connection', role: 'status' });
  let shown = null;
  return {
    el: line,
    update() {
      const { state, message } = app.journal.connection;
      const text = app.authMessage || {
        ok: '', syncing: '', error: message,
        offline: 'Offline. Changes stay on this device until you\'re back online.',
        signed_out: 'Not connected to Google. Drafts stay on this device.',
      }[state];
      if (shown === state + text) return;
      shown = state + text;
      const action = { signed_out: 'Reconnect', offline: 'Try again', error: 'Try again' }[state];
      line.classList.toggle('needs-action', Boolean(action));
      line.hidden = !text;
      line.replaceChildren(el('span', {}, text), ...(action ? [el('button', { type: 'button', class: 'small', onclick: app.connect }, action)] : []));
    },
  };
}
