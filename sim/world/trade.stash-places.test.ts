import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { generateItem } from '../items.ts';
import { createRng } from '../rng.ts';
import { stepWorld } from './step.ts';
import type { Station } from './trade.ts';
import { openStation, stationAt } from './trade.ts';
import type { ItemInstance, TradeAction, World, WorldEvent } from './types.ts';

const shipped: Content = loadContent();
const content: Content = { ...shipped, world: { ...shipped.world, start: shipped.world.town } };
const DT: number = 1 / 60;

function made(uid: number): ItemInstance {
  return must(generateItem(content, createRng(uid), uid, 3, 'stormsteel_sword', 'rare'), 'sword');
}

function atStash(seed: number): World {
  const world: World = worldIn(content, content.world.town, seed);
  const stations: Station[] = world.zone.props.flatMap((_: unknown, index: number): Station[] => {
    const station: Station | null = stationAt(world, index);
    return station?.service === 'stash' ? [station] : [];
  });
  const station: Station = must(stations[0], 'stash');
  world.player.pos = { x: station.placed.x + 1, z: station.placed.z };
  world.player.path = [];
  openStation(world, station);
  return world;
}

function trade(world: World, action: TradeAction): WorldEvent[] {
  return stepWorld(world, [{ type: 'trade', action }], DT);
}

function uidAt(list: readonly (ItemInstance | null)[], index: number): number | null {
  return list[index]?.uid ?? null;
}

function changed(events: readonly WorldEvent[]): boolean {
  return events.some((event: WorldEvent): boolean => event.type === 'character_changed');
}

void test('a stashed item can be moved to any stash slot and swaps with what lies there', (): void => {
  const world: World = atStash(31);
  world.stash[0] = made(1);
  world.stash[5] = made(2);
  assert.ok(changed(trade(world, { type: 'arrange_stash', from: 0, to: 40 })));
  assert.equal(world.stash[0], null);
  assert.equal(uidAt(world.stash, 40), 1);
  trade(world, { type: 'arrange_stash', from: 40, to: 5 });
  assert.equal(uidAt(world.stash, 5), 1);
  assert.equal(uidAt(world.stash, 40), 2);
});

void test('a pack item goes to the stash slot it is dropped on, and a stash item to the pack slot', (): void => {
  const world: World = atStash(32);
  world.player.inventory[3] = made(3);
  world.stash[12] = made(4);
  trade(world, { type: 'stash_at', inventoryIndex: 3, index: 20 });
  assert.equal(world.player.inventory[3], null);
  assert.equal(uidAt(world.stash, 20), 3);
  trade(world, { type: 'stash_at', inventoryIndex: 0, index: 21 });
  assert.equal(world.stash[21], null);
  trade(world, { type: 'unstash_at', index: 12, inventoryIndex: 7 });
  assert.equal(world.stash[12], null);
  assert.equal(uidAt(world.player.inventory, 7), 4);
  trade(world, { type: 'unstash_at', index: 20, inventoryIndex: 7 });
  assert.equal(uidAt(world.player.inventory, 7), 3);
  assert.equal(uidAt(world.stash, 20), 4);
});

void test('slot moves do nothing away from the stash', (): void => {
  const world: World = worldIn(content, content.world.town, 33);
  world.stash[0] = made(5);
  world.player.inventory[1] = made(6);
  assert.equal(changed(trade(world, { type: 'arrange_stash', from: 0, to: 9 })), false);
  trade(world, { type: 'stash_at', inventoryIndex: 1, index: 2 });
  trade(world, { type: 'unstash_at', index: 0, inventoryIndex: 4 });
  assert.equal(uidAt(world.stash, 0), 5);
  assert.equal(uidAt(world.player.inventory, 1), 6);
  assert.equal(world.stash[2], null);
});
