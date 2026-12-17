import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFakeClock, createFakeTimers } from '../../test/backend-support.ts';
import { must } from '../../test/support.ts';
import { createLive } from './live.ts';
import type { Live, SocketHandlers } from './live.ts';

function welcomedWith(welcome: Readonly<Record<string, unknown>>): Live {
  const clock = createFakeClock();
  const sockets: SocketHandlers[] = [];
  const live: Live = createLive({
    serverUrl: 'http://localhost:8787',
    open: (_url: string, given: SocketHandlers) => {
      sockets.push(given);
      return { send: (): boolean => true, close: (): void => undefined };
    },
    token: (): string | null => 'secret-token',
    clock: clock.read,
    timers: createFakeTimers(clock).timers,
    random: (): number => 1,
  });
  live.update({ zone: 'hideout', x: 0, z: 0, facing: 0 });
  const handlers: SocketHandlers = must(sockets[0], 'a socket was opened');
  handlers.open();
  handlers.message(JSON.stringify({ type: 'welcome', you: 'c1', chat: [], ...welcome }));
  return live;
}

void test('unidentified items may be traded only with a server whose welcome trades and keeps them unidentified', (): void => {
  assert.equal(welcomedWith({ trade: 1, tradeUnidentified: 1 }).canTradeUnidentified?.(), true);
  assert.equal(welcomedWith({ trade: 1 }).canTradeUnidentified?.(), false);
  assert.equal(welcomedWith({ tradeUnidentified: 1 }).canTradeUnidentified?.(), false);
});
