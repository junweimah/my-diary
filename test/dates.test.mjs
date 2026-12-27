import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, longDate, today } from '../docs/js/dates.js';

test('dates cross months, years and leap days', () => {
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(today(new Date(2026, 11, 13, 0, 5)), '2026-12-13');
  assert.equal(longDate('2026-12-13').replace(',', ''), 'Sunday 13 December 2026');
});
