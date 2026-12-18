import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedBufferGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { createCampSmoke } from './camp-smoke.ts';

void test('smoke allocates only for lit sources and receives the wind without rebuilding geometry', (): void => {
  assert.equal(createCampSmoke([]), null);
  const smoke = createCampSmoke([new Vector3(24, 0.45, 20)]);
  assert.ok(smoke);
  const geometry: unknown = smoke.mesh.geometry;
  const material: unknown = smoke.mesh.material;
  assert.ok(geometry instanceof InstancedBufferGeometry && material instanceof ShaderMaterial);
  const source = geometry.getAttribute('aFire');
  assert.equal(source.count, geometry.instanceCount);
  assert.equal(source.getX(0), 24);
  smoke.update(5, new Vector2(1.6, 0.8), 0.7);
  assert.deepEqual(material.uniforms['uWind']?.value, new Vector2(1.6, 0.8));
  assert.equal(material.uniforms['uTime']?.value, 5);
  assert.equal(material.depthWrite, false);
  assert.equal(smoke.mesh.geometry, geometry);
  smoke.update(6, new Vector2(), 0);
  assert.equal(smoke.mesh.visible, false);
  smoke.dispose();
});
