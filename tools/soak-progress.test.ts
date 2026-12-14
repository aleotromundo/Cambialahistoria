import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SoakProgress } from './soak-progress.ts';
import { slowestLine, SOAK_PROGRESS, stallOf, standAt, startProgress } from './soak-progress.ts';

const STALL: number = SOAK_PROGRESS.stallMs;

void test('a walk that keeps changing zone never stalls, however long the whole lap takes', (): void => {
  let progress: SoakProgress = startProgress(0);
  for (let move: number = 0; move < 64; move += 1) {
    const now: number = move * (STALL - 1);
    assert.equal(stallOf(progress, now), null);
    progress = standAt(progress, { zone: `zone_${move}`, clock: move }, now);
  }
  assert.equal(progress.moves, 63);
});

void test('a walk stuck in one zone says which, how far it got and that the game still runs', (): void => {
  let progress: SoakProgress = standAt(startProgress(0), { zone: 'hideout', clock: 1 }, 0);
  progress = standAt(progress, { zone: 'kiln', clock: 2 }, 10_000);
  progress = standAt(progress, { zone: 'kiln', clock: 90 }, STALL);
  assert.equal(stallOf(progress, STALL), null);
  assert.equal(stallOf(progress, STALL + 10_000), 'the walk stood in kiln for 300 s after 1 moves, and the game clock is still running');
});

void test('a page that froze is told apart from a walk that is stuck', (): void => {
  const progress: SoakProgress = standAt(startProgress(0), { zone: 'kiln', clock: 2 }, 0);
  assert.equal(stallOf(progress, STALL), 'the walk stood in kiln for 300 s after 0 moves, and the game clock has not moved for 300 s');
  assert.equal(stallOf(startProgress(0), STALL), 'the page never said where the walk is, and the game clock has not moved for 300 s');
});

void test('the slowest zones are named first, with every visit added up and the zone the lap ends in counted', (): void => {
  let progress: SoakProgress = startProgress(0);
  for (const [zone, now] of [['hall', 0], ['kiln', 4000], ['hall', 24_000], ['well', 31_000], ['hall', 33_000]] as const) progress = standAt(progress, { zone, clock: now }, now);
  assert.equal(slowestLine(progress, 33_000, 2), 'slowest zones: kiln 20 s, hall 11 s');
  assert.equal(slowestLine(progress, 53_000, 2), 'slowest zones: hall 31 s, kiln 20 s');
});
