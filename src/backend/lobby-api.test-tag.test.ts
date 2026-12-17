import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Leaderboard } from './api.ts';
import { readLeaderboard } from './lobby-api.ts';

const ROW: Readonly<Record<string, unknown>> = { rank: 1, name: 'Grey Hawk', level: 60, furthest: 'The Landing', online: false, account: null };

function board(top: readonly Readonly<Record<string, unknown>>[]): Leaderboard | null {
  return readLeaderboard({ by: 'level', top, you: null, online: 0, characters: top.length, levelUps: [] });
}

void test('a row the server marks as test play reads as a test character', (): void => {
  assert.deepEqual(board([{ ...ROW, test: true }])?.top.map((row): boolean => row.test), [true]);
});

void test('a row from an older server, or with anything but true, reads as a real character', (): void => {
  assert.deepEqual(board([ROW, { ...ROW, name: 'Grey Wren', test: 'yes' }])?.top.map((row): boolean => row.test), [false, false]);
});
