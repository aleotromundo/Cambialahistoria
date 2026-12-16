import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Color } from 'three';
import { Color as Tint, Group } from 'three';
import type { MonsterState, World, WorldEvent } from '../../sim/world/types.ts';
import { arena, place } from '../../test/arena-support.ts';
import type { GuardShimmers } from './guard-shimmer.ts';
import { createGuardShimmers, GUARD_SHIMMER, guardedNear, shimmerGlow } from './guard-shimmer.ts';

const STEP: number = 1 / 60;

interface Watched {
  readonly shimmers: GuardShimmers;
  readonly parent: Group;
  readonly shards: number[];
}

function watch(most: number): Watched {
  const parent: Group = new Group();
  const shards: number[] = [];
  const shimmers: GuardShimmers = createGuardShimmers({ parent, spray: (_x: number, _y: number, _z: number, _color: Color, count: number): void => void shards.push(count), colorOf: (hex: string): Color => new Tint(hex), most: (): number => most });
  return { shimmers, parent, shards };
}

function guardsAt(world: World, distances: readonly number[]): MonsterState[] {
  return distances.map((distance: number): MonsterState => place(world, 'test_brute', { x: world.player.pos.x + distance, z: world.player.pos.z }));
}

void test('only the nearest raised guards shimmer, within the cap', (): void => {
  const world: World = arena(9);
  const [near, middle, far] = guardsAt(world, [3, 6, 9]);
  if (near === undefined || middle === undefined || far === undefined) throw new Error('three guards');
  place(world, 'test_shambler', { x: world.player.pos.x + 1, z: world.player.pos.z });
  assert.deepEqual(guardedNear(world, 2).map((monster: MonsterState): number => monster.id), [near.id, middle.id]);
  near.stagger = 1;
  assert.deepEqual(guardedNear(world, 2).map((monster: MonsterState): number => monster.id), [middle.id, far.id]);
});

void test('a shimmer eases in, follows its guard and eases away once the guard drops', (): void => {
  const world: World = arena(9);
  const [guard] = guardsAt(world, [4]);
  if (guard === undefined) throw new Error('a guard');
  const { shimmers, parent } = watch(4);
  shimmers.update(STEP, world);
  assert.equal(shimmers.active, 1);
  for (let frame: number = 0; frame < 60; frame += 1) shimmers.update(STEP, world);
  const shown = parent.children[0];
  assert.ok(shown !== undefined);
  assert.ok(Math.abs(shown.position.x - guard.pos.x) < 1e-6);
  assert.ok(Math.abs(shown.rotation.y - guard.facing) < 1e-6);
  guard.stagger = 2;
  shimmers.update(STEP, world);
  assert.equal(shimmers.active, 1);
  for (let frame: number = 0; frame < 240; frame += 1) shimmers.update(STEP, world);
  assert.equal(shimmers.active, 0);
  assert.equal(parent.children.length, 0);
});

void test('a broken guard throws shards and a blocked one does not', (): void => {
  const world: World = arena(9);
  const [guard] = guardsAt(world, [4]);
  if (guard === undefined) throw new Error('a guard');
  const { shimmers, shards } = watch(4);
  const hit = (broken: boolean): Extract<WorldEvent, { type: 'guarded' }> => ({ type: 'guarded', monsterId: guard.id, broken, pos: guard.pos, direction: { x: 1, z: 0 } });
  shimmers.shatter(hit(false), world);
  assert.deepEqual(shards, []);
  shimmers.shatter(hit(true), world);
  assert.deepEqual(shards, [GUARD_SHIMMER.shards]);
});

void test('a shimmer breathes faintly and never brighter than its glow', (): void => {
  for (let time: number = 0; time < 4; time += 0.25) {
    assert.ok(shimmerGlow(time, 1) <= GUARD_SHIMMER.glow);
    assert.ok(shimmerGlow(time, 1) >= GUARD_SHIMMER.glow * (1 - GUARD_SHIMMER.breathe) - 1e-9);
  }
});
