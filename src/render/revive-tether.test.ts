import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Color } from 'three';
import { Color as Tint, Group } from 'three';
import type { SkillDef } from '../../sim/content/types.ts';
import type { MonsterState, World } from '../../sim/world/types.ts';
import { arena, ARENA_CONTENT, place } from '../../test/arena-support.ts';
import { must } from '../../test/support.ts';
import type { ReviveTethers } from './revive-tether.ts';
import { createReviveTethers, REVIVE_TETHER, tetherGlow } from './revive-tether.ts';

const STEP: number = 1 / 60;

function stitch(): SkillDef {
  const base: SkillDef = must(ARENA_CONTENT.skills.get('test_slam'), 'test_slam');
  return { ...base, id: 'test_stitch', windup: 1, delivery: { type: 'revive', range: 6, count: 2, lifeShare: 0.5, raises: 'any', cost: 0 } };
}

function fallen(world: World, x: number): MonsterState {
  const corpse: MonsterState = place(world, 'test_shambler', { x: world.player.pos.x + x, z: world.player.pos.z + 3 });
  corpse.alive = false;
  corpse.deadTime = 0.5;
  return corpse;
}

function windingUp(caster: MonsterState, skill: SkillDef, timeLeft: number): void {
  caster.action = { skill, phase: 'windup', timeLeft, windup: 1, recovery: 0.5, direction: { x: 0, z: 1 }, target: null, travelSpeed: 0, travelLeft: 0, slot: null, elapsed: 0, goal: null, turned: 0, steeredAt: 0 };
}

void test('a mender threads light to each corpse it will raise, and lets each thread go once that corpse or the windup is gone', (): void => {
  const world: World = arena(5);
  const skill: SkillDef = stitch();
  const first: MonsterState = fallen(world, 2);
  fallen(world, 4);
  fallen(world, 8);
  const caster: MonsterState = place(world, 'test_shambler', { x: world.player.pos.x, z: world.player.pos.z + 3 });
  windingUp(caster, skill, 1);
  const parent: Group = new Group();
  const tethers: ReviveTethers = createReviveTethers(parent, (hex: string): Color => new Tint(hex));
  tethers.start(caster, skill, world);
  assert.equal(tethers.active, 2);
  windingUp(caster, skill, 0.5);
  tethers.update(STEP, world);
  assert.equal(tethers.active, 2);
  world.monsters = world.monsters.filter((monster: MonsterState): boolean => monster !== first);
  tethers.update(REVIVE_TETHER.settle + STEP, world);
  assert.equal(tethers.active, 1);
  caster.action = null;
  tethers.update(REVIVE_TETHER.settle + STEP, world);
  tethers.update(STEP, world);
  assert.equal(tethers.active, 0);
  assert.equal(parent.children.length, 0);
});

void test('a thread starts faint and gathers as the raising nears', (): void => {
  assert.ok(tetherGlow(0, 0) < tetherGlow(1, 0));
  assert.ok(tetherGlow(0, 0) > 0);
  assert.ok(tetherGlow(1, 0) <= REVIVE_TETHER.peak);
});
