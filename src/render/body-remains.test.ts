import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WorldEvent } from '../../sim/world/types.ts';
import { leavesBody, raisedFrom } from './body-remains.ts';

void test('a slain monster with a death fall leaves its body behind', (): void => {
  assert.equal(leavesBody({ alive: false, yielded: false }, true, true), true);
});

void test('no body is left by the living, the yielded, an echo or a creature that fades as it dies', (): void => {
  assert.equal(leavesBody({ alive: true, yielded: false }, true, true), false);
  assert.equal(leavesBody({ alive: false, yielded: true }, true, true), false);
  assert.equal(leavesBody({ alive: false, yielded: false }, false, true), false);
  assert.equal(leavesBody({ alive: false, yielded: false }, true, false), false);
  assert.equal(leavesBody(undefined, true, true), false);
});

void test('a corpse raised again stands up instead of staying on the ground', (): void => {
  const events: readonly WorldEvent[] = [
    { type: 'monster_remove', monsterId: 4 },
    { type: 'revive', monsterId: 9, corpseId: 4, by: 2 },
  ];
  assert.equal(raisedFrom(events, 4), true);
  assert.equal(raisedFrom(events, 5), false);
});
