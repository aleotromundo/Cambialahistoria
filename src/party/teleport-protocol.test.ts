import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTeleportFrame, teleportAnswerFrame, teleportAskFrame, teleportCancelFrame } from './teleport-protocol.ts';

void test('teleport protocol builds client frames and reads server frames strictly', (): void => {
  assert.deepEqual(JSON.parse(teleportAskFrame('Bo Reed')), { type: 'teleport_ask', to: 'Bo Reed' });
  assert.deepEqual(JSON.parse(teleportAnswerFrame(5, true)), { type: 'teleport_answer', id: 5, accept: true });
  assert.deepEqual(JSON.parse(teleportCancelFrame()), { type: 'teleport_cancel' });

  const stamp: string = '2026-11-14T10:00:00.000Z';
  assert.deepEqual(readTeleportFrame({ type: 'teleport_asked', id: 3, from: 'Ada', level: 8, zone: 'hideout', expiresAt: stamp }), {
    type: 'teleport_asked',
    id: 3,
    from: 'Ada',
    level: 8,
    zone: 'hideout',
    expiresAt: Date.parse(stamp),
  });
  assert.deepEqual(readTeleportFrame({ type: 'teleport_note', kind: 'accepted', name: 'Bo' }), { type: 'teleport_note', kind: 'accepted', name: 'Bo' });
  assert.deepEqual(readTeleportFrame({ type: 'teleport_refused', reason: 'not_friends', name: 'Cy' }), { type: 'teleport_refused', reason: 'not_friends', name: 'Cy' });
  assert.deepEqual(readTeleportFrame({ type: 'teleport_go', mode: 'hideout', zone: 'hideout', x: 12.5, z: 8, name: 'Bo' }), { type: 'teleport_go', mode: 'hideout', zone: 'hideout', x: 12.5, z: 8, name: 'Bo' });
  assert.deepEqual(readTeleportFrame({ type: 'teleport_go', mode: 'copy_join', zone: 'ashen_caves_1', name: 'Bo' }), { type: 'teleport_go', mode: 'copy_join', zone: 'ashen_caves_1', name: 'Bo' });

  assert.equal(readTeleportFrame({ type: 'teleport_asked', id: -1, from: 'Ada', expiresAt: stamp }), null);
  assert.equal(readTeleportFrame({ type: 'teleport_go', mode: 'hideout', zone: 'hideout', name: 'Bo' }), null);
  assert.equal(readTeleportFrame({ type: 'teleport_refused', reason: 'bogus', name: null }), null);
});
