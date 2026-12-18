import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { isUnidentified } from '../identify.ts';
import type { LedgerItem, PurseEntry } from './ledger.ts';
import { applyPurse, listable } from './purse.ts';
import type { ItemInstance, RolledAffix, World } from './types.ts';

const content: Content = loadContent();
const LEDGER: string = 'itm_VVVVVVVVVVVVVVVVVVVVVV';
const AFFIX: RolledAffix = { affix: must([...content.affixes.keys()][0], 'an affix'), value: 3 };

function worldAt(seed: number): World {
  const world: World = worldIn(content, content.world.town, seed);
  world.player.inventory = world.player.inventory.map((): ItemInstance | null => null);
  world.stash = world.stash.map((): ItemInstance | null => null);
  world.player.gold = 100;
  world.events = [];
  return world;
}

function veiled(uid: number): ItemInstance {
  return { uid, base: 'rusted_blade', rarity: 'rare', level: 6, affixes: [AFFIX], ledger: LEDGER, unidentified: true };
}

function rolled(unidentified: boolean): LedgerItem {
  const item: LedgerItem = { id: LEDGER, base: 'rusted_blade', rarity: 'rare', level: 6, affixes: [AFFIX] };
  return unidentified ? { ...item, unidentified: true } : item;
}

function bagged(world: World): ItemInstance | null {
  return world.player.inventory.find((item: ItemInstance | null): boolean => item !== null && item.ledger === LEDGER) ?? null;
}

void test('an unidentified item is listable only where the house takes unidentified items, and says it is unidentified', (): void => {
  const world: World = worldAt(31);
  world.stash[1] = veiled(931);
  assert.deepEqual(listable(world, { place: 'stash', index: 1 }, false), { kind: 'refused', reason: 'unidentified' });
  assert.deepEqual(listable(world, { place: 'stash', index: 1 }, true), { kind: 'ok', ledger: LEDGER, item: world.stash[1], unidentified: true });
});

void test('an unidentified item listed and then cancelled comes back still unidentified with its rolls', (): void => {
  const world: World = worldAt(32);
  world.player.inventory[0] = veiled(932);
  const out: PurseEntry = { id: 4, kind: 'list', gold: 0, item: rolled(true), direction: 'out' };
  const back: PurseEntry = { id: 5, kind: 'cancel', gold: 0, item: rolled(true), direction: 'in' };
  assert.equal(applyPurse(world, [out]), true);
  assert.equal(bagged(world), null);
  assert.equal(applyPurse(world, [back]), true);
  const returned: ItemInstance = must(bagged(world), 'the returned item');
  assert.equal(isUnidentified(returned), true);
  assert.deepEqual(returned.affixes, [AFFIX]);
});

void test('a bought unidentified item arrives unidentified with its real rolls, and an identified one arrives identified', (): void => {
  const hidden: World = worldAt(33);
  applyPurse(hidden, [{ id: 6, kind: 'buy', gold: -40, item: rolled(true), direction: 'in' }]);
  const bought: ItemInstance = must(bagged(hidden), 'the bought item');
  assert.equal(isUnidentified(bought), true);
  assert.deepEqual(bought.affixes, [AFFIX]);
  const plain: World = worldAt(34);
  applyPurse(plain, [{ id: 6, kind: 'buy', gold: -40, item: rolled(false), direction: 'in' }]);
  assert.equal('unidentified' in must(bagged(plain), 'the bought item'), false);
});
