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

void test('compact zones bake at 1 m probe resolution within memory budget while large zones stay at 2 m', (): void => {
  const hideout: ZoneDef = requireZone('hideout');
  const hideoutScene: BounceScene | null = buildZoneBounceScene(content, hideout);
  assert.ok(hideoutScene !== null && hideoutScene.settings !== undefined);
  assert.equal(hideoutScene.settings.pageMetres, ZONE_BOUNCE_SCENE.compactPageMetres);
  assert.equal(hideoutScene.settings.innerCells, ZONE_BOUNCE_SCENE.innerCells);
  const volume: BounceVolumeData = bakeBounceLight(hideoutScene);
  assert.ok(volume.stats.textureBytes <= ZONE_BOUNCE_SCENE.maxMemoryBytes);

  const large: ZoneDef = requireZone('lava_depths');
  const largeScene: BounceScene | null = buildZoneBounceScene(content, large);
  assert.ok(largeScene !== null && largeScene.settings !== undefined);
  assert.equal(largeScene.settings.pageMetres, ZONE_BOUNCE_SCENE.pageMetres);
});

void test('hideout waypoint emits cool cyan bounce light on nearby stones', (): void => {
  const hideout: ZoneDef = requireZone('hideout');
  assert.ok(hideout.waypoint !== null);
  const withWpScene: BounceScene | null = buildZoneBounceScene(content, hideout);
  const withoutWpScene: BounceScene | null = buildZoneBounceScene(content, { ...hideout, waypoint: null });
  assert.ok(withWpScene !== null && withoutWpScene !== null);
  const withWp: BounceVolumeData = bakeBounceLight(withWpScene);
  const withoutWp: BounceVolumeData = bakeBounceLight(withoutWpScene);
  const x: number = hideout.waypoint.x;
  const z: number = hideout.waypoint.z - 1.5;
  const lit = sampleBounceVolume(withWp, x, 0.5, z);
  const unlit = sampleBounceVolume(withoutWp, x, 0.5, z);
  assert.ok(lit.irradiance[2] - unlit.irradiance[2] > 0.15, `expected strong cyan lift from waypoint, got ${lit.irradiance.join(',')} vs ${unlit.irradiance.join(',')}`);
  assert.ok(lit.irradiance[1] > 0.25 && lit.irradiance[2] > 0.2, `expected cyan bounce near hideout waypoint, got ${lit.irradiance.join(',')}`);
});
