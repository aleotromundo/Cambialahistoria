import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import { bakeBounceLight, sampleBounceVolume } from '../three-kit/bounce-light/bake.ts';
import type { BounceScene, BounceVolumeData } from '../three-kit/bounce-light/types.ts';
import { buildZoneBounceScene, ZONE_BOUNCE_SCENE } from './zone-bounce-scene.ts';

const content: Content = loadContent();

function requireZone(id: string): ZoneDef {
  const zone: ZoneDef | undefined = content.zones.get(id);
  assert.ok(zone !== undefined, `missing zone ${id}`);
  return zone;
}

void test('every tiled map has a bounce scene and the void keeps its dedicated bake', (): void => {
  for (const zone of content.zones.values()) {
    if (zone.kind === 'void') continue;
    assert.ok(buildZoneBounceScene(content, zone), `${zone.id} needs a static bounce source`);
  }
  assert.equal(buildZoneBounceScene(content, requireZone('between')), null);
});

void test('hideout builds static fire and lantern lights plus blockers and lights the ground beside the campfire', (): void => {
  const scene: BounceScene | null = buildZoneBounceScene(content, requireZone('hideout'));
  assert.ok(scene !== null);
  assert.ok(scene.lights.length >= 10);
  assert.ok(scene.blockers.length > 0);
  assert.ok(scene.settings?.ground !== undefined);

  const volume: BounceVolumeData = bakeBounceLight(scene);
  assert.ok(volume.stats.textureBytes <= ZONE_BOUNCE_SCENE.maxMemoryBytes);
  const nearFire = sampleBounceVolume(volume, 22.5, 1.0, 20.5, 1, 0.2, 0);
  assert.ok(nearFire.irradiance[0] > 0.2, `expected warm bounce near hideout campfire, got ${nearFire.irradiance[0]}`);
  assert.ok(nearFire.irradiance[0] > nearFire.irradiance[2]);
});

void test('lava_depths builds glowing lava rect lights, molten fall line lights, and terrain height grid within budget', (): void => {
  const scene: BounceScene | null = buildZoneBounceScene(content, requireZone('lava_depths'));
  assert.ok(scene !== null);
  assert.ok(scene.lights.some((light): boolean => light.kind === 'rect'));
  assert.ok(scene.lights.some((light): boolean => light.kind === 'line'));
  assert.ok(scene.blockers.length > 50);
  assert.ok(scene.settings?.ground !== undefined);
});
