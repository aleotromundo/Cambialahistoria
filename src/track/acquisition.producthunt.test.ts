import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acquisitionSource } from './acquisition.ts';

void test('a Product Hunt link is counted as its own campaign', (): void => {
  assert.equal(acquisitionSource('?utm_source=producthunt'), 'producthunt');
  assert.equal(acquisitionSource('?utm_source=ProductHunt&utm_medium=launch'), 'producthunt');
});
