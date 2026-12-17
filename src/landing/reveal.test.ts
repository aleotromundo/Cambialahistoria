import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shouldArmReveal } from './reveal.ts';

void test('scroll reveal arms only below-the-fold sections and stays visible under reduced motion', (): void => {
  assert.equal(shouldArmReveal(120, 900, false), false);
  assert.equal(shouldArmReveal(850, 900, false), false);
  assert.equal(shouldArmReveal(920, 900, false), true);
  assert.equal(shouldArmReveal(1400, 900, true), false);
});
