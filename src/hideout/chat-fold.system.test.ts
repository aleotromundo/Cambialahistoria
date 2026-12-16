import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatEntry } from './chat.ts';
import { chipText, freshLines, heard } from './chat-fold.ts';
import { isMutedEntry, isSystemEntry } from './chat-view.ts';

const SYSTEM_ENTRY: ChatEntry = {
  kind: 'line',
  key: 'line-7',
  line: {
    id: 7,
    from: null,
    name: 'The Lost Storm',
    text: 'Ada defeated Reeve, Keeper of the Ledger.',
    at: '2026-12-16T12:00:00.000Z',
    own: false,
    system: true,
  },
  own: false,
};

const PLAYER_ENTRY: ChatEntry = {
  kind: 'line',
  key: 'line-8',
  line: {
    id: 8,
    from: 'p1',
    name: 'The Lost Storm',
    text: 'hello',
    at: '2026-12-16T12:00:01.000Z',
    own: false,
  },
  own: false,
};

const muteAll = (): boolean => true;

void test('system announcements bypass mutes in folded chat and render bare announcement text in the chip', (): void => {
  assert.equal(isSystemEntry(SYSTEM_ENTRY), true);
  assert.equal(isSystemEntry(PLAYER_ENTRY), false);
  assert.equal(isMutedEntry(SYSTEM_ENTRY, muteAll), false);
  assert.equal(isMutedEntry(PLAYER_ENTRY, muteAll), true);
  assert.equal(heard(SYSTEM_ENTRY, muteAll), true);
  assert.equal(freshLines([SYSTEM_ENTRY], { backlog: false, counted: true }, muteAll), 1);
  assert.equal(chipText([SYSTEM_ENTRY], muteAll), 'Ada defeated Reeve, Keeper of the Ledger.');
  assert.equal(chipText([SYSTEM_ENTRY, PLAYER_ENTRY], muteAll), 'Ada defeated Reeve, Keeper of the Ledger.');
});
