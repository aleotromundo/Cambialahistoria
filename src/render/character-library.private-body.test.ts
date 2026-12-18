import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wornOn } from './character-library.ts';

void test('a monster on its public body wears its clothes, and one on a private body wears none', (): void => {
  const wear: readonly string[] = ['still_tunic', 'great_helm'];
  assert.deepEqual(wornOn({}, wear), wear);
  assert.deepEqual(wornOn({ privateBody: false }, wear), wear);
  assert.deepEqual(wornOn({ privateBody: true }, wear), []);
});
