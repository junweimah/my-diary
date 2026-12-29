import assert from 'node:assert/strict';
import { test } from 'node:test';

const saved = new Map([['mydiary-theme', 'light'], ['mydiary-text-size', '120'], ['another-app', 'keep me']]);
globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) };
const metas = ['(prefers-color-scheme: dark)', '(prefers-color-scheme: light)'].map((media) => ({ media, content: '' }));
const root = { dataset: {}, style: {} };
globalThis.document = { documentElement: root, querySelectorAll: () => metas };
const { blackBar, getTextSize, getTheme, setTextSize, setTheme } = await import('../docs/js/theme.js');

test('the saved text size is used as soon as the app opens, and normal removes it', () => {
  assert.equal(root.style.fontSize, '120%');
  setTextSize(135);
  assert.deepEqual([getTextSize(), root.style.fontSize, saved.get('mydiary-text-size')], [135, '135%', '135']);
  assert.equal(root.dataset.text, 'large');
  for (const wrong of ['900', '10', 'big', '']) {
    saved.set('mydiary-text-size', wrong);
    assert.equal(getTextSize(), 100);
  }
  setTextSize(100);
  assert.deepEqual([getTextSize(), root.style.fontSize, saved.has('mydiary-text-size')], [100, '', false]);
  assert.equal('text' in root.dataset, false);
});

test('the bar is black behind a photo, then gets its colour back', () => {
  blackBar(true);
  assert.deepEqual(metas.map((meta) => meta.content), ['#000000', '#000000']);
  blackBar(false);
  assert.deepEqual(metas.map((meta) => meta.content), ['#f7f4ed', '#f7f4ed']);
});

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
