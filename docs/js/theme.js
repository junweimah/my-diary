// The theme (dark, light or the same as the device) and the text size. Remembered on this device only.
// index.html loads this before the page is drawn, so the wrong look never flashes.
const KEY = 'mydiary-theme';
const SIZE_KEY = 'mydiary-text-size';
const COLOURS = { dark: '#1f211f', light: '#f7f4ed' };
export const THEMES = [['device', 'Same as device'], ['dark', 'Dark'], ['light', 'Light']];

export function getTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    return COLOURS[saved] ? saved : 'device';
  } catch { return 'device'; }
}

function apply(theme) {
  if (COLOURS[theme]) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  // The bar around the app: one entry per device theme, both set to the chosen colour.
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.content = COLOURS[theme] ?? COLOURS[meta.media.includes('light') ? 'light' : 'dark'];
  }
}

export function setTheme(theme) {
  try {
    if (COLOURS[theme]) localStorage.setItem(KEY, theme);
    else localStorage.removeItem(KEY);
  } catch { /* storage is blocked: the choice lasts until the app closes */ }
  apply(theme);
}

// While a photo fills the screen, the bar around the app is black too.
export function blackBar(isOn) {
  if (!isOn) return apply(getTheme());
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = '#000000';
}

// In percent. Every size in the app follows the page's own text size.
export const TEXT_SIZE = { min: 90, max: 150, step: 5, normal: 100 };

export function getTextSize() {
  try {
    const saved = Number(localStorage.getItem(SIZE_KEY));
    return saved >= TEXT_SIZE.min && saved <= TEXT_SIZE.max ? saved : TEXT_SIZE.normal;
  } catch { return TEXT_SIZE.normal; }
}

function applyTextSize(size) {
  const root = document.documentElement;
  root.style.fontSize = size === TEXT_SIZE.normal ? '' : `${size}%`;
  if (size > 110) root.dataset.text = 'large'; // panels that sit side by side then go below each other
  else delete root.dataset.text;
}

export function setTextSize(size) {
  try {
    if (size === TEXT_SIZE.normal) localStorage.removeItem(SIZE_KEY);
    else localStorage.setItem(SIZE_KEY, String(size));
  } catch { /* storage is blocked: the choice lasts until the app closes */ }
  applyTextSize(size);
}

apply(getTheme());
applyTextSize(getTextSize());
