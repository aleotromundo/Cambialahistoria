import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must } from '../test/support.ts';
import { loadContent } from './content/content.ts';
import type { Content } from './content/types.ts';
import { generateItem } from './items.ts';
import { createRng } from './rng.ts';
import type { ItemList } from './stacks.ts';
import { countOf, placeAt, withCount } from './stacks.ts';
import type { ItemInstance } from './world/types.ts';

const content: Content = loadContent();
const THREAD: string = 'folded_hour';
const SIZE: number = must(content.itemBases.get(THREAD), THREAD).stack;

function thread(uid: number, count: number = 1): ItemInstance {
  return withCount(must(generateItem(content, createRng(uid), uid, 1, THREAD, 'common'), THREAD), count);
}

function blade(uid: number): ItemInstance {
  return must(generateItem(content, createRng(uid), uid, 1, 'rusted_blade', 'common'), 'blade');
}

function uids(list: ItemList): (number | null)[] {
  return list.map((item: ItemInstance | null): number | null => item?.uid ?? null);
}

void test('an item placed on an empty slot of the same list lands exactly there', (): void => {
  const list: ItemList = [blade(1), null, null, null];
  assert.equal(placeAt(content, list, 0, list, 3), true);
  assert.deepEqual(uids(list), [null, null, null, 1]);
});

void test('an item placed on a taken slot swaps with what lies there, within a list or across two', (): void => {
  const list: ItemList = [blade(1), blade(2)];
  assert.equal(placeAt(content, list, 0, list, 1), true);
  assert.deepEqual(uids(list), [2, 1]);
  const bag: ItemList = [blade(3), null];
  const stash: ItemList = [null, null, blade(4)];
  assert.equal(placeAt(content, bag, 0, stash, 2), true);
  assert.deepEqual(uids(bag), [4, null]);
  assert.deepEqual(uids(stash), [null, null, 3]);
});

void test('a stack placed on a like stack merges up to its size and leaves the rest where it was', (): void => {
  const bag: ItemList = [thread(1, 8)];
  const stash: ItemList = [null, thread(2, 15)];
  assert.equal(placeAt(content, bag, 0, stash, 1), true);
  assert.equal(countOf(must(stash[1], 'merged')), SIZE);
  assert.equal(countOf(must(bag[0], 'rest')), 3);
  assert.equal(placeAt(content, bag, 0, stash, 1), true);
  assert.equal(bag[0]?.uid, 2);
  assert.equal(stash[1]?.uid, 1);
});

void test('placing nothing, onto its own slot or past the end changes nothing', (): void => {
  const list: ItemList = [blade(1), null];
  assert.equal(placeAt(content, list, 1, list, 0), false);
  assert.equal(placeAt(content, list, 0, list, 0), false);
  assert.equal(placeAt(content, list, 0, list, 2), false);
  assert.equal(placeAt(content, list, 0, list, -1), false);
  assert.deepEqual(uids(list), [1, null]);
});
