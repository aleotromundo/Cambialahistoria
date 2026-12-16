import assert from 'node:assert/strict';
import { test } from 'node:test';
import shippedWorld from '../../data/world.json' with { type: 'json' };
import hall from '../../data/zones/hall_of_time.json' with { type: 'json' };
import stormEye from '../../data/zones/storm_eye.json' with { type: 'json' };
import { must } from '../../test/support.ts';
import { wardDef, zoneScenes } from './parse-scene.ts';
import { worldDef, zone } from './parse-world.ts';
import { ContentError } from './read.ts';
import type { WardDef } from './scene-types.ts';
import type { WorldDef, ZoneDef, ZoneNpc } from './types.ts';

const CUSTOM_WARD: WardDef = {
  radius: 6,
  rise: 0.5,
  fall: 0.6,
  lifetime: null,
  admits: ['player'],
  stopsStrikes: true,
  grace: 2,
};

void test('world.json reads the default story ward with no lifetime limit and rejects invalid storyWard definitions', (): void => {
  const parsed: WorldDef = worldDef(shippedWorld, 'world');
  assert.deepEqual(parsed.storyWard, {
    radius: 4.5,
    rise: 0.8,
    fall: 0.8,
    lifetime: null,
    admits: ['player'],
    stopsStrikes: true,
    grace: 4,
  });
  assert.throws((): WorldDef => worldDef({ ...shippedWorld, storyWard: undefined }, 'world'), ContentError);
  assert.throws((): WorldDef => worldDef({ ...shippedWorld, storyWard: { ...CUSTOM_WARD, radius: 0 } }, 'world'), ContentError);
  assert.throws((): WorldDef => worldDef({ ...shippedWorld, storyWard: { ...CUSTOM_WARD, lifetime: 0.4 } }, 'world'), ContentError);
  assert.throws((): WorldDef => worldDef({ ...shippedWorld, storyWard: { ...CUSTOM_WARD, admits: ['npc'] } }, 'world'), ContentError);
  assert.deepEqual(wardDef({ ...CUSTOM_WARD, lifetime: 10 }, 'ward'), { ...CUSTOM_WARD, lifetime: 10 });
});

void test('a zone NPC placement may omit ward for the default, opt out with false, or supply a custom ward', (): void => {
  const baseNpc = must(stormEye.npcs[0], 'warden_returned placement');
  const defaultZone: ZoneDef = zone(stormEye, 'zone');
  assert.equal(must(defaultZone.npcs[0], 'default npc').ward, undefined);
  const optedOut: ZoneDef = zone({ ...stormEye, npcs: [{ ...baseNpc, ward: false }] }, 'zone');
  assert.equal(must(optedOut.npcs[0], 'opted out npc').ward, false);
  const custom: ZoneDef = zone({ ...stormEye, npcs: [{ ...baseNpc, ward: CUSTOM_WARD }] }, 'zone');
  const placed: ZoneNpc = must(custom.npcs[0], 'custom ward npc');
  assert.deepEqual(placed.ward, CUSTOM_WARD);
  assert.throws((): ZoneDef => zone({ ...stormEye, npcs: [{ ...baseNpc, ward: true }] }, 'zone'), ContentError);
  assert.throws((): ZoneDef => zone({ ...stormEye, npcs: [{ ...baseNpc, ward: { ...CUSTOM_WARD, radius: -1 } }] }, 'zone'), ContentError);
});

void test('a scripted scene ward still requires a finite lifetime', (): void => {
  const scene = must(hall.scenes[0], 'warden_meeting');
  assert.throws((): unknown => zoneScenes([{ ...scene, ward: { ...scene.ward, lifetime: null } }], 'zone.scenes'), ContentError);
});
