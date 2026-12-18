import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AssetManifest } from './manifest.ts';
import { parseManifest } from './manifest.ts';

void test('a manifest names its private monster bodies, skips one with no path, and has none when it lists none', (): void => {
  const manifest: AssetManifest | null = parseManifest({ sfx: {}, models: { unfinished_heavy: 'build/models/monsters/unfinished_heavy.glb', broken: ['x'] } });
  assert.ok(manifest !== null);
  assert.equal(manifest.models.get('unfinished_heavy'), 'build/models/monsters/unfinished_heavy.glb');
  assert.equal(manifest.models.has('broken'), false);
  assert.equal(parseManifest({ sfx: {} })?.models.size, 0);
});
