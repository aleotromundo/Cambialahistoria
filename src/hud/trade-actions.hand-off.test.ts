import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../../sim/content/content.ts';
import type { Content } from '../../sim/content/types.ts';
import { generateItem } from '../../sim/items.ts';
import { createRng } from '../../sim/rng.ts';
import type { ItemInstance, World } from '../../sim/world/types.ts';
import { handOff, readReceiver, readSlot } from './trade-actions.ts';

const content: Content = loadContent();

function packWith(item: ItemInstance, index: number): World {
  const world: World = worldIn(content, content.world.start, 2);
  world.player.inventory[index] = item;
  return world;
}

function sword(uid: number): ItemInstance {
  return { ...must(generateItem(content, createRng(uid), uid, 2, 'stormsteel_sword', 'magic'), 'item'), uid };
}

void test('a pack item dragged onto the open auction window is picked to sell, not dropped', (): void => {
  const world: World = packWith({ ...sword(5001), ledger: 'itm_AAAAAAAAAAAAAAAAAAAAAA' }, 3);
  world.service = { kind: 'auction', owner: 'any', anchor: { x: 0, z: 0 } };
  assert.deepEqual(handOff(world, 3, 'auction', null), { kind: 'pick' });
  assert.equal(handOff(world, 3, 'stash', null), null);
});

void test('a pack item dragged onto the open stash window goes into the stash', (): void => {
  const world: World = packWith(sword(5002), 5);
  world.service = { kind: 'stash', owner: 'any', anchor: { x: 0, z: 0 } };
  assert.deepEqual(handOff(world, 5, 'stash', null), { kind: 'send', command: { type: 'trade', action: { type: 'stash', inventoryIndex: 5 } } });
  assert.equal(handOff(world, 5, 'auction', null), null);
  assert.deepEqual(handOff(world, 5, 'stash', 40), { kind: 'send', command: { type: 'trade', action: { type: 'stash_at', inventoryIndex: 5, index: 40 } } });
});

void test('with no window open to take it, or an empty slot, nothing is handed over', (): void => {
  const world: World = packWith(sword(5003), 0);
  assert.equal(handOff(world, 0, 'auction', null), null);
  assert.equal(handOff(world, 0, 'stash', null), null);
  world.service = { kind: 'auction', owner: 'any', anchor: { x: 0, z: 0 } };
  assert.equal(handOff(world, 1, 'auction', null), null);
});

void test('only the known receiver names are read from a panel', (): void => {
  assert.equal(readReceiver('auction'), 'auction');
  assert.equal(readReceiver('stash'), 'stash');
  assert.equal(readReceiver('vendor'), null);
  assert.equal(readReceiver(undefined), null);
});

void test('a slot number is read from a cell only when it is a whole number from zero up', (): void => {
  assert.equal(readSlot('0'), 0);
  assert.equal(readSlot('41'), 41);
  assert.equal(readSlot(''), null);
  assert.equal(readSlot('-1'), null);
  assert.equal(readSlot('2.5'), null);
  assert.equal(readSlot(undefined), null);
});
