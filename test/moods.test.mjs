import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupBackground, groupsOf, MOOD_GROUPS, OLD_MOODS, STARTER_MOODS } from '../docs/js/moods.js';

test('every starter mood has exactly one colour group', () => {
  const grouped = MOOD_GROUPS.flatMap((group) => group.moods);
  for (const [id] of STARTER_MOODS) assert.equal(grouped.filter((other) => other === id).length, 1, id);
});

test('every old mood code becomes a mood that exists', () => {
  for (const [code, id] of Object.entries(OLD_MOODS)) assert.ok(STARTER_MOODS.some((mood) => mood[0] === id), code);
});

test('a day gets each group once, and unknown moods get none', () => {
  assert.deepEqual(groupsOf(['excited', 'loved']), ['good']);
  assert.deepEqual(groupsOf(['anxious', 'grateful', 'unwell']), ['hard', 'good']);
  assert.deepEqual(groupsOf(['mood_basic_002', 'calm']), ['calm']);
  assert.deepEqual(groupsOf(['mood_basic_002']), []);
});

test('a day fades between its groups', () => {
  assert.equal(groupBackground([]), '');
  assert.equal(groupBackground(['good', 'hard']), 'linear-gradient(115deg in oklab, var(--mood-good) 10%, var(--mood-hard) 90%)');
  assert.equal(groupBackground(['calm']), 'linear-gradient(var(--mood-calm) 0% 100%)');
  assert.match(groupBackground(['good', 'calm', 'low']), /10%.*50%.*90%/);
});
