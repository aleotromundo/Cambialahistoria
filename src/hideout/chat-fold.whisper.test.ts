import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatLine } from '../backend/live-protocol.ts';
import type { ChatEntry } from './chat.ts';
import { freshWhispers } from './chat-fold.ts';

function line(id: number, name: string, text: string): ChatLine {
  return { id, from: null, name, text, at: null, own: null };
}

function muteDan(name: string): boolean {
  return name === 'Dan';
}

void test('freshWhispers counts only incoming unmuted whispers while docked and outside backlog', (): void => {
  const entries: readonly ChatEntry[] = [
    { kind: 'line', key: 'line-1', line: line(1, 'Ash', 'hello'), own: false },
    { kind: 'party', key: 'party-2', line: line(2, 'Bo', 'go'), own: false },
    { kind: 'whisper', key: 'w-3', line: line(3, 'Cy', 'psst'), dir: 'from', with: 'Cy' },
    { kind: 'whisper', key: 'w-4', line: line(4, 'Me', 'hi'), dir: 'to', with: 'Cy' },
    { kind: 'whisper', key: 'w-5', line: line(5, 'Dan', 'hey'), dir: 'from', with: 'Dan' },
  ];
  assert.equal(freshWhispers(entries, { backlog: false, counted: true }, (): boolean => false), 2);
  assert.equal(freshWhispers(entries, { backlog: false, counted: true }, muteDan), 1);
  assert.equal(freshWhispers(entries, { backlog: true, counted: true }, (): boolean => false), 0);
  assert.equal(freshWhispers(entries, { backlog: false, counted: false }, (): boolean => false), 0);
});
