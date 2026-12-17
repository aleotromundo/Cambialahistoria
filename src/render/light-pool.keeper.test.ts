import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Color, Mesh, ShaderMaterial } from 'three';
import { GROUND_DECAL, liftOffGround } from './ground-decal.ts';
import { createLightPool, lightPoolKeeper } from './light-pool.ts';

function programFields(material: ShaderMaterial): Record<string, unknown> {
  return {
    type: material.type,
    vertexShader: material.vertexShader,
    fragmentShader: material.fragmentShader,
    transparent: material.transparent,
    blending: material.blending,
    side: material.side,
    depthWrite: material.depthWrite,
    depthTest: material.depthTest,
    forceSinglePass: material.forceSinglePass,
    uniforms: Object.keys(material.uniforms).toSorted(),
  };
}

void test('the light pool keeper matches a live pool shader program, sits on the decal layer with zero strength, and is included in effects keepers', (): void => {
  const live = createLightPool(new Color(0x2fe0b8), false);
  const liveMesh = live.group.children[0];
  assert.ok(liveMesh instanceof Mesh && liveMesh.material instanceof ShaderMaterial);
  const keeper = lightPoolKeeper(new Color(0xffffff));
  assert.deepEqual(programFields(keeper.material), programFields(liveMesh.material));
  assert.equal(keeper.material.uniforms['uStrength']?.value, 0);
  assert.equal(keeper.layers.isEnabled(GROUND_DECAL.layer), true);
  assert.equal(keeper.layers.isEnabled(0), false);
  const effectsSource: string = readFileSync(new URL('./effects.ts', import.meta.url), 'utf8');
  assert.ok(effectsSource.includes('lightPoolKeeper(WHITE)'));
  liftOffGround(keeper);
  keeper.geometry.dispose();
  keeper.material.dispose();
  live.dispose();
});
