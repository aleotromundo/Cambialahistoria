import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FriendsList } from '../backend/api.ts';
import { friendPresenceChanges } from './friends.ts';

void test('friendPresenceChanges returns empty on initial load or missing list', (): void => {
  const next: FriendsList = {
    friends: [{ name: 'Ash', here: true, online: true, zone: 'hideout' }],
    incoming: [],
    outgoing: [],
  };
  assert.deepEqual(friendPresenceChanges(null, next), []);
  assert.deepEqual(friendPresenceChanges(next, null), []);
});

void test('friendPresenceChanges detects online and offline transitions and ignores new or unchanged friends', (): void => {
  const prev: FriendsList = {
    friends: [
      { name: 'Ash', here: false, online: false, zone: null },
      { name: 'Bo', here: true, online: true, zone: 'hideout' },
      { name: 'Cy', here: false, online: true, zone: 'hall_of_time' },
    ],
    incoming: [],
    outgoing: [],
  };
  const next: FriendsList = {
    friends: [
      { name: 'Ash', here: false, online: true, zone: 'ashen_caves_1' },
      { name: 'bo', here: false, online: false, zone: null },
      { name: 'Cy', here: true, online: true, zone: 'hideout' },
      { name: 'NewFriend', here: true, online: true, zone: 'hideout' },
    ],
    incoming: [],
    outgoing: [],
  };
  assert.deepEqual(friendPresenceChanges(prev, next), [
    { name: 'Ash', online: true },
    { name: 'bo', online: false },
  ]);
});
