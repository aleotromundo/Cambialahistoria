import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSaleOffer } from './sale-offer.ts';
import type { SaleOffer } from './sale-offer.ts';

void test('an offer toggles several items and tells watchers only when the selection changes', (): void => {
  const offer: SaleOffer = createSaleOffer();
  const heard: (readonly number[])[] = [];
  offer.watch((uids: readonly number[]): void => {
    heard.push(uids);
  });
  assert.deepEqual(offer.uids(), []);
  offer.toggle(7);
  offer.toggle(9);
  offer.toggle(7);
  offer.set([9, 9, 12]);
  offer.set([9, 12]);
  offer.clear();
  offer.clear();
  assert.deepEqual(offer.uids(), []);
  assert.deepEqual(heard, [[7], [7, 9], [9], [9, 12], []]);
});
