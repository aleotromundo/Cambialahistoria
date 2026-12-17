import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatLine } from '../backend/live-protocol.ts';
import { NO_SPEECH, spokenOf } from './speech.ts';

const SYSTEM_LINE: ChatLine = {
  id: 9,
  from: 'p1',
  name: 'The Lost Storm',
  text: 'Ada defeated Sluice Warden.',
  at: '2026-12-16T12:00:00.000Z',
  own: false,
  system: true,
};

void test('system announcements never spawn hideout speech bubbles', (): void => {
  assert.equal(spokenOf(NO_SPEECH, { type: 'said', line: SYSTEM_LINE }), null);
  assert.equal(spokenOf(NO_SPEECH, { type: 'said', line: { ...SYSTEM_LINE, own: true } }), null);
});
