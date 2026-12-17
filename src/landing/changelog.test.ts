import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REVEAL, revealStart, revealStep } from './changelog.ts';

void test('the latest update rises in only when it starts below the fold and motion is allowed', (): void => {
  assert.equal(revealStart(1400, 900, false), 'armed');
  assert.equal(revealStart(400, 900, false), 'shown');
  assert.equal(revealStart(1400, 900, true), 'shown');
});

void test('the stagger stops growing after a few lines so a long entry is not slow to show', (): void => {
  assert.equal(revealStep(0), 0);
  assert.equal(revealStep(3), 3);
  assert.equal(revealStep(40), REVEAL.maxSteps);
});
