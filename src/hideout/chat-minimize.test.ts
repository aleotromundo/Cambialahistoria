import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatEntry } from './chat.ts';
import { FOLDED, foldStep, freshLines } from './chat-fold.ts';
import { readMinimized, SHOWN, shownUnread, storedMinimized } from './chat-minimize.ts';

void test('the desktop chat starts shown unless the player minimized it last time', (): void => {
  assert.deepEqual(readMinimized(null), SHOWN);
  assert.deepEqual(readMinimized('0'), SHOWN);
  assert.deepEqual(readMinimized('junk'), SHOWN);
  assert.deepEqual(readMinimized('1'), FOLDED);
});

void test('the choice is stored as the player left it and reads back the same', (): void => {
  assert.equal(storedMinimized(SHOWN), '0');
  assert.equal(storedMinimized(FOLDED), '1');
  assert.deepEqual(readMinimized(storedMinimized(foldStep(SHOWN, { kind: 'fold' }))), FOLDED);
  assert.deepEqual(readMinimized(storedMinimized(foldStep(FOLDED, { kind: 'unfold' }))), SHOWN);
});

void test('the chip counts the fold that is on screen: the dock on a phone, the minimized panel on desktop', (): void => {
  const dock = foldStep(FOLDED, { kind: 'heard', lines: 2 });
  const desk = foldStep(FOLDED, { kind: 'heard', lines: 5 });
  assert.equal(shownUnread(true, dock, desk), 2);
  assert.equal(shownUnread(false, dock, desk), 5);
});

void test('a minimized desktop panel counts the lines it hides, and a shown one reads them at once', (): void => {
  const said: readonly ChatEntry[] = [{ kind: 'line', key: 'line-1', line: { id: 1, from: null, name: 'Ash', text: 'hi', at: null, own: false }, own: false }];
  const lines: number = freshLines(said, { backlog: false, counted: true }, (): boolean => false);
  assert.equal(foldStep(FOLDED, { kind: 'heard', lines }).unread, 1);
  assert.equal(foldStep(SHOWN, { kind: 'heard', lines }), SHOWN);
});
