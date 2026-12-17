import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faceAt } from '../../test/facing-support.ts';
import { cast, dummy, offset, run, shapeArena } from '../../test/shape-support.ts';
import type { Vec2 } from '../math.ts';
import { distance } from '../math.ts';
import type { MonsterState, World } from './types.ts';

function swapped(world: World, placed: MonsterState, next: MonsterState): MonsterState {
  world.monsters = world.monsters.map((monster: MonsterState): MonsterState => (monster === placed ? next : monster));
  return next;
}

void test('a pulling area leaves an enemy as wide as the pull spares where it stands', (): void => {
  const world: World = shapeArena(['test_draught']);
  const placed: MonsterState = dummy(world, offset(1, 0));
  const big: MonsterState = swapped(world, placed, { ...placed, radius: world.content.world.recovery.pullSpares });
  const before: Vec2 = { ...big.pos };
  faceAt(world.player, offset(5, 0));
  cast(world, 0, offset(5, 0));
  run(world, 0.8);
  assert.ok(distance(big.pos, before) < 1e-6);
});

void test('a pulling area still drags an enemy narrower than the pull spares', (): void => {
  const world: World = shapeArena(['test_draught']);
  const small: MonsterState = dummy(world, offset(1, 0));
  const before: Vec2 = { ...small.pos };
  faceAt(world.player, offset(5, 0));
  cast(world, 0, offset(5, 0));
  run(world, 0.8);
  assert.ok(small.radius < world.content.world.recovery.pullSpares);
  assert.ok(distance(small.pos, before) > 0.5);
});
