import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShaderChunk } from 'three';
import { unsafeGlsl } from '../../test/glsl-support.ts';
import { guardNormalBegin, guardNormalMaps, installSafeNormals, RAW_NORMAL, RAW_PERTURBED_NORMAL, SAFE_NORMAL, SAFE_PERTURBED_NORMAL } from './safe-normals.ts';

void test('normal begin and normal map chunks replace bare normalizes with zero-length guards', (): void => {
  const originalBegin: string = ShaderChunk.normal_fragment_begin.replace(SAFE_NORMAL, RAW_NORMAL);
  assert.ok(originalBegin.includes(RAW_NORMAL));
  const guardedBegin: string = guardNormalBegin(originalBegin);
  assert.ok(guardedBegin.includes(SAFE_NORMAL));
  assert.equal(guardedBegin.replace(SAFE_NORMAL, RAW_NORMAL), originalBegin);

  const originalMaps: string = ShaderChunk.normal_fragment_maps.replace(SAFE_PERTURBED_NORMAL, RAW_PERTURBED_NORMAL);
  assert.ok(originalMaps.includes(RAW_PERTURBED_NORMAL));
  const guardedMaps: string = guardNormalMaps(originalMaps);
  assert.ok(guardedMaps.includes(SAFE_PERTURBED_NORMAL));
  assert.equal(guardedMaps.replace(SAFE_PERTURBED_NORMAL, RAW_PERTURBED_NORMAL), originalMaps);
});

void test('safe normal guards are idempotent and safe GLSL', (): void => {
  installSafeNormals();
  const beginOnce: string = ShaderChunk.normal_fragment_begin;
  const mapsOnce: string = ShaderChunk.normal_fragment_maps;
  installSafeNormals();
  assert.equal(ShaderChunk.normal_fragment_begin, beginOnce);
  assert.equal(ShaderChunk.normal_fragment_maps, mapsOnce);
  assert.equal(guardNormalBegin(beginOnce), beginOnce);
  assert.equal(guardNormalMaps(mapsOnce), mapsOnce);
  for (const snippet of [SAFE_NORMAL, SAFE_PERTURBED_NORMAL]) assert.deepEqual(unsafeGlsl(snippet), []);
});

void test('chunks missing their expected normalize calls are refused instead of silently skipped', (): void => {
  assert.throws((): string => guardNormalBegin('void main() {}'), /no normalize\( vNormal \)/);
  assert.throws((): string => guardNormalMaps('void main() {}'), /no normalize\( tbn \* mapN \)/);
});
