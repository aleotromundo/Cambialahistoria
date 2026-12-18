import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoardRow, Leaderboard } from '../backend/api.ts';
import { shownKey } from './lobby-model.ts';

function row(marked: boolean): BoardRow {
  return { rank: 1, name: 'Grey Hawk', level: 60, damage: 0, life: 0, playedMs: 0, kills: 0, deaths: 0, furthest: 'The Landing', online: false, account: null, test: marked };
}

function board(top: readonly BoardRow[]): Leaderboard {
  return { by: 'level', top, you: null, online: 0, present: null, characters: top.length, levelUps: [] };
}

void test('a row becoming or leaving test play changes the shown key, so its tag is drawn', (): void => {
  assert.notEqual(shownKey(board([row(true)]), 10), shownKey(board([row(false)]), 10));
});
