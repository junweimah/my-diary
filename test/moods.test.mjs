import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupBackground, groupsOf, MOOD_GROUPS, STARTER_MOODS } from '../docs/js/moods.js';

test('every starter mood has exactly one colour group', () => {
  assert.deepEqual(MOOD_GROUPS.flatMap((group) => group.moods).sort(), STARTER_MOODS.map(([id]) => id).sort());
});

test('a day gets each group once, and unknown moods get none', () => {
  assert.deepEqual(groupsOf(['excited', 'loved']), ['good']);
  assert.deepEqual(groupsOf(['anxious', 'grateful', 'unwell']), ['hard', 'good']);
  assert.deepEqual(groupsOf(['mood_basic_002', 'calm']), ['calm']);
  assert.deepEqual(groupsOf(['mood_basic_002']), []);
});

test('the day is split evenly between its groups', () => {
  assert.equal(groupBackground([]), '');
  assert.equal(groupBackground(['good', 'hard']), 'linear-gradient(90deg, var(--mood-good) 0% 50%, var(--mood-hard) 50% 100%)');
  assert.match(groupBackground(['good', 'calm', 'low']), /33\.33% 66\.67%/);
});
