import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { createWorld } from './create.ts';
import { stepWorld } from './step.ts';
import type { World, WorldEvent } from './types.ts';

const content: Content = loadContent();
const DT: number = 1 / 60;

void test('teleport_spot moves the player into hideout at a walkable spot and snaps within the same zone', (): void => {
  const world: World = createWorld(content, { seed: 7, save: null });
  const hideout = content.zones.get('hideout');
  assert.ok(hideout !== undefined);
  const start = hideout.playerStart;
  const entered: WorldEvent[] = stepWorld(world, [{ type: 'teleport_spot', zone: 'hideout', x: start.x + 1, z: start.z + 1 }], DT);
  assert.equal(world.zone.id, 'hideout');
  assert.ok(entered.some((event: WorldEvent): boolean => event.type === 'zone_changed' && event.to === 'hideout'));
  assert.ok(entered.some((event: WorldEvent): boolean => event.type === 'portal' && event.stage === 'arrived'));

  world.player.path = [{ x: start.x + 10, z: start.z + 10 }];
  world.player.intent = { type: 'move', dest: { x: start.x + 10, z: start.z + 10 } };
  const shifted: WorldEvent[] = stepWorld(world, [{ type: 'teleport_spot', zone: 'hideout', x: start.x, z: start.z }], DT);
  assert.equal(world.zone.id, 'hideout');
  assert.ok(!shifted.some((event: WorldEvent): boolean => event.type === 'zone_changed'));
  assert.ok(shifted.some((event: WorldEvent): boolean => event.type === 'portal' && event.stage === 'arrived'));
  assert.deepEqual(world.player.path, []);
  assert.deepEqual(world.player.intent, { type: 'idle' });

  const locked: string | undefined = [...content.zones.values()].find((zone): boolean => zone.id !== 'hideout' && !world.player.waypoints.includes(zone.id))?.id;
  assert.ok(locked !== undefined);
  const blocked: WorldEvent[] = stepWorld(world, [{ type: 'teleport_spot', zone: locked, x: 0, z: 0 }], DT);
  assert.equal(world.zone.id, 'hideout');
  assert.ok(!blocked.some((event: WorldEvent): boolean => event.type === 'zone_changed'));

  const unwalkable: WorldEvent[] = stepWorld(world, [{ type: 'teleport_spot', zone: 'hideout', x: 9999, z: 9999 }], DT);
  assert.ok(!unwalkable.some((event: WorldEvent): boolean => event.type === 'portal' && event.stage === 'arrived'));
});
