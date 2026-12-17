import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extraBonesPose, extraRate, EXTRA_BONES } from './maljut-extra-bones.ts';

void test('el Loco anima los dos huesos de la pluma del sombrero', (): void => {
  const pose = extraBonesPose('loco', Math.PI / 2, true);
  assert.deepEqual(Object.keys(pose).toSorted(), [...EXTRA_BONES.loco].toSorted());
  const feather = pose['feather_01'];
  assert.ok(feather !== undefined);
  const anyMotion: boolean = feather.some((value: number): boolean => Math.abs(value) > 1e-4);
  assert.ok(anyMotion);
  for (const value of feather) assert.ok(Number.isFinite(value));
});

void test('Satán anima dos puntos por ala y tres huesos de cola, con simetría de alas', (): void => {
  const pose = extraBonesPose('satan', Math.PI / 3, true);
  for (const name of EXTRA_BONES.satan) {
    const angles = pose[name];
    assert.ok(angles !== undefined, name);
    for (const value of angles) assert.ok(Number.isFinite(value), name);
  }
  const left = pose['wing_01_l'];
  const right = pose['wing_01_r'];
  assert.ok(left !== undefined && right !== undefined);
  assert.ok(Math.abs(left[2] + right[2]) < 1e-9, 'right wing mirrors left flap');
  assert.notEqual(left[2], 0);
  const tail1 = pose['tail_01'];
  const tail3 = pose['tail_03'];
  assert.ok(tail1 !== undefined && tail3 !== undefined);
  assert.notEqual(tail1[2], 0);
});

void test('la amplitud cambia entre quieto y andando, y la fase siempre es segura', (): void => {
  const idleMoving: number = JSON.stringify(extraBonesPose('satan', 1.1, true)) === JSON.stringify(extraBonesPose('satan', 1.1, false)) ? 0 : 1;
  assert.equal(idleMoving, 1);
  assert.ok(extraRate('satan', true) > extraRate('satan', false));
  assert.ok(extraRate('loco', true) > 0);
  const silent = extraBonesPose('satan', 0, false);
  const wing = silent['wing_01_l'];
  assert.ok(wing !== undefined);
  assert.equal(wing[2], 0);
});
