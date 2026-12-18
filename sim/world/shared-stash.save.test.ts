import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { generateItem } from '../items.ts';
import { createRng } from '../rng.ts';
import { toSave } from '../save.ts';
import type { SaveData } from '../save.ts';
import { createWorld } from './create.ts';
import { shelvedSave } from './shared-stash.ts';
import type { ItemInstance } from './types.ts';

const content: Content = loadContent();

function gear(uid: number): ItemInstance {
  const base: string | undefined = [...content.itemBases.values()].find((candidate): boolean => candidate.slot !== null)?.id;
  const rarity: string | undefined = content.rarities[0]?.id;
  assert.ok(base !== undefined && rarity !== undefined);
  const item: ItemInstance | null = generateItem(content, createRng(uid), uid, 1, base, rarity);
  assert.ok(item !== null);
  return item;
}

function heldUids(save: SaveData): readonly number[] {
  const placed: readonly (ItemInstance | null)[] = [...Object.values(save.equipped), ...save.inventory, ...save.satchel, ...save.stash, ...save.spilled];
  return placed.flatMap((item: ItemInstance | null): number[] => (item === null ? [] : [item.uid]));
}

void test('a stash laid into a save fills the stash grid, numbers its items past every item the save holds and keeps the rest beside the character', (): void => {
  const save: SaveData = toSave(createWorld(content, { seed: 1, save: null }));
  const size: number = content.trade.stashSize;
  const items: readonly (ItemInstance | null)[] = [gear(1), null, ...Array.from({ length: size }, (_: unknown, index: number): ItemInstance => gear(index + 2))];
  const laid: SaveData = shelvedSave(content, save, items);
  assert.equal(laid.stash.length, size);
  assert.equal(laid.stash[1], null);
  assert.equal(laid.stash.filter((item: ItemInstance | null): boolean => item !== null).length, size - 1);
  assert.equal(laid.spilled.length, save.spilled.length + 2);
  const added: readonly number[] = [...laid.stash, ...laid.spilled.slice(save.spilled.length)].flatMap((item: ItemInstance | null): number[] => (item === null ? [] : [item.uid]));
  assert.ok(added.every((uid: number): boolean => uid >= save.nextItemUid && uid < laid.nextItemUid));
  assert.equal(new Set(heldUids(laid)).size, heldUids(laid).length);
  assert.equal(laid.nextItemUid, save.nextItemUid + size + 1);
});
