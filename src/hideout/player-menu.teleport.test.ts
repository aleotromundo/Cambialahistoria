import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EntryId, MenuEntry, MenuFacts } from './player-menu.ts';
import { actionOf, menuEntries } from './player-menu.ts';

const BASE: MenuFacts = {
  friend: 'none',
  friendsAvailable: true,
  muted: false,
  blocked: false,
  blocksAvailable: true,
  reportAvailable: true,
  canMessage: true,
  canProfile: true,
  trade: 'ready',
  party: 'ready',
  teleport: 'ready',
  reported: false,
  busy: new Set<EntryId>(),
};

function teleportOf(facts: MenuFacts): MenuEntry {
  const found: MenuEntry | undefined = menuEntries(facts).find((entry: MenuEntry): boolean => entry.id === 'teleport');
  assert.ok(found !== undefined);
  return found;
}

void test('teleport menu entry is enabled only for unblocked friends when supported', (): void => {
  const stranger: MenuEntry = teleportOf(BASE);
  assert.equal(stranger.enabled, false);
  assert.equal(stranger.soon, false);
  assert.equal(actionOf(stranger, BASE), null);

  const friendFacts: MenuFacts = { ...BASE, friend: 'friends' };
  const friendEntry: MenuEntry = teleportOf(friendFacts);
  assert.equal(friendEntry.enabled, true);
  assert.deepEqual(actionOf(friendEntry, friendFacts), { type: 'teleport' });

  const blocked: MenuEntry = teleportOf({ ...friendFacts, blocked: true });
  assert.equal(blocked.enabled, false);

  const unsupported: MenuEntry = teleportOf({ ...friendFacts, teleport: 'unsupported' });
  assert.equal(unsupported.enabled, false);
  assert.equal(unsupported.soon, true);
});
