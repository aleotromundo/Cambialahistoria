import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Material } from '@gltf-transform/core';
import { Document } from '@gltf-transform/core';
import { must } from '../test/support.ts';
import { CREATURE_MODEL, missingPaletteMaterials, parsePalette, recolourMaterials } from './creature-model.ts';

void test('a material palette parses named hex entries and refuses malformed specs', (): void => {
  const palette = must(parsePalette('Main=#2b3748,Wings=#1a2230'), 'palette');
  assert.equal(palette.size, 2);
  assert.deepEqual(must(palette.get('Main'), 'Main').map((v: number): number => Math.round(v * 1000) / 1000), [0.024, 0.038, 0.065]);
  assert.equal(parsePalette(''), null);
  assert.equal(parsePalette('Main=blue'), null);
  assert.equal(parsePalette('=112233'), null);
});

void test('recolourMaterials updates only named materials and reports missing palette names', (): void => {
  const document: Document = new Document();
  const main: Material = document.createMaterial('Main').setBaseColorFactor([1, 0, 0, 1]).setMetallicFactor(0.5);
  const other: Material = document.createMaterial('Claws').setBaseColorFactor([0.2, 0.2, 0.2, 1]);
  const palette = must(parsePalette('Main=#808080'), 'palette');
  assert.deepEqual(missingPaletteMaterials(document, palette), []);
  assert.deepEqual(missingPaletteMaterials(document, must(parsePalette('Main=#808080,Typo=#112233'), 'typo')), ['Typo']);
  assert.equal(recolourMaterials(document, palette), 1);
  assert.equal(main.getMetallicFactor(), 0);
  assert.equal(main.getRoughnessFactor(), CREATURE_MODEL.recolourRoughness);
  assert.ok(Math.abs(main.getBaseColorFactor()[0] - 0.21586) < 0.001);
  assert.deepEqual(other.getBaseColorFactor(), [0.2, 0.2, 0.2, 1]);
});
