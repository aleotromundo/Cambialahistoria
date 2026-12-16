import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatLine } from '../backend/live-protocol.ts';
import { bodyText, copyLine, copyPlan, joinRows, keepsCopyChord } from './chat-select.ts';

function line(name: string, text: string, extra: Partial<ChatLine> = {}): ChatLine {
  return { id: 1, from: null, name, text, at: null, own: false, ...extra };
}

void test('a selection inside one message copies as the browser cut it, anything wider copies whole rows', (): void => {
  assert.equal(copyPlan(0, false), 'none');
  assert.equal(copyPlan(1, true), 'part');
  assert.equal(copyPlan(1, false), 'rows');
  assert.equal(copyPlan(3, true), 'rows');
});

void test('a General line copies as name and text, with who it was addressed to', (): void => {
  assert.equal(copyLine({ kind: 'line', key: 'a', line: line('Ash', 'well met'), own: false }), 'Ash: well met');
  assert.equal(copyLine({ kind: 'line', key: 'a', line: line('Wayfarer', 'hello', { to: 'Ash' }), own: false }), 'Wayfarer → Ash: hello');
  assert.equal(copyLine({ kind: 'line', key: 'a', line: line('The Lost Storm', 'Ash defeated Reeve.', { system: true }), own: false }), 'Ash defeated Reeve.');
});

void test('whispers, party lines and notes keep their place in the copy', (): void => {
  assert.equal(copyLine({ kind: 'whisper', key: 'w', line: line('Ash', 'psst'), dir: 'from', with: 'Ash' }), 'From Ash: psst');
  assert.equal(copyLine({ kind: 'whisper', key: 'w', line: line('Me', 'hi'), dir: 'to', with: 'Wren' }), 'To Wren: hi');
  assert.equal(copyLine({ kind: 'party', key: 'p', line: line('Bo', 'pull'), own: false }), 'Party · Bo: pull');
  assert.equal(copyLine({ kind: 'note', key: 'n', text: 'Not connected.', note: 'plain' }), 'Not connected.');
});

void test('an item link copies as its bracketed name, and the invite adds its address', (): void => {
  assert.equal(bodyText('look [Iron Blade] here', '[Iron Blade]'), 'look [Iron Blade] here');
  assert.equal(bodyText('look', '[Iron Blade]'), 'look [Iron Blade]');
  assert.equal(bodyText('look', null), 'look');
  assert.equal(copyLine({ kind: 'line', key: 'a', line: line('Ash', 'selling'), own: false }, '[Iron Blade]'), 'Ash: selling [Iron Blade]');
  assert.equal(copyLine({ kind: 'line', key: 'a', line: line('Ash', '!discord'), own: false }, null, 'https://discord.gg/abc'), 'Ash: !discord https://discord.gg/abc');
});

void test('rows join one per line and skip rows with nothing to copy', (): void => {
  assert.equal(joinRows(['TODAY', null, 'Ash: hi', '', 'Bo: yo']), 'TODAY\nAsh: hi\nBo: yo');
  assert.equal(joinRows([]), '');
});

void test('Ctrl or Cmd with C is kept from the game only while chat text is selected', (): void => {
  assert.equal(keepsCopyChord({ code: 'KeyC', ctrl: true, meta: false, selected: true }), true);
  assert.equal(keepsCopyChord({ code: 'KeyC', ctrl: false, meta: true, selected: true }), true);
  assert.equal(keepsCopyChord({ code: 'KeyC', ctrl: true, meta: false, selected: false }), false);
  assert.equal(keepsCopyChord({ code: 'KeyC', ctrl: false, meta: false, selected: true }), false);
  assert.equal(keepsCopyChord({ code: 'KeyV', ctrl: true, meta: false, selected: true }), false);
});
