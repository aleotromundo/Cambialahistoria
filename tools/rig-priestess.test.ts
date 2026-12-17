import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SkinSegment } from './rig-priestess.ts';
import { autoSkinWeights } from './rig-priestess.ts';

void test('automatic skinning gives a vertex the nearest bone segment and normalized blended weights', (): void => {
  const segments: readonly SkinSegment[] = [
    { jointIndex: 2, from: [0, 0, 0], to: [1, 0, 0] },
    { jointIndex: 5, from: [0, 0.2, 0], to: [1, 0.2, 0] },
    { jointIndex: 8, from: [0, 0.5, 0], to: [1, 0.5, 0] },
    { jointIndex: 11, from: [0, 0.8, 0], to: [1, 0.8, 0] },
    { jointIndex: 14, from: [0, 1.1, 0], to: [1, 1.1, 0] },
  ];

  const weights = autoSkinWeights([0.5, 0.05, 0], segments);

  assert.equal(weights.joints[0], 2);
  assert.ok(weights.weights[0] > weights.weights[1]);
  assert.deepEqual(weights.joints, [2, 5, 8, 11]);
  assert.ok(Math.abs(weights.weights.reduce((sum: number, weight: number): number => sum + weight, 0) - 1) < 1e-6);
});
