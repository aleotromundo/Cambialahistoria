import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hideoutDropFrame, hideoutPickupFrame, readHideoutDropsFrame } from './drops-protocol.ts';

const ITEM: Readonly<Record<string, unknown>> = { id: 'itm_abc', base: 'rusted_blade', rarity: 'legendary', level: 5, affixes: [] };
const DROP: Readonly<Record<string, unknown>> = { id: 'drp_1', item: ITEM, x: 10.5, z: 12.25, fromX: 10, fromZ: 12, by: 'Ada', own: false, droppedAt: 1000, expiresAt: 2000 };

void test('hideout drops protocol builds rounded client frames and reads server frames', (): void => {
  assert.deepEqual(JSON.parse(hideoutDropFrame('itm_abc', 10.126, -3.444)), { type: 'hideout_drop', item: 'itm_abc', x: 10.13, z: -3.44 });
  assert.deepEqual(JSON.parse(hideoutPickupFrame('drp_1')), { type: 'hideout_pickup', id: 'drp_1' });

  const snapshot = readHideoutDropsFrame({ type: 'hideout_drops', drops: [DROP, { bad: true }] });
  assert.ok(snapshot !== null && snapshot.type === 'hideout_drops');
  assert.equal(snapshot.drops.length, 1);
  assert.equal(snapshot.drops[0]?.by, 'Ada');

  assert.equal(readHideoutDropsFrame({ type: 'hideout_dropped', drop: DROP })?.type, 'hideout_dropped');
  assert.deepEqual(readHideoutDropsFrame({ type: 'hideout_picked', id: 'drp_1', by: 'Bo' }), { type: 'hideout_picked', id: 'drp_1', by: 'Bo' });
  assert.deepEqual(readHideoutDropsFrame({ type: 'hideout_drop_gone', id: 'drp_1', reason: 'expired' }), { type: 'hideout_drop_gone', id: 'drp_1', reason: 'expired' });
  assert.equal(readHideoutDropsFrame({ type: 'hideout_drop_claimed', id: 'drp_1', item: ITEM, own: false })?.type, 'hideout_drop_claimed');
  assert.deepEqual(readHideoutDropsFrame({ type: 'hideout_drop_refused', reason: 'no_room' }), { type: 'hideout_drop_refused', reason: 'no_room' });
  assert.equal(readHideoutDropsFrame({ type: 'hideout_drop_refused', reason: 'unknown' }), null);
});
