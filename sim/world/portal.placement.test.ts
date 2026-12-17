import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { generateItem } from '../items.ts';
import type { Vec2 } from '../math.ts';
import { directionOf, distance } from '../math.ts';
import { isWalkable, lineOfSight } from '../nav/grid.ts';
import { createRng } from '../rng.ts';
import { PORTAL, portalSpotAhead, stepChannel, useItem } from './portal.ts';
import type { ItemInstance, World, WorldEvent } from './types.ts';

const content: Content = loadContent();
const WILD: string = 'under_hall';
const PORTAL_BASE: string = 'folded_hour';
const DT: number = 1 / 60;
const FACINGS: number = 8;
const FAR: number = Math.max(...PORTAL.ahead);

function giveTear(world: World): number {
  const item: ItemInstance = must(generateItem(content, createRng(9100), 9100, 1, PORTAL_BASE, content.rarities[0]?.id ?? null), 'portal item');
  const index: number = world.player.inventory.indexOf(null);
  world.player.inventory[index] = item;
  return index;
}

function stagePositions(events: readonly WorldEvent[], stage: string): Vec2[] {
  return events.flatMap((event: WorldEvent): Vec2[] => (event.type === 'portal' && event.stage === stage ? [event.pos] : []));
}

void test('the portal stands ahead of the hero on open ground the hero can see, never under their feet', (): void => {
  for (let index: number = 0; index < FACINGS; index += 1) {
    const world: World = worldIn(content, WILD, 7);
    world.player.facing = (index / FACINGS) * Math.PI * 2;
    const from: Vec2 = { ...world.player.pos };
    const spot: Vec2 = portalSpotAhead(world);
    const away: number = distance(from, spot);
    assert.ok(away >= Math.min(...PORTAL.ahead) - 1e-6 && away <= FAR + 1e-6, `facing ${index}: ${away} m away`);
    assert.ok(isWalkable(world.grid, spot.x, spot.z));
    assert.ok(lineOfSight(world.grid, from, spot));
  }
});

void test('on open ground the portal stands straight along the hero facing', (): void => {
  const world: World = worldIn(content, WILD, 7);
  for (let index: number = 0; index < FACINGS; index += 1) {
    world.player.facing = (index / FACINGS) * Math.PI * 2;
    const facing: Vec2 = directionOf(world.player.facing);
    const straight: Vec2 = { x: world.player.pos.x + facing.x * FAR, z: world.player.pos.z + facing.z * FAR };
    if (!isWalkable(world.grid, straight.x, straight.z) || !lineOfSight(world.grid, world.player.pos, straight)) continue;
    const spot: Vec2 = portalSpotAhead(world);
    assert.ok(distance(spot, straight) < 1e-9);
    return;
  }
  assert.fail('no facing with open ground straight ahead');
});

void test('the same hero in the same place always gets the same spot', (): void => {
  const first: World = worldIn(content, WILD, 7);
  const second: World = worldIn(content, WILD, 7);
  first.player.facing = 1.1;
  second.player.facing = 1.1;
  assert.deepEqual(portalSpotAhead(first), portalSpotAhead(second));
});

void test('with no open ground around, the portal opens where the hero stands', (): void => {
  const world: World = worldIn(content, WILD, 7);
  world.grid = { ...world.grid, ground: new Uint8Array(world.grid.ground.length) };
  assert.deepEqual(portalSpotAhead(world), { x: world.player.pos.x, z: world.player.pos.z });
});

void test('the channel gathers at the spot the portal then opens on, even if the hero turns meanwhile', (): void => {
  const world: World = worldIn(content, WILD, 7);
  world.player.facing = 0.4;
  const chosen: Vec2 = portalSpotAhead(world);
  useItem(world, giveTear(world));
  world.player.facing = 2.9;
  for (let step: number = 0; step < 200; step += 1) {
    const intent = world.player.intent;
    if (intent.type !== 'portal_channel') break;
    stepChannel(world, intent, DT);
  }
  const opened: Vec2 = must(world.portal, 'portal').pos;
  assert.deepEqual(opened, chosen);
  assert.deepEqual(stagePositions(world.events, 'channel'), [chosen]);
  assert.deepEqual(stagePositions(world.events, 'opened'), [chosen]);
});
