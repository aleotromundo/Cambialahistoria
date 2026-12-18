import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PORTAL_VIEW, glimpseFor, paneHolds, paneShape } from './portal-view.ts';

void test('a closed pane is a dim slit and an open one is the full oval at full strength', (): void => {
  const closed = paneShape(0, 0);
  assert.equal(closed.openX, PORTAL_VIEW.slit);
  assert.equal(closed.strength, 0);
  const open = paneShape(1, 1);
  assert.equal(open.openX, 1);
  assert.equal(open.openY, 1);
  assert.equal(open.strength, 1);
});

void test('a spring overshoot widens the pane a little but never lifts its strength past full', (): void => {
  const over = paneShape(1.12, 1.08);
  assert.ok(over.openX > 1);
  assert.equal(over.openY, 1);
  assert.equal(over.strength, 1);
});

void test('a click on the tall mirror enters it, a click beside it or above it does not', (): void => {
  const open = paneShape(1, 1);
  assert.equal(paneHolds(0, PORTAL_VIEW.centre, open), true);
  assert.equal(paneHolds(0, PORTAL_VIEW.centre + PORTAL_VIEW.radiusY, open), true);
  assert.equal(paneHolds(PORTAL_VIEW.radiusX * 0.9, PORTAL_VIEW.centre, open), true);
  assert.equal(paneHolds(PORTAL_VIEW.radiusX * 1.6, PORTAL_VIEW.centre, open), false);
  assert.equal(paneHolds(0, PORTAL_VIEW.centre + PORTAL_VIEW.radiusY * 1.4, open), false);
});

void test('a pane still opening or closing is not a click target', (): void => {
  assert.equal(paneHolds(0, PORTAL_VIEW.centre, paneShape(0, 0.2)), false);
  assert.equal(paneHolds(0, PORTAL_VIEW.centre, paneShape(0.6, 0.9)), true);
});

void test('only the way out shows the Hideout; the way back and the charge show the storm', (): void => {
  assert.equal(glimpseFor('out'), true);
  assert.equal(glimpseFor('home'), false);
  assert.equal(glimpseFor(null), false);
});
