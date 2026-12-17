import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WheelSpot } from './chat-wheel.ts';
import { CHAT_WHEEL, homeStep, takesWheel, wheelPixels } from './chat-wheel.ts';

const OVER: WheelSpot = { shown: true, inside: true, overChat: true, overflows: true, zoom: false };

void test('a wheel in lines or pages scrolls the log by pixels', (): void => {
  assert.equal(wheelPixels(-120, CHAT_WHEEL.pixelMode, 168), -120);
  assert.equal(wheelPixels(3, CHAT_WHEEL.lineMode, 168), 3 * CHAT_WHEEL.linePx);
  assert.equal(wheelPixels(-1, CHAT_WHEEL.pageMode, 168), -168);
});

void test('the chat takes the wheel only over a shown log with more to read, and never a zoom', (): void => {
  assert.equal(takesWheel(OVER), true);
  assert.equal(takesWheel({ ...OVER, shown: false }), false);
  assert.equal(takesWheel({ ...OVER, inside: false }), false);
  assert.equal(takesWheel({ ...OVER, overChat: false }), false);
  assert.equal(takesWheel({ ...OVER, overflows: false }), false);
  assert.equal(takesWheel({ ...OVER, zoom: true }), false);
});

void test('a log scrolled back goes home once the player is done reading it', (): void => {
  assert.equal(homeStep({ away: false, typing: false, over: false, selecting: false }), 'stay');
  assert.equal(homeStep({ away: true, typing: false, over: false, selecting: false }), 'home');
  assert.equal(homeStep({ away: true, typing: true, over: false, selecting: false }), 'wait');
  assert.equal(homeStep({ away: true, typing: false, over: true, selecting: false }), 'wait');
  assert.equal(homeStep({ away: true, typing: false, over: false, selecting: true }), 'wait');
});
