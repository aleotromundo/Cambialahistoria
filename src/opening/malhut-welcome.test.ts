import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enteredMalhut, MALHUT_WELCOME } from './malhut-welcome.ts';

void test('the Malhut welcome opens only when entering portal_world', (): void => {
  assert.equal(enteredMalhut('hideout', 'portal_world'), true);
  assert.equal(enteredMalhut('portal_world', 'hideout'), false);
  assert.equal(enteredMalhut('portal_world', 'portal_world'), false);
});

void test('the Malhut welcome contains the complete nine-line inscription', (): void => {
  const lines: readonly string[] = MALHUT_WELCOME.pages[0]?.lines ?? [];
  assert.equal(MALHUT_WELCOME.title, 'Maljut');
  assert.equal(lines.filter((line: string): boolean => line.length > 0).length, 9);
  assert.match(lines.at(-1) ?? '', /toda esperanza/);
});
