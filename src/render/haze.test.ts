import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vector4 } from 'three';
import { Color, DepthTexture, PerspectiveCamera, Vector3 } from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OutputShader } from 'three/addons/shaders/OutputShader.js';
import { DEFAULT_HAZE } from '../../sim/content/parse-look.ts';
import { createHaze, HAZE_ANCHOR, hazeFragment } from './haze.ts';
import type { Haze } from './haze.ts';

void test('three still opens the output tone mapping with the block the haze is laid before', (): void => {
  assert.ok(OutputShader.fragmentShader.includes(HAZE_ANCHOR));
  assert.ok(OutputShader.fragmentShader.includes('gl_FragColor = texture2D( tDiffuse, vUv );'));
});

void test('the haze is laid on the scene light before tone mapping', (): void => {
  const fragment: string = hazeFragment(OutputShader.fragmentShader);
  const laid: number = fragment.indexOf('gl_FragColor.rgb = hazeLayer( gl_FragColor.rgb );');
  assert.ok(laid > fragment.indexOf('gl_FragColor = texture2D( tDiffuse, vUv );'));
  assert.ok(laid < fragment.indexOf(HAZE_ANCHOR));
  assert.throws((): string => hazeFragment('void main() {}'), /no tone-mapping block/);
});

void test('the haze never darkens a lit pixel and clears around the hero', (): void => {
  const fragment: string = hazeFragment(OutputShader.fragmentShader);
  assert.match(fragment, /mix\( colour, hazeColour \+ hazeDrift\.z \* colour, amount \)/);
  assert.match(fragment, /smoothstep\( hazeClear\.z, hazeClear\.w, distance\( world\.xz, hazeClear\.xy \) \)/);
  assert.ok(DEFAULT_HAZE.glow >= 1, 'a glow under 1 would dim the hero and the loot under the layer');
});

void test('the layer sits on the hero floor, follows the zone, and is off with no depth to read', (): void => {
  const haze: Haze = createHaze();
  const pass: OutputPass = haze.patch(new OutputPass());
  assert.equal(pass.material.uniforms['hazeShape'], haze.uniforms.hazeShape);
  haze.setZone({ ...DEFAULT_HAZE, color: '#203040', height: 0.5, depth: 2, density: 0.4, clear: 4 });
  haze.follow(3, -2, 1.5);
  const shape: Vector4 = haze.uniforms.hazeShape.value;
  assert.equal(shape.x, 2);
  assert.equal(shape.y, 2);
  assert.ok(haze.uniforms.hazeClear.value.w > haze.uniforms.hazeClear.value.z);
  const camera: PerspectiveCamera = new PerspectiveCamera(30, 1, 1, 220);
  haze.frame(camera, null, 1);
  assert.equal(shape.z, 0);
  haze.frame(camera, new DepthTexture(1, 1), 2);
  assert.equal(shape.z, 0.4);
  assert.equal(shape.w, 2);
  pass.dispose();
});

void test('the unprojection turns a depth sample back into the world point it came from', (): void => {
  const haze: Haze = createHaze();
  const camera: PerspectiveCamera = new PerspectiveCamera(30, 1.6, 1, 220);
  camera.position.set(14, 20, 14);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const point: Vector3 = new Vector3(2, 0.3, -1);
  const ndc: Vector3 = point.clone().project(camera);
  haze.frame(camera, new DepthTexture(1, 1), 0);
  const back: Vector3 = ndc.clone().applyMatrix4(haze.uniforms.hazeUnproject.value);
  assert.ok(back.distanceTo(point) < 1e-3);
});

void test('a lightning flash lifts the haze toward the flash colour and lets it go after', (): void => {
  const haze: Haze = createHaze();
  haze.setZone({ ...DEFAULT_HAZE, color: '#000000' });
  const flash: Color = new Color(0xffffff);
  haze.setFlash(flash, 0.5);
  assert.ok(haze.uniforms.hazeColour.value.r > 0.4);
  haze.setFlash(flash, 0);
  assert.equal(haze.uniforms.hazeColour.value.r, 0);
});
