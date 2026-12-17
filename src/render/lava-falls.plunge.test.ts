import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DataTexture, InstancedBufferGeometry, Mesh } from 'three';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import { unsafeGlsl } from '../../test/glsl-support.ts';
import { buildLavaFalls, FALL_SPARK_FRAGMENT, FALL_SPARK_VERTEX, FALL_VERTEX, fallFragment, LAVA_FALL } from './lava-falls.ts';

function stubTexture(): DataTexture {
  return new DataTexture(new Uint8Array([255, 128, 0, 255]), 1, 1);
}

void test('lava fall and plunge-spark shaders pass unsafeGlsl checks', (): void => {
  assert.deepEqual(unsafeGlsl(FALL_VERTEX), []);
  assert.deepEqual(unsafeGlsl(fallFragment()), []);
  assert.deepEqual(unsafeGlsl(FALL_SPARK_VERTEX), []);
  assert.deepEqual(unsafeGlsl(FALL_SPARK_FRAGMENT), []);
});

void test('buildLavaFalls creates instanced plunge-pool sparks for lava_depths and none for zones without falls', (): void => {
  const content: Content = loadContent();
  const lavaZone: ZoneDef | undefined = content.zones.get('lava_depths');
  const hideout: ZoneDef | undefined = content.zones.get('hideout');
  assert.ok(lavaZone !== undefined && hideout !== undefined);

  const built = buildLavaFalls(content, lavaZone, stubTexture);
  const sparkMesh = built.group.children.find((child): child is Mesh => child instanceof Mesh && child.geometry instanceof InstancedBufferGeometry);
  assert.ok(sparkMesh !== undefined, 'expected instanced plunge-spark mesh on lava_depths');
  assert.ok(sparkMesh.geometry instanceof InstancedBufferGeometry);
  assert.equal(sparkMesh.geometry.instanceCount, lavaZone.falls.length * LAVA_FALL.sparksPerFall);
  built.dispose();

  const empty = buildLavaFalls(content, hideout, stubTexture);
  assert.equal(empty.group.children.length, 0);
  empty.dispose();
});
