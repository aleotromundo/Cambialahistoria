import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arena } from '../../test/arena-support.ts';
import { must } from '../../test/support.ts';
import type { Content, ItemBaseDef } from '../content/types.ts';
import { generateItem, rarityOf } from '../items.ts';
import { createRng } from '../rng.ts';
import { giveTickets, takeClaims } from './ledger.ts';
import type { ItemSource } from './ledger.ts';
import { firstDropBases, rollDrop } from './loot.ts';
import type { ItemInstance, World } from './types.ts';

const MONSTER: ItemSource = { kind: 'monster', monster: 'unfinished_brute', zone: 'hall_of_time' };

function rank(content: Content, rarity: string): number {
  return content.rarities.findIndex((candidate): boolean => candidate.id === rarity);
}

function fresh(seed: number, withTicket: boolean = true): World {
  const world: World = arena(seed);
  world.ledger.waiting = [];
  delete world.player.flags[world.content.player.firstDrop.flag];
  if (withTicket) giveTickets(world, [{ id: 1, seed: seed * 7919 }]);
  return world;
}

void test('the first drop of a new character fills an empty slot with a base he does not hold, at magic or better', (): void => {
  for (let seed: number = 1; seed <= 40; seed += 1) {
    const world: World = fresh(seed);
    const candidates: readonly string[] = firstDropBases(world.content, world.player, 1).map((base: ItemBaseDef): string => base.id);
    assert.ok(candidates.length > 0);
    const item: ItemInstance = must(rollDrop(world, 1, null, MONSTER), 'first drop');
    assert.ok(candidates.includes(item.base), item.base);
    const base: ItemBaseDef = must(world.content.itemBases.get(item.base), item.base);
    assert.equal(world.player.equipped[must(base.slot, 'slot')], null);
    assert.ok(rank(world.content, item.rarity) >= rank(world.content, world.content.player.firstDrop.rarity), item.rarity);
    assert.equal(rarityOf(world.content, item).powers, false);
    assert.equal(world.player.flags[world.content.player.firstDrop.flag], 'yes');
  }
});

void test('the first drop never repeats what the hero wears or carries', (): void => {
  const world: World = fresh(3);
  const held: Set<string> = new Set<string>();
  for (const item of Object.values(world.player.equipped)) if (item !== null) held.add(item.base);
  assert.ok(held.has('rusted_blade'));
  for (const base of firstDropBases(world.content, world.player, 1)) assert.ok(!held.has(base.id), base.id);
});

void test('a first drop asked for at a higher rarity keeps it', (): void => {
  const world: World = fresh(5);
  assert.equal(must(rollDrop(world, 1, 'rare', MONSTER), 'rare drop').rarity, 'rare');
});

void test('a floored drop is never taken for the first drop: it rolls at its floor or better and can be legendary', (): void => {
  const rarities: Set<string> = new Set<string>();
  for (let seed: number = 1; seed <= 100; seed += 1) {
    const world: World = fresh(seed);
    const item: ItemInstance = must(rollDrop(world, 20, null, MONSTER, 'rare'), 'floored drop');
    assert.ok(rank(world.content, item.rarity) >= rank(world.content, 'rare'), item.rarity);
    assert.equal(world.player.flags[world.content.player.firstDrop.flag], 'yes');
    rarities.add(item.rarity);
  }
  assert.ok(rarities.has('stormtouched'), [...rarities].join(', '));
});

void test('after the first drop every roll is the ordinary one, common rarity and filled slots included', (): void => {
  const world: World = fresh(7);
  must(rollDrop(world, 4, null, MONSTER), 'first');
  const later: ItemInstance[] = Array.from({ length: 200 }, (): ItemInstance => must(rollDrop(world, 4, null, MONSTER), 'later'));
  assert.ok(later.some((item: ItemInstance): boolean => item.rarity === 'common'));
  assert.ok(later.some((item: ItemInstance): boolean => world.player.equipped[must(must(world.content.itemBases.get(item.base), item.base).slot, 'slot')] !== null));
  assert.equal(new Set<number>(later.map((item: ItemInstance): number => item.uid)).size, later.length);
});

void test('with every slot filled the first drop falls back to an ordinary roll', (): void => {
  const world: World = fresh(9);
  for (const base of world.content.itemBases.values()) {
    if (base.slot === null || world.player.equipped[base.slot] !== null) continue;
    world.player.equipped[base.slot] = must(generateItem(world.content, createRng(1), 900, 1, base.id, null), base.id);
  }
  assert.deepEqual(firstDropBases(world.content, world.player, 1), []);
  assert.notEqual(rollDrop(world, 1, null, MONSTER), null);
  assert.equal(world.player.flags[world.content.player.firstDrop.flag], 'yes');
});

void test('the first drop needs a ticket: without one an ordinary drop rolls and leaves the flag unset until a ticket arrives', (): void => {
  const world: World = fresh(5, false);
  must(rollDrop(world, 2, null, MONSTER), 'ordinary before ticket');
  assert.equal(world.player.flags[world.content.player.firstDrop.flag], undefined);
  assert.deepEqual(takeClaims(world), []);
  giveTickets(world, [{ id: 1, seed: 11 }, { id: 2, seed: 22 }]);
  const first: ItemInstance = must(rollDrop(world, 2, null, MONSTER), 'first');
  assert.equal(world.player.flags[world.content.player.firstDrop.flag], 'yes');
  assert.deepEqual(world.ledger.tickets, [{ id: 2, seed: 22 }]);
  assert.deepEqual(takeClaims(world), [{ uid: first.uid, ticket: 1, source: { kind: 'first', base: first.base, from: MONSTER }, level: 2, boost: 1 }]);
  const later: ItemInstance = must(rollDrop(world, 2, null, MONSTER), 'later');
  assert.deepEqual(world.ledger.tickets, []);
  assert.deepEqual(takeClaims(world), [{ uid: later.uid, ticket: 2, source: MONSTER, level: 2, boost: 1 }]);
});
