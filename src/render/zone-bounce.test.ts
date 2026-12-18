import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshStandardMaterial } from 'three';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import {
  createZoneBounce,
  patchZoneBounceMaterial,
  withZoneBounceSuspended,
  ZONE_BOUNCE,
  ZONE_BOUNCE_UNIFORMS,
} from './zone-bounce.ts';
import type { ZoneBounce } from './zone-bounce.ts';

const content: Content = loadContent();

function requireZone(id: string): ZoneDef {
  const zone: ZoneDef | undefined = content.zones.get(id);
  assert.ok(zone !== undefined, `missing zone ${id}`);
  return zone;
}

function currentStrength(): number {
  return ZONE_BOUNCE_UNIFORMS.uBounceStrength.value;
}

void test('zone bounce eases in smoothly after bake completes and zeroes immediately on dispose', async (): Promise<void> => {
  const bounce: ZoneBounce = createZoneBounce(content, requireZone('hideout'), { useWorker: false });
  assert.equal(currentStrength(), 0);
  const stats = await bounce.ready;
  assert.ok(stats !== null);
  assert.ok(stats.pageCount > 0);
  assert.equal(currentStrength(), 0);

  bounce.update(10);
  assert.equal(currentStrength(), 0);
  bounce.update(10 + ZONE_BOUNCE.arrivalSeconds * 0.5);
  assert.ok(currentStrength() > 0.2 && currentStrength() < 0.8);
  bounce.update(10 + ZONE_BOUNCE.arrivalSeconds);
  assert.equal(currentStrength(), 1);

  const insideSuspended: number = withZoneBounceSuspended(currentStrength);
  assert.equal(insideSuspended, 0);
  assert.equal(currentStrength(), 1);

  bounce.dispose();
  assert.equal(currentStrength(), 0);
  assert.equal(ZONE_BOUNCE_UNIFORMS.uBouncePageGrid.value.z, 0);
});

void test('leaving a zone before its bake completes cancels installation without leaking onto the next zone', async (): Promise<void> => {
  const first: ZoneBounce = createZoneBounce(content, requireZone('hideout'), { useWorker: false });
  first.dispose();
  const second: ZoneBounce = createZoneBounce(content, requireZone('hall_of_time'), { useWorker: false });
  assert.equal(await first.ready, null);
  assert.equal(second.stats(), null);
  assert.equal(ZONE_BOUNCE_UNIFORMS.uBouncePageGrid.value.z, 0);
  const secondStats = await second.ready;
  assert.ok(secondStats !== null && secondStats.pageCount > 0);
  assert.equal(second.stats(), secondStats);
  second.update(10);
  assert.equal(ZONE_BOUNCE_UNIFORMS.uBounceStrength.value, 0);
  second.update(10 + ZONE_BOUNCE.arrivalSeconds);
  assert.equal(ZONE_BOUNCE_UNIFORMS.uBounceStrength.value, 1);
  second.dispose();
});

void test('patchZoneBounceMaterial binds one stable program key suffix across repeated calls', (): void => {
  const material: MeshStandardMaterial = new MeshStandardMaterial();
  material.customProgramCacheKey = (): string => 'zone-test';
  patchZoneBounceMaterial(material);
  assert.equal(material.customProgramCacheKey(), 'zone-test|bounce-light');
  patchZoneBounceMaterial(material);
  assert.equal(material.customProgramCacheKey(), 'zone-test|bounce-light');
  material.dispose();
});
