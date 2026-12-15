import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferAttribute, BufferGeometry } from 'three';
import { createAwningFlutter } from './awning-flutter.ts';

void test('the hem bends in the wind while the pin, roof and shared geometry stay at rest', (): void => {
  const model: BufferGeometry = new BufferGeometry();
  const original: BufferAttribute = new BufferAttribute(new Float32Array([0, 2.2, 1, 1, 1.7, 1, 0, 1.7, -1]), 3);
  model.setAttribute('position', original);
  const normals: BufferAttribute = new BufferAttribute(new Float32Array([0, 1, 0, 0, 0, 1, -1, 0, 0]), 3);
  model.setAttribute('normal', normals);
  const awning = createAwningFlutter(model, { form: 'awning', material: 'cloth', edgeZ: 0.8, pinY: 2.15, hemDepth: 0.4 });
  assert.ok(awning);
  const cloth = awning.geometry.getAttribute('position');
  awning.update(1, 3, 1);
  assert.ok(cloth.getZ(1) > original.getZ(1));
  assert.equal(cloth.getZ(0), original.getZ(0));
  assert.equal(cloth.getZ(2), original.getZ(2));
  assert.equal(original.getZ(1), 1);
  assert.deepEqual(awning.geometry.getAttribute('normal').array, normals.array);
  awning.update(2, 0, 1);
  assert.deepEqual(cloth.array, original.array);
  awning.dispose();
  model.dispose();
});
