import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EFFECT_BURSTS, levelSpiral } from './effects-bursts.ts';
import type { SpiralMote } from './effects-bursts.ts';

void test('the level spiral climbs around the hero instead of lying on the ground', (): void => {
  const motes: readonly SpiralMote[] = levelSpiral(4, -2);
  assert.equal(motes.length, EFFECT_BURSTS.spiralMotes);
  const heights: number[] = motes.map((mote: SpiralMote): number => mote.y);
  assert.deepEqual(heights.toSorted((a: number, b: number): number => a - b), heights);
  const first: SpiralMote | undefined = motes[0];
  const last: SpiralMote | undefined = motes[motes.length - 1];
  assert.ok(first !== undefined && last !== undefined);
  assert.ok(last.y - first.y > EFFECT_BURSTS.spiralHeight * 0.9);
});

void test('every mote sits on the spiral and drifts along it', (): void => {
  for (const mote of levelSpiral(4, -2)) {
    const dx: number = mote.x - 4;
    const dz: number = mote.z + 2;
    assert.ok(Math.abs(Math.hypot(dx, dz) - EFFECT_BURSTS.spiralRadius) < 1e-9);
    assert.ok(Math.abs(dx * mote.dirX + dz * mote.dirZ) < 1e-9);
    assert.ok(Math.abs(Math.hypot(mote.dirX, mote.dirZ) - 1) < 1e-9);
  }
});
