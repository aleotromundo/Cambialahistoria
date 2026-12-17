import assert from 'node:assert/strict';
import { test } from 'node:test';
import { offerFrame, readTradeItem } from './trade-protocol.ts';

const ITEM = { id: 'itm_a', base: 'rusted_blade', rarity: 'rare', level: 3, affixes: [] };

void test('a traded item keeps the unidentified mark only when it is true', (): void => {
  assert.deepEqual(readTradeItem({ ...ITEM, unidentified: true }), { ...ITEM, unidentified: true });
  assert.deepEqual(readTradeItem({ ...ITEM, unidentified: 'yes' }), ITEM);
});

void test('an offer names only the offered items it marks unidentified, and leaves the mark out when there are none', (): void => {
  assert.deepEqual(JSON.parse(offerFrame(['itm_a', 'itm_b'], 0, ['itm_b', 'itm_z'])), { type: 'trade_offer', items: ['itm_a', 'itm_b'], gold: 0, unidentified: ['itm_b'] });
  assert.deepEqual(JSON.parse(offerFrame(['itm_a'], 0, ['itm_z'])), { type: 'trade_offer', items: ['itm_a'], gold: 0 });
});
