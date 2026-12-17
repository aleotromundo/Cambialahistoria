import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generatePixelAvatarGrid, GUEST_AVATAR_SEED, hashString, PIXEL_AVATAR_GRID, PIXEL_AVATAR_PALETTE } from './pixel-avatar.ts';

void test('pixel avatar grid is deterministic, 7x7 horizontally symmetric, and bounded by the palette', (): void => {
  const first: readonly number[] = generatePixelAvatarGrid('account-123');
  const second: readonly number[] = generatePixelAvatarGrid('account-123');
  assert.deepEqual(first, second);
  assert.equal(first.length, PIXEL_AVATAR_GRID * PIXEL_AVATAR_GRID);
  for (let y: number = 0; y < PIXEL_AVATAR_GRID; y += 1) {
    for (let x: number = 0; x < PIXEL_AVATAR_GRID; x += 1) {
      const left: number | undefined = first[y * PIXEL_AVATAR_GRID + x];
      const right: number | undefined = first[y * PIXEL_AVATAR_GRID + (PIXEL_AVATAR_GRID - 1 - x)];
      assert.equal(left, right);
      assert.ok(left !== undefined && left >= 0 && left < PIXEL_AVATAR_PALETTE.length);
    }
  }
  const other: readonly number[] = generatePixelAvatarGrid(GUEST_AVATAR_SEED);
  assert.notDeepEqual(first, other);
  assert.equal(hashString(''), 2166136261);
});
