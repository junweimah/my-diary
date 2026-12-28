import assert from 'node:assert/strict';
import { test } from 'node:test';

const saved = new Map([['mydiary-theme', 'light'], ['another-app', 'keep me']]);
globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) };
const metas = ['(prefers-color-scheme: dark)', '(prefers-color-scheme: light)'].map((media) => ({ media, content: '' }));
const root = { dataset: {} };
globalThis.document = { documentElement: root, querySelectorAll: () => metas };
const { getTheme, setTheme } = await import('../docs/js/theme.js');

test('the saved theme is used as soon as the app opens', () => {
  assert.equal(root.dataset.theme, 'light');
  assert.deepEqual(metas.map((meta) => meta.content), ['#f7f4ed', '#f7f4ed']);
});

test('"Same as device" removes the choice and leaves other apps alone', () => {
  setTheme('dark');
  assert.equal(getTheme(), 'dark');
  assert.deepEqual(metas.map((meta) => meta.content), ['#1f211f', '#1f211f']);
  setTheme('device');
  assert.equal(getTheme(), 'device');
  assert.equal('theme' in root.dataset, false);
  assert.deepEqual(metas.map((meta) => meta.content), ['#1f211f', '#f7f4ed']);
  assert.deepEqual([...saved.keys()], ['another-app']);
});

test('an unknown saved value is ignored', () => {
  saved.set('mydiary-theme', 'purple');
  assert.equal(getTheme(), 'device');
});
