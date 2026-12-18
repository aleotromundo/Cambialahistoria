import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Group } from 'three';
import type { SkillDef } from '../../sim/content/types.ts';
import { facingOf } from '../../sim/math.ts';
import type { MonsterState, World } from '../../sim/world/types.ts';
import { arena, ARENA_CONTENT, place } from '../../test/arena-support.ts';
import { must } from '../../test/support.ts';
import { createTelegraphs, followsAim } from './telegraphs.ts';

void test('a row of marks follows the aim while the caster turns during its windup', (): void => {
  const world: World = arena(3);
  const caster: MonsterState = place(world, 'test_counter', { x: world.player.pos.x + 6, z: world.player.pos.z });
  const skill: SkillDef = must(ARENA_CONTENT.skills.get('test_row'), 'test_row');
  caster.action = { skill, phase: 'windup', timeLeft: 0.4, windup: 0.4, recovery: 0.3, direction: { x: 0, z: 1 }, target: { x: caster.pos.x, z: caster.pos.z + 4 }, travelSpeed: 0, travelLeft: 0, slot: null, elapsed: 0, goal: null, turned: 0, steeredAt: 0 };
  const parent: Group = new Group();
  const telegraphs = createTelegraphs(parent);
  telegraphs.start(caster.id, 'actor', caster.action.target ?? caster.pos, caster.action.direction, skill, 0.4, new Color(1, 0, 0), 0);
  const shape = must(parent.children[0], 'the row is drawn');
  caster.action.direction = { x: 1, z: 0 };
  caster.action.target = { x: caster.pos.x + 5, z: caster.pos.z };
  caster.action.timeLeft = 0.3;
  telegraphs.update(1 / 60, world);
  assert.ok(Math.abs(shape.position.x - (caster.pos.x + 5)) < 1e-6);
  assert.ok(Math.abs(shape.position.z - caster.pos.z) < 1e-6);
  assert.ok(Math.abs(shape.rotation.y - facingOf({ x: 1, z: 0 })) < 1e-6);
});

void test('only a caster laying marks steers its telegraph', (): void => {
  assert.equal(followsAim('actor', must(ARENA_CONTENT.skills.get('test_row'), 'test_row')), true);
  assert.equal(followsAim('echo', must(ARENA_CONTENT.skills.get('test_row'), 'test_row')), false);
  assert.equal(followsAim('actor', must(ARENA_CONTENT.skills.get('test_slam'), 'test_slam')), false);
});
