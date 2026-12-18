import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { generateItem } from '../items.ts';
import { createRng } from '../rng.ts';
import { sellPrice } from './trade.ts';
import { stepWorld } from './step.ts';
import type { ItemInstance, NpcState, TradeAction, World } from './types.ts';
import { meetNpc } from './trade.ts';

const shipped: Content = loadContent();
const content: Content = { ...shipped, world: { ...shipped.world, start: shipped.world.town } };
const DT: number = 1 / 60;

function item(uid: number): ItemInstance {
  return must(generateItem(content, createRng(uid), uid, 3, 'stormsteel_sword', 'magic'), 'sword');
}

function sell(world: World, inventoryIndices: readonly number[]): void {
  const action: TradeAction = { type: 'sell_many', inventoryIndices };
  stepWorld(world, [{ type: 'trade', action }], DT);
}

void test('selling several items validates every index before making any change', (): void => {
  const world: World = worldIn(content, content.world.town, 73);
  const npc: NpcState = must(world.npcs.find((entry: NpcState): boolean => entry.def.service === 'vendor'), 'vendor');
  for (const talk of npc.def.talks) if (talk.once) world.player.heard.push(talk.id);
  world.player.pos = { x: npc.pos.x + 1, z: npc.pos.z };
  world.player.path = [];
  meetNpc(world, npc);
  assert.equal(world.service?.kind, 'vendor');
  world.events = [];
  const first: ItemInstance = item(7300);
  const second: ItemInstance = item(7301);
  const story: ItemInstance = { uid: 7302, base: 'worn_journal', rarity: 'common', level: 1, affixes: [], ledger: null };
  world.player.inventory[0] = first;
  world.player.inventory[1] = second;
  world.player.inventory[2] = story;
  world.player.gold = 17;
  const before: (ItemInstance | null)[] = [...world.player.inventory];

  for (const indices of [[0, 0], [0, -1], [0, 99], [0, 2], [0, Number.MAX_SAFE_INTEGER]]) {
    sell(world, indices);
    assert.deepEqual(world.player.inventory, before);
    assert.equal(world.player.gold, 17);
    assert.deepEqual(world.vendors[npc.def.id]?.buyback, []);
    assert.equal(world.events.some((event): boolean => event.type === 'character_changed'), false);
  }

  sell(world, [0, 1]);
  assert.equal(world.player.inventory[0], null);
  assert.equal(world.player.inventory[1], null);
  assert.equal(world.player.inventory[2], story);
  assert.equal(world.player.gold, 17 + sellPrice(content, first) + sellPrice(content, second));
  assert.deepEqual(world.vendors[npc.def.id]?.buyback, [first, second]);
  assert.equal(world.events.some((event): boolean => event.type === 'character_changed'), true);
});
