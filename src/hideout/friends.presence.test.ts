import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FriendsList } from '../backend/api.ts';
import { friendRows, friendsSummary } from './friends.ts';

void test('friends sort hideout first, then online in other zones, then offline, and summarize online counts', (): void => {
  const list: FriendsList = {
    friends: [
      { name: 'Off', here: false, online: false, zone: null },
      { name: 'Roam', here: false, online: true, zone: 'ashen_caves_2' },
      { name: 'Here', here: true, online: true, zone: 'hideout' },
    ],
    incoming: ['Ask'],
    outgoing: [],
  };
  const rows = friendRows(list);
  assert.deepEqual(
    rows.map((row): string => `${row.key}:${row.online ? 'on' : 'off'}:${row.zone ?? '-'}`),
    ['incoming:ask:off:-', 'friend:here:on:hideout', 'friend:roam:on:ashen_caves_2', 'friend:off:off:-'],
  );
  assert.equal(friendsSummary(list), '2 online · 1 request');
  assert.equal(friendsSummary({ ...list, incoming: [] }), '2 online');
});
