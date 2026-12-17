import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readServerFrame } from './live-protocol.ts';

void test('a welcome marks unidentified trading only for version 1', (): void => {
  const base = { type: 'welcome', you: 'c1', chat: [], trade: 1 };
  assert.deepEqual(readServerFrame(JSON.stringify({ ...base, tradeUnidentified: 1 })), { type: 'welcome', roaming: { you: 'c1', chat: [] }, trade: true, party: false, finder: false, copy: false, claimed: false, tradeUnidentified: true });
  for (const value of [2, true, '1']) assert.deepEqual(readServerFrame(JSON.stringify({ ...base, tradeUnidentified: value })), { type: 'welcome', roaming: { you: 'c1', chat: [] }, trade: true, party: false, finder: false, copy: false, claimed: false });
});
