import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShaderMaterial } from 'three';
import { unsafeGlsl } from '../../test/glsl-support.ts';
import { beatWings, FIREBIRD_FRAGMENT, FIREBIRD_VERTEX, firebirdMesh } from './firebird.ts';

void test('firebird shaders pass unsafeGlsl checks', (): void => {
  assert.deepEqual(unsafeGlsl(FIREBIRD_VERTEX), []);
  assert.deepEqual(unsafeGlsl(FIREBIRD_FRAGMENT), []);
});

void test('firebird builds a high-fidelity multi-feather mesh with synced shader uniforms', (): void => {
  const bird = firebirdMesh();
  const positions = bird.geometry.getAttribute('position');
  assert.ok(positions.count >= 360, `expected high-fidelity mesh (>=120 triangles), got ${positions.count / 3}`);
  assert.ok(bird.geometry.hasAttribute('aFolded'));
  assert.ok(bird.geometry.hasAttribute('aFoldedNormal'));
  assert.ok(bird.geometry.hasAttribute('aHeat'));
  assert.ok(bird.geometry.hasAttribute('aFlow'));
  assert.ok(bird.geometry.hasAttribute('normal'));
  const openN = bird.geometry.getAttribute('normal');
  const foldedN = bird.geometry.getAttribute('aFoldedNormal');
  let rotated: number = 0;
  for (let index: number = 0; index < openN.count; index += 1) {
    if (Math.abs(openN.getX(index) - foldedN.getX(index)) + Math.abs(openN.getY(index) - foldedN.getY(index)) > 0.05) rotated += 1;
  }
  assert.ok(rotated > 0);
  assert.ok(bird.material instanceof ShaderMaterial);
  beatWings(bird, 0.25, 0.5);
  assert.equal(bird.material.uniforms['uTime']?.value, 0.75);
  assert.equal(bird.material.uniforms['uBeat']?.value, bird.morphTargetInfluences?.[0]);
});
