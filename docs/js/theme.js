// Dark, light or the same as the device. Remembered on this device only.
// index.html loads this before the page is drawn, so the wrong theme never flashes.
const KEY = 'mydiary-theme';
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

apply(getTheme());
