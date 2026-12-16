import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Vector3 } from 'three';
import type { MarkDelivery } from '../../sim/content/combat-types.ts';
import type { Vec2 } from '../../sim/math.ts';
import { facingOf } from '../../sim/math.ts';
import { markRow } from '../../sim/world/hazards.ts';
import type { Telegraph } from './effect-shapes.ts';
import { markSpots, telegraphFor } from './effect-shapes.ts';

const ROW: MarkDelivery = { type: 'mark', range: 12, radius: 1.2, delay: 1, count: 3, spacing: 2.5, step: 0.25 };

function spotsOnGround(shape: Telegraph, at: Vec2, direction: Vec2): Vec2[] {
  shape.object.position.set(at.x, 0, at.z);
  shape.object.rotation.y = facingOf(direction);
  shape.object.updateMatrixWorld(true);
  return shape.lights.slice(0, ROW.count).map((light): Vec2 => {
    const placed: Vector3 = light.mesh.getWorldPosition(new Vector3());
    return { x: placed.x, z: placed.z };
  });
}

void test('a row of marks is telegraphed at every spot the sim will strike, whichever way it is aimed', (): void => {
  const at: Vec2 = { x: 4, z: -3 };
  for (const direction of [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: Math.SQRT1_2, z: -Math.SQRT1_2 }]) {
    const shown: Vec2[] = spotsOnGround(telegraphFor(ROW, new Color(1, 0, 0), 0), at, direction);
    const struck: Vec2[] = markRow(at, direction, ROW.count, ROW.spacing);
    assert.equal(shown.length, struck.length);
    shown.forEach((spot: Vec2, index: number): void => {
      const target: Vec2 | undefined = struck[index];
      assert.ok(target !== undefined);
      assert.ok(Math.hypot(spot.x - target.x, spot.z - target.z) < 1e-6, `spot ${index} lies where it lands`);
    });
  }
});

void test('a row is joined by a lane of light, and a single mark stays one spot', (): void => {
  assert.equal(telegraphFor(ROW, new Color(1, 0, 0), 0).lights.length, ROW.count + 1);
  const single: MarkDelivery = { ...ROW, count: 1, spacing: 0 };
  assert.equal(markSpots(single).length, 1);
  assert.equal(telegraphFor(single, new Color(1, 0, 0), 0).lights.length, 1);
});
