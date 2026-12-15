import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUnidentified } from '../../sim/identify.ts';
import { createShownItems } from './auction-model.ts';

void test('a listed item the house marks unidentified is shown unidentified, and an identified one is not', (): void => {
  const items = createShownItems();
  const roll = { id: 'itm_AAAAAAAAAAAAAAAAAAAAAA', base: 'rusted_blade', rarity: 'rare', level: 3, affixes: [] };
  assert.equal(isUnidentified(items.shown({ ...roll, unidentified: true })), true);
  assert.equal('unidentified' in items.shown({ ...roll, id: 'itm_BBBBBBBBBBBBBBBBBBBBBB' }), false);
});
