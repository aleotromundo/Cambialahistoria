import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec2 } from '../../sim/math.ts';
import { maljutStepAroundHero } from './maljut-avoidance.ts';

const HERO: Vec2 = { x: 0, z: 0 };

void test('a distant step keeps its intended direction', (): void => {
  const next = maljutStepAroundHero({ x: -4, z: 0 }, { x: 4, z: 0 }, HERO, 1);
  assert.deepEqual(next, { x: -3, z: 0 });
});

void test('a crossing step bends sideways instead of entering the hero directly', (): void => {
  const next = maljutStepAroundHero({ x: -2, z: 0 }, { x: 2, z: 0 }, HERO, 1);
  assert.ok(next.x > -2 && next.x < -1);
  assert.ok(Math.abs(next.z) > 0.1);
});

void test('the evasive step is not pinned to a fixed orbit', (): void => {
  const next = maljutStepAroundHero({ x: -0.4, z: 0.4 }, { x: 4, z: 0.4 }, HERO, 0.5);
  assert.ok(Math.hypot(next.x, next.z) < 1.8);
  assert.ok(Math.hypot(next.x + 0.4, next.z - 0.4) > 0.1);
});
