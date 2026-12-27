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

const ICONS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  more: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
  grip: 'M5 9h14M5 15h14',
  entries: 'M6 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1ZM9 9h6M9 13h6',
  settings: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.5v5M9 13.5v5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4.5 4.5',
  photo: 'M4 7h3.5l1.5-2h6l1.5 2H20v12H4ZM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
  calendar: 'M5 6h14v14H5ZM5 10.5h14M9 3.5V8M15 3.5V8',
};

export function icon(name) {
  const make = (tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };
  const svg = make('svg', { viewBox: '0 0 24 24', class: `icon icon-${name}`, 'aria-hidden': 'true' });
  svg.append(make('path', { d: ICONS[name] }));
  return svg;
}

export const iconButton = (name, label, onclick, props = {}) => el('button', {
  type: 'button', class: 'icon-button', title: label, 'aria-label': label, onclick, ...props,
}, icon(name));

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

const STATUS = {
  new: '', draft: 'Draft', saving: 'Saving…', saved: 'Saved', not_synced: 'Not synced', problem: 'Not synced', conflict: 'Needs your choice',
};
export const statusText = (status) => STATUS[status];

// The line that says whether the diary is connected to Google.
export function connectionLine(app) {
  const line = el('div', { class: 'connection', role: 'status' });
  let shown = null;
  return {
    el: line,
    update() {
      const { state, message } = app.journal.connection;
      const text = app.authMessage || {
        ok: 'Up to date', syncing: 'Syncing with Google…', error: message,
        offline: 'Offline. Changes stay on this device until you\'re back online.',
        signed_out: 'Not connected to Google. Drafts stay on this device.',
      }[state];
      if (shown === state + text) return;
      shown = state + text;
      const action = { signed_out: 'Reconnect', offline: 'Try again', error: 'Try again' }[state];
      line.classList.toggle('needs-action', Boolean(action));
      line.replaceChildren(el('span', {}, text), ...(action ? [el('button', { type: 'button', class: 'small', onclick: app.connect }, action)] : []));
    },
  };
}
