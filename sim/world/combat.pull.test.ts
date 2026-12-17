import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OUTPOST_CONTENT } from '../../test/road-support.ts';
import { armed, must, worldIn } from '../../test/support.ts';
import type { MonsterDef } from '../content/types.ts';
import { pullOn } from './combat.ts';
import { MOVEMENT } from './movement.ts';
import type { MonsterState, World } from './types.ts';

const STRENGTH: number = -6;
const STILL: number = 1e-9;
const AWAY: { readonly x: number; readonly z: number } = { x: 1, z: 0 };

function setup(): { readonly world: World; readonly monster: MonsterState } {
  const world: World = armed(worldIn(OUTPOST_CONTENT, 'outpost', 8));
  const monster: MonsterState = must(world.monsters.find((candidate: MonsterState): boolean => candidate.def.id === 'mended'), 'thrall');
  return { world, monster };
}

function placed(world: World, monster: MonsterState, gap: number, radius: number = monster.radius): MonsterState {
  const at: number = world.player.pos.x + world.player.radius + radius + gap;
  return { ...monster, radius, pos: { x: at, z: world.player.pos.z }, knock: { x: 0, z: 0 } };
}

function speedOf(push: { readonly x: number; readonly z: number }): number {
  return Math.hypot(push.x, push.z);
}

void test('a pull on a distant enemy draws it toward the hero at full strength', (): void => {
  const { world, monster } = setup();
  const push = pullOn(world, world.player, placed(world, monster, 10), AWAY, STRENGTH);
  assert.ok(push.x < 0);
  assert.ok(Math.abs(speedOf(push) + STRENGTH) < STILL);
});

void test('a pull stops once the enemy is touching the hero', (): void => {
  const { world, monster } = setup();
  assert.ok(speedOf(pullOn(world, world.player, placed(world, monster, 0), AWAY, STRENGTH)) < STILL);
});

void test('a pull on a close enemy carries it no further than contact', (): void => {
  const { world, monster } = setup();
  const gap: number = 0.2;
  const push = pullOn(world, world.player, placed(world, monster, gap), AWAY, STRENGTH);
  assert.ok(speedOf(push) / MOVEMENT.knockFriction <= gap + STILL);
});

void test('a pull counts what the enemy is already sliding toward the hero', (): void => {
  const { world, monster } = setup();
  const gap: number = 0.3;
  const sliding: MonsterState = { ...placed(world, monster, gap), knock: { x: -gap * MOVEMENT.knockFriction, z: 0 } };
  assert.ok(speedOf(pullOn(world, world.player, sliding, AWAY, STRENGTH)) < STILL);
});

void test('a large enemy is not pulled', (): void => {
  const { world, monster } = setup();
  const big: MonsterState = placed(world, monster, 10, world.content.world.recovery.pullSpares);
  assert.equal(speedOf(pullOn(world, world.player, big, AWAY, STRENGTH)), 0);
});

void test('a boss is not pulled', (): void => {
  const { world, monster } = setup();
  const boss: MonsterDef = must([...world.content.monsters.values()].find((def: MonsterDef): boolean => def.boss !== null), 'a boss');
  const held: MonsterState = { ...placed(world, monster, 10), def: { ...monster.def, boss: boss.boss } };
  assert.equal(speedOf(pullOn(world, world.player, held, AWAY, STRENGTH)), 0);
});

void test('a large enemy is not pulled even when the hit has no striker left', (): void => {
  const { world, monster } = setup();
  const big: MonsterState = placed(world, monster, 10, world.content.world.recovery.pullSpares);
  assert.equal(speedOf(pullOn(world, null, big, AWAY, STRENGTH)), 0);
});
