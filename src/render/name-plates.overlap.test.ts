import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearPlates } from './name-plates.ts';
import type { PlateBox } from './name-plates.ts';

function byNumber(a: number, b: number): number {
  return a - b;
}

function box(id: number, major: boolean, x: number, y: number): PlateBox {
  return { id, major, x, y, width: 60, height: 12 };
}

void test('plates apart from each other all show', (): void => {
  assert.deepEqual([...clearPlates([box(1, false, 0, 0), box(2, false, 100, 0), box(3, false, 0, 40)])].toSorted(byNumber), [1, 2, 3]);
});

void test('a member name that would cover another hides behind the older one', (): void => {
  assert.deepEqual([...clearPlates([box(5, false, 20, 4), box(3, false, 0, 0)])], [3]);
});

void test('a leader or boss name always wins over a member name it touches', (): void => {
  assert.deepEqual([...clearPlates([box(1, false, 0, 0), box(9, true, 10, 6)])], [9]);
});

void test('the choice does not depend on the order the plates arrive in', (): void => {
  const plates: readonly PlateBox[] = [box(4, false, 0, 0), box(2, false, 30, 5), box(7, true, 200, 0), box(6, false, 210, 8)];
  assert.deepEqual([...clearPlates(plates)].toSorted(byNumber), [...clearPlates(plates.toReversed())].toSorted(byNumber));
});
