import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPath, checkText, isNoreply } from '../scripts/check-safe.mjs';

// Fake secrets are joined at run time so this file doesn't trip the check itself.
const join = (...parts) => parts.join('');

test('only known files are allowed', () => {
  for (const path of ['README.md', 'docs/index.html', 'docs/js/main.js', 'docs/fonts/lora-latin.woff2', 'test/fixtures/sample.zip']) {
    assert.deepEqual(checkPath(path), [], path);
  }
  for (const path of ['private/spec.md', 'Sample backup/a.bak', 'docs/photo.webp', 'docs/fonts/notes.md', 'export.csv', 'notes.txt', '.env', 'test/fixtures/.env.local']) {
    assert.notDeepEqual(checkPath(path), [], path);
  }
});

test('secrets, emails, file IDs and blocked words are caught', () => {
  const bad = [
    join('GOCSPX', '-abcdefghij1234567890'),
    join('ya29', '.a0AbCdEfGhIjKlMn'),
    join('AIza', 'SyA1234567890abcdefghijklmnopqrstu'),
    join('ghp', '_abcdefghijklmnopqrstuvwxyz123456'),
    join('-----BEGIN ', 'PRIVATE KEY-----'),
    join('someone', '@', 'mail.test'),
    join('1AbCdEfGhIjKlMn', 'OpQrStUvWxYz0123456789abcdefg'),
  ];
  for (const text of bad) assert.notDeepEqual(checkText(text), [], text);
  assert.notDeepEqual(checkText('Lunch with ZEBRA friend', ['zebra']), []);
});

test('ordinary code passes', () => {
  const text = 'const id = "123-abc.apps.googleusercontent.com"; // a@example.com';
  assert.deepEqual(checkText(text, ['zebra']), []);
});

test('only noreply addresses count as safe authors', () => {
  assert.equal(isNoreply('1+someone@users.noreply.github.com'), true);
  assert.equal(isNoreply('someone@example.com'), false);
});
