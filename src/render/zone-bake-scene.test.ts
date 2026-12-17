import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef, ZoneProp } from '../../sim/content/types.ts';
import { bakeFingerprint, bakesZone, zoneBakeScene } from './zone-bake-scene.ts';
import type { BakePlacement, ZoneBakeScene } from './zone-bake-scene.ts';
import type { LightBakeEntry } from './zone-light-bakes.ts';
import { ZONE_LIGHT_BAKES } from './zone-light-bake.ts';

const CONTENT: Content = loadContent();
const STALE: string = 'no longer match their layout; their props, walls, lights or floor moved since the bake. Re-bake them with: node tools/bake-zone-light.ts --zone <id> (Blender), or --stale to list them';

function hideout(): ZoneDef {
  const zone: ZoneDef | undefined = CONTENT.zones.get('hideout');
  if (zone === undefined) throw new Error('No hideout');
  return zone;
}

function swapped(zone: ZoneDef, from: ZoneProp, to: ZoneProp): ZoneDef {
  return { ...zone, props: zone.props.map((prop: ZoneProp): ZoneProp => (prop === from ? to : prop)) };
}

function firstLit(zone: ZoneDef): ZoneProp {
  const lit: ZoneProp | undefined = zone.props.find((prop: ZoneProp): boolean => prop.when.length === 0 && CONTENT.props.get(prop.prop)?.light !== null);
  if (lit === undefined) throw new Error(`No lit prop in ${zone.id}`);
  return lit;
}

void test('every light bake names a tiled zone, and bakes whose layout has changed are reported without failing', (t: TestContext): void => {
  for (const id of Object.keys(ZONE_LIGHT_BAKES.zones)) {
    const zone: ZoneDef | undefined = CONTENT.zones.get(id);
    assert.ok(zone !== undefined && bakesZone(zone), `${id} is not a tiled zone`);
  }
  const stale: string[] = Object.entries(ZONE_LIGHT_BAKES.zones).flatMap(([id, entry]: [string, LightBakeEntry]): string[] => {
    const zone: ZoneDef | undefined = CONTENT.zones.get(id);
    return zone !== undefined && entry.fingerprint !== bakeFingerprint(zoneBakeScene(CONTENT, zone)) ? [id] : [];
  });
  if (stale.length > 0) t.diagnostic(`light bakes of ${stale.join(', ')} ${STALE}`);
});

void test('moving a prop changes the fingerprint, and a change that casts no light or shadow does not', (): void => {
  const zone: ZoneDef = hideout();
  const before: string = bakeFingerprint(zoneBakeScene(CONTENT, zone));
  const lit: ZoneProp = firstLit(zone);
  const moved: ZoneDef = swapped(zone, lit, { ...lit, x: lit.x + 1 });
  assert.notEqual(bakeFingerprint(zoneBakeScene(CONTENT, moved)), before);
  const renamed: ZoneDef = { ...zone, name: `${zone.name} at dusk`, weather: { ...zone.weather, wet: 1 - zone.weather.wet } };
  assert.equal(bakeFingerprint(zoneBakeScene(CONTENT, renamed)), before);
});

void test('a lit prop adds its light where the renderer puts it, and a prop that shows only on a condition is left out', (): void => {
  const zone: ZoneDef = hideout();
  const lit: ZoneProp = firstLit(zone);
  const scene: ZoneBakeScene = zoneBakeScene(CONTENT, zone);
  assert.ok(scene.placements.some((placement: BakePlacement): boolean => placement.prop === lit.prop && placement.lit && Math.abs(placement.x - lit.x) < 1e-3 && Math.abs(placement.z - lit.z) < 1e-3));
  assert.ok(scene.lights.length >= 1);
  const hidden: ZoneDef = swapped(zone, lit, { ...lit, when: [{ type: 'flag', flag: 'never', is: null, not: false }] });
  const without: ZoneBakeScene = zoneBakeScene(CONTENT, hidden);
  assert.equal(without.placements.length, scene.placements.length - 1);
  assert.equal(without.lights.length, scene.lights.length - 1);
});

void test('the map spans the whole tile grid at the bake texel, with four floor heights for every cell', (): void => {
  const zone: ZoneDef = hideout();
  const scene: ZoneBakeScene = zoneBakeScene(CONTENT, zone);
  assert.equal(scene.width, scene.floor.columns * zone.cellSize);
  assert.equal(scene.pixelsX, Math.ceil(scene.width / scene.texel));
  assert.equal(scene.floor.corners.length, scene.floor.columns * scene.floor.rows * 4);
});
