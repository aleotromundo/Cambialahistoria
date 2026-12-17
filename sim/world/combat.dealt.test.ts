import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA_CENTRE, ARENA_CONTENT, arena, place } from '../../test/arena-support.ts';
import { must } from '../../test/support.ts';
import type { SkillDef } from '../content/types.ts';
import { stepBurns } from './burn.ts';
import { applyHit, offenceOf } from './combat.ts';
import type { MonsterState, World, WorldEvent } from './types.ts';

const heavy: SkillDef = must(ARENA_CONTENT.skills.get('test_heavy'), 'heavy');

void test('damage events record actual life lost clamped to target remaining life on direct hits and burn ticks', (): void => {
  const world: World = arena(1);
  const target: MonsterState = place(world, 'test_brute', { x: ARENA_CENTRE.x, z: ARENA_CENTRE.z + 2 });
  target.life = 4;
  applyHit(world, { ...offenceOf(world.player), damageMin: 50, damageMax: 50, critChance: 0 }, target, heavy, { x: 0, z: 1 });
  const hit = world.events.find((event: WorldEvent): event is Extract<WorldEvent, { readonly type: 'damage' }> => event.type === 'damage');
  assert.ok(hit !== undefined);
  assert.ok(hit.amount > 4);
  assert.equal(hit.dealt, 4);

  const burned: MonsterState = place(world, 'test_brute', { x: ARENA_CENTRE.x + 2, z: ARENA_CENTRE.z + 2 });
  burned.life = 3;
  burned.burn = {
    source: heavy.id,
    skill: heavy,
    offence: offenceOf(world.player),
    perTick: 20,
    ticksLeft: 2,
    tickLeft: 0,
  };
  world.events = [];
  stepBurns(world, 0.1);
  const dot = world.events.find((event: WorldEvent): event is Extract<WorldEvent, { readonly type: 'damage' }> => event.type === 'damage' && event.burn);
  assert.ok(dot !== undefined);
  assert.equal(dot.sourceId, world.player.id);
  assert.equal(dot.amount, 20);
  assert.equal(dot.dealt, 3);
});
