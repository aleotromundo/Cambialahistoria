import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Group } from 'three';
import { KIT } from './effect-kit.ts';
import { createFlashLights, FLASH_LIGHTS } from './flash-lights.ts';

const WHITE: Color = new Color(0xffffff);

void test('a flash takes the quietest light, so a peaking flash keeps its light', (): void => {
  const flashes = createFlashLights(new Group(), 2);
  const [first, second] = flashes.lights;
  assert.ok(first !== undefined && second !== undefined);
  flashes.flash(0, 2, 0, WHITE, 40, KIT.flashRise);
  flashes.update(KIT.flashRise);
  assert.ok(first.intensity > 30);
  flashes.flash(5, 2, 5, WHITE, 20, KIT.flashRise);
  flashes.update(KIT.flashRise);
  assert.ok(first.intensity > 10);
  assert.ok(second.intensity > 15);
  assert.equal(second.position.x, 5);
});

void test('two flashes in one frame land on two lights', (): void => {
  const flashes = createFlashLights(new Group(), 2);
  flashes.flash(1, 2, 0, WHITE, 30, KIT.flashRise);
  flashes.flash(9, 2, 0, WHITE, 30, KIT.flashRise);
  flashes.update(KIT.flashRise);
  assert.deepEqual(flashes.lights.map((light): number => light.position.x).toSorted((a: number, b: number): number => a - b), [1, 9]);
  assert.ok(flashes.lights.every((light): boolean => light.intensity > 20));
});

void test('on a one-light tier a weaker flash never cuts off a peaking one, and a far brighter one may take over', (): void => {
  const flashes = createFlashLights(new Group(), 1);
  const [only] = flashes.lights;
  assert.ok(only !== undefined);
  flashes.flash(0, 2, 0, WHITE, 40, KIT.flashRise);
  flashes.update(KIT.flashRise);
  const peak: number = only.intensity;
  flashes.flash(7, 2, 7, WHITE, 25, KIT.flashRise);
  flashes.update(1 / 120);
  assert.equal(only.position.x, 0);
  assert.ok(only.intensity > peak * 0.8);
  flashes.flash(3, 2, 3, WHITE, peak / FLASH_LIGHTS.takeShare + 1, KIT.flashRise);
  assert.equal(only.position.x, 3);
});

void test('a flash still rising to its peak counts at its peak, so a weaker one cannot take its light', (): void => {
  const flashes = createFlashLights(new Group(), 1);
  const [only] = flashes.lights;
  assert.ok(only !== undefined);
  flashes.flash(0, 2, 0, WHITE, 40, 0.2);
  flashes.update(0.02);
  assert.ok(only.intensity < 10);
  flashes.flash(6, 2, 6, WHITE, 30, KIT.flashRise);
  assert.equal(only.position.x, 0);
});
