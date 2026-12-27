import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildServiceWorker } from '../scripts/build-sw.mjs';

test('docs/sw.js matches the current site files (if not: npm run build:sw)', () => {
  const current = readFileSync(new URL('../docs/sw.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(current === buildServiceWorker());
});
