import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gainXp, overflow, shownXp, tallyDue, XP_TALLY } from './xp-tally.ts';
import type { TallyGain } from './xp-tally.ts';

void test('the first kill starts a new tally', (): void => {
  const gain: TallyGain = gainXp(null, 45, 1000, 1);
  assert.equal(gain.merged, false);
  assert.deepEqual(gain.tally, { id: 1, amount: 45, lastAt: 1000 });
});

void test('kills inside the merge window add to the live tally', (): void => {
  const first: TallyGain = gainXp(null, 45, 1000, 1);
  const second: TallyGain = gainXp(first.tally, 20, 1000 + XP_TALLY.mergeMs, 2);
  assert.equal(second.merged, true);
  assert.deepEqual(second.tally, { id: 1, amount: 65, lastAt: 1000 + XP_TALLY.mergeMs });
});

void test('a pack that dies at once shows one sum', (): void => {
  let live: TallyGain = gainXp(null, 10, 0, 1);
  for (let index: number = 0; index < 7; index += 1) live = gainXp(live.tally, 10, 0, 2 + index);
  assert.equal(live.tally.amount, 80);
  assert.equal(live.tally.id, 1);
});

void test('a kill after the window starts a fresh tally', (): void => {
  const first: TallyGain = gainXp(null, 45, 1000, 1);
  const later: TallyGain = gainXp(first.tally, 12, 1001 + XP_TALLY.mergeMs, 2);
  assert.equal(later.merged, false);
  assert.deepEqual(later.tally, { id: 2, amount: 12, lastAt: 1001 + XP_TALLY.mergeMs });
});

void test('a tally floats away once no kill has fed it for the hold', (): void => {
  const gain: TallyGain = gainXp(null, 45, 1000, 1);
  assert.equal(tallyDue(gain.tally, 1000 + XP_TALLY.holdMs - 1), false);
  assert.equal(tallyDue(gain.tally, 1000 + XP_TALLY.holdMs), true);
});

void test('only the newest floats stay on screen', (): void => {
  assert.deepEqual(overflow([1, 2, 3], 3), []);
  assert.deepEqual(overflow([1, 2, 3, 4, 5], 3), [1, 2]);
});

void test('the shown amount is a whole number', (): void => {
  assert.equal(shownXp(44.6), 45);
  assert.equal(shownXp(-3), 0);
});
