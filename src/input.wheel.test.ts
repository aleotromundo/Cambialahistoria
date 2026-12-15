import assert from 'node:assert/strict';
import test from 'node:test';
import { WHEEL_ZOOM, wheelZoomDelta } from './input.ts';
import { CAMERA, zoomTarget } from './render/iso-camera.ts';

const PIXEL_MODE: number = 0;
const PAGE_MODE: number = 2;

void test('a single wheel notch zooms exactly as before', (): void => {
  assert.equal(wheelZoomDelta(100, PIXEL_MODE), 100);
  assert.equal(wheelZoomDelta(-100, PIXEL_MODE), -100);
  assert.equal(wheelZoomDelta(4, PIXEL_MODE), 4);
});

void test('a wheel burst summed into one event during a long frame moves the zoom one bounded step, not to an end', (): void => {
  assert.equal(wheelZoomDelta(-1800, PIXEL_MODE), -WHEEL_ZOOM.mostPerEvent);
  assert.equal(wheelZoomDelta(5000, PIXEL_MODE), WHEEL_ZOOM.mostPerEvent);
  const closer: number = zoomTarget(CAMERA.distance, wheelZoomDelta(-1800, PIXEL_MODE));
  assert.ok(closer > CAMERA.minDistance);
  assert.ok(closer < CAMERA.distance);
});

void test('every bounded step keeps the zoom factor positive', (): void => {
  assert.ok(1 - WHEEL_ZOOM.mostPerEvent * CAMERA.zoomStep > 0);
});

void test('a wheel that scrolls by lines zooms like one that scrolls by pixels', (): void => {
  assert.equal(wheelZoomDelta(3, WHEEL_ZOOM.lineMode), 3 * WHEEL_ZOOM.pixelsPerLine);
  assert.equal(wheelZoomDelta(-3, WHEEL_ZOOM.lineMode), -3 * WHEEL_ZOOM.pixelsPerLine);
  assert.equal(wheelZoomDelta(-1, PAGE_MODE), -1);
});
