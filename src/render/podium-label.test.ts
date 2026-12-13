import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vector2 } from 'three';
import { PODIUM_LABEL, PODIUM_LABELS, pointerOverPodium, podiumScreenBounds } from './podium-label.ts';
import type { PodiumProjector } from './podium-label.ts';

void test('the two podium figures use their displayed Spanish names', (): void => {
  assert.deepEqual(PODIUM_LABELS.map((podium): readonly [string, string] => [podium.prop, podium.name]), [
    ['satan_podium', 'Satán'],
    ['loco_podium', 'El Loco'],
  ]);
});

void test('podium names anchor just above the figures instead of floating high above them', (): void => {
  const anchorHeightScale: number = PODIUM_LABEL.anchorHeightScale;
  assert.ok(anchorHeightScale > 0.49);
  assert.ok(anchorHeightScale < 0.75);
});

void test('the projected screen area contains the figure and rejects points outside it', (): void => {
  const camera: PodiumProjector = {
    project(x: number, y: number, z: number, out: Vector2): boolean {
      out.set((x + z) * 10, (y + z - x) * 10);
      return true;
    },
  };
  const bounds = podiumScreenBounds({ x: 3, y: 2, z: 4, scale: 2 }, camera);
  assert.ok(bounds !== null);
  assert.equal(pointerOverPodium((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2, bounds), true);
  assert.equal(pointerOverPodium(bounds.right + 1, (bounds.top + bounds.bottom) / 2, bounds), false);
});

void test('a podium entirely behind the camera has no hover target', (): void => {
  const camera: PodiumProjector = {
    project(_x: number, _y: number, _z: number, _out: Vector2): boolean {
      return false;
    },
  };
  assert.equal(podiumScreenBounds({ x: 3, y: 2, z: 4, scale: 2 }, camera), null);
  assert.equal(pointerOverPodium(10, 10, null), false);
});
