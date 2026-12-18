import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUALITY_TIERS } from './quality.ts';

void test('every tier asks for anisotropic filtering on model textures, desktop above mobile', (): void => {
  assert.equal(QUALITY_TIERS.desktop.modelAnisotropy, 8);
  assert.equal(QUALITY_TIERS.mobile.modelAnisotropy, 4);
});
